import { DEFAULT_DPI, resolveDimensions } from './units';
import type { Requirement } from './types';

const num = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

export function sizeSummary(req: Pick<Requirement, 'minKB' | 'maxKB'>): string | null {
  const { minKB, maxKB } = req;
  if (minKB && maxKB) return `${num(minKB)}–${num(maxKB)} KB`;
  if (maxKB) return `up to ${num(maxKB)} KB`;
  if (minKB) return `at least ${num(minKB)} KB`;
  return null;
}

/** "JPG, 20–50 KB, 200×230 px" — the human-readable line shown before processing. */
export function summarize(req: Requirement): string {
  const parts: string[] = [];
  if (req.format) parts.push(req.format.toUpperCase());
  const size = sizeSummary(req);
  if (size) parts.push(size);

  const r = resolveDimensions(req);
  if (req.widthPx || req.heightPx) {
    parts.push(`${req.widthPx ?? '?'}×${req.heightPx ?? '?'} px`);
  } else if (req.physicalWidth || req.physicalHeight) {
    const phys = `${req.physicalWidth ? num(req.physicalWidth) : '?'}×${req.physicalHeight ? num(req.physicalHeight) : '?'} ${req.unit ?? ''}`.trim();
    const px = r.widthPx && r.heightPx ? ` ≈ ${r.widthPx}×${r.heightPx} px at ${r.dpi} DPI${r.dpiAssumed ? ' (assumed)' : ''}` : '';
    parts.push(phys + px);
  }
  if (req.dpi && (req.widthPx || req.heightPx)) parts.push(`${req.dpi} DPI`);
  if (req.background) parts.push(`${req.background} background`);
  return parts.length ? parts.join(', ') : 'No requirements found yet';
}

export function dpiNote(req: Requirement): string | null {
  const r = resolveDimensions(req);
  if (r.derivedFromPhysical && r.dpiAssumed) {
    return `No DPI was given, so we assume ${DEFAULT_DPI} DPI to convert ${req.unit} to pixels.`;
  }
  return null;
}
