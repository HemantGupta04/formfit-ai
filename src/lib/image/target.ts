import type { ByteWindow } from '../units';

/**
 * Size targeting. All functions take an injected `sizeAt` callback so the
 * logic is independent of canvas and fully unit-testable.
 *
 * `quality` is a 0..1 knob: JPEG/WebP quality, or (for PNG) the number of
 * colour levels. File size is assumed to grow monotonically with both
 * `quality` and `scale`.
 */

export interface SearchResult {
  quality: number;
  bytes: number;
  status: 'in-window' | 'below-min' | 'above-max';
  iterations: number;
}

/** Binary search for the HIGHEST quality whose size is <= maxBytes. */
export async function searchQuality(
  sizeAt: (quality: number) => Promise<number>,
  win: ByteWindow,
  opts: { lo?: number; hi?: number; maxIter?: number } = {},
): Promise<SearchResult> {
  const lo0 = opts.lo ?? 0.05;
  const hi0 = opts.hi ?? 1;
  const maxIter = opts.maxIter ?? 9;
  let iterations = 0;
  const size = async (q: number) => {
    iterations++;
    return sizeAt(q);
  };

  const sHi = await size(hi0);
  if (sHi <= win.maxBytes) {
    return { quality: hi0, bytes: sHi, status: sHi >= win.minBytes ? 'in-window' : 'below-min', iterations };
  }
  const sLo = await size(lo0);
  if (sLo > win.maxBytes) return { quality: lo0, bytes: sLo, status: 'above-max', iterations };

  let lo = lo0;
  let hi = hi0;
  let best = { q: lo0, s: sLo };
  for (let i = 0; i < maxIter && hi - lo > 0.004; i++) {
    const mid = (lo + hi) / 2;
    const s = await size(mid);
    if (s <= win.maxBytes) {
      best = { q: mid, s };
      lo = mid;
      // Close enough to the ceiling: stop early, keep the highest quality found.
      if (s >= win.minBytes && s >= win.maxBytes * 0.93) break;
    } else {
      hi = mid;
    }
  }
  return {
    quality: best.q,
    bytes: best.s,
    status: best.s >= win.minBytes ? 'in-window' : 'below-min',
    iterations,
  };
}

/** How many filler bytes to append so a too-small file reaches the minimum. */
export function padAmount(bytes: number, win: ByteWindow): number {
  if (bytes >= win.minBytes) return 0;
  const headroom = Math.max(64, Math.ceil(win.minBytes * 0.01));
  const target = Math.min(win.maxBytes - 16, win.minBytes + headroom);
  return Math.max(0, Math.ceil(target - bytes));
}

export interface PlanInput {
  sizeAt: (scale: number, quality: number) => Promise<number>;
  win: ByteWindow;
  /** 'fixed': output dimensions are mandated. 'flexible': we may rescale. */
  scaleMode: 'fixed' | 'flexible';
  qMin?: number;
  qMax?: number;
  scaleFloor?: number;
  scaleCeil?: number;
  /** Optional discrete scales to try (descending), e.g. PDF render DPIs. */
  ladder?: number[];
  /** Whether harmless metadata padding may be used to reach the minimum. */
  canPad: boolean;
}

export interface TargetPlan {
  scale: number;
  quality: number;
  bytes: number;
  met: boolean;
  padBytes: number;
  reason?: string;
  steps: string[];
}

export async function planSizeTarget(input: PlanInput): Promise<TargetPlan> {
  const { sizeAt, win, scaleMode, canPad } = input;
  const qLo = input.qMin ?? (scaleMode === 'fixed' ? 0.05 : 0.35);
  const qHi = input.qMax ?? 1;
  const floor = input.scaleFloor ?? 0.15;
  const steps: string[] = [];
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const at = (scale: number) => searchQuality((q) => sizeAt(scale, q), win, { lo: qLo, hi: qHi });

  const done = (scale: number, r: SearchResult): TargetPlan => {
    if (r.quality < qHi) steps.push(`Set JPEG/quality level to ${pct(r.quality)}.`);
    if (scale !== 1) steps.push(`${scale < 1 ? 'Reduced' : 'Enlarged'} the image to ${pct(scale)} of its size to fit the limit.`);
    if (r.status === 'in-window') return { scale, quality: r.quality, bytes: r.bytes, met: true, padBytes: 0, steps };
    // below-min
    const pad = padAmount(r.bytes, win);
    if (canPad && pad > 0) {
      steps.push('Added harmless filler metadata to reach the minimum size (the picture itself is unchanged).');
      return { scale, quality: r.quality, bytes: r.bytes + pad, met: true, padBytes: pad, steps };
    }
    return {
      scale, quality: r.quality, bytes: r.bytes, met: false, padBytes: 0, steps,
      reason: 'The file is smaller than the required minimum and cannot be enlarged further.',
    };
  };

  const fail = (scale: number, r: SearchResult, reason: string): TargetPlan => ({
    scale, quality: r.quality, bytes: r.bytes, met: false, padBytes: 0, steps, reason,
  });

  const first = await at(1);
  if (first.status !== 'above-max') return done(1, first);

  // ---- too big: shrink -------------------------------------------------
  if (scaleMode === 'fixed') {
    return fail(1, first, 'Even at the lowest quality the file is larger than the maximum at the required dimensions.');
  }

  if (input.ladder?.length) {
    let last = first;
    for (const s of input.ladder.filter((x) => x < 1)) {
      const r = await at(s);
      last = r;
      if (r.status !== 'above-max') return done(s, r);
    }
    return fail(input.ladder[input.ladder.length - 1] ?? floor, last, 'Could not shrink the file enough without making it unreadable.');
  }

  const atFloor = await at(floor);
  if (atFloor.status === 'above-max') {
    return fail(floor, atFloor, 'Even a very small version of this image is larger than the maximum.');
  }
  let sHigh = 1;
  let sLow = floor;
  let lowRes = atFloor;
  // Size scales roughly with pixel count, so start from an educated guess.
  let guess = Math.min(0.98, Math.max(floor, Math.sqrt(win.maxBytes / first.bytes) * 1.1));
  for (let i = 0; i < 9; i++) {
    const r = await at(guess);
    if (r.status === 'in-window') return done(guess, r);
    if (r.status === 'above-max') sHigh = guess;
    else {
      sLow = guess;
      lowRes = r;
    }
    guess = Math.sqrt(sLow * sHigh);
    if (sHigh - sLow < 0.01) break;
  }
  return done(sLow, lowRes);
}

/**
 * planSizeTarget plus: when the result is below the minimum and the output
 * size is flexible, try enlarging the image before resorting to padding.
 */
export async function planWithGrowth(input: PlanInput): Promise<TargetPlan> {
  const plan = await planSizeTarget(input);
  const ceil = input.scaleCeil ?? 1;
  const belowMin = plan.padBytes > 0 || (!plan.met && plan.bytes < input.win.minBytes);
  if (!belowMin || input.scaleMode !== 'flexible' || ceil <= 1.02) return plan;

  // The base size was too small even at max quality: try enlarging first, pad only as a last resort.
  const { sizeAt, win } = input;
  const qHi = input.qMax ?? 1;
  const qLo = input.qMin ?? 0.35;
  const at = (scale: number) => searchQuality((q) => sizeAt(scale, q), win, { lo: qLo, hi: qHi });
  const top = await at(ceil);
  if (top.status === 'below-min') return plan; // cannot grow enough; keep padded plan
  let lo = 1;
  let hi = ceil;
  let best: { scale: number; r: SearchResult } | null = top.status === 'in-window' ? { scale: ceil, r: top } : null;
  for (let i = 0; i < 8; i++) {
    const mid = Math.sqrt(lo * hi);
    const r = await at(mid);
    if (r.status === 'in-window') {
      best = { scale: mid, r };
      break;
    }
    if (r.status === 'below-min') lo = mid;
    else hi = mid;
  }
  if (!best) return plan;
  return {
    scale: best.scale,
    quality: best.r.quality,
    bytes: best.r.bytes,
    met: true,
    padBytes: 0,
    steps: [`Enlarged the image to ${Math.round(best.scale * 100)}% to reach the minimum size.`],
  };
}
