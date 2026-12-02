import type { CropRect } from '../types';
import { FriendlyError } from '../errors';
import { containRect, coverRect, type Rect } from './geometry';

export const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
export type RasterFormat = keyof typeof MIME;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Draw `sr` of `src` into a new dw×dh canvas, halving step-by-step for sharp downscaling. */
export function scaledCanvas(src: CanvasImageSource, sr: Rect, dw: number, dh: number): HTMLCanvasElement {
  dw = Math.max(1, Math.round(dw));
  dh = Math.max(1, Math.round(dh));
  let cur: CanvasImageSource = src;
  let cr: Rect = { ...sr };
  while (cr.w / dw > 2 || cr.h / dh > 2) {
    const nw = Math.max(dw, Math.ceil(cr.w / 2));
    const nh = Math.max(dh, Math.ceil(cr.h / 2));
    const t = makeCanvas(nw, nh);
    const c = t.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(cur, cr.x, cr.y, cr.w, cr.h, 0, 0, nw, nh);
    cur = t;
    cr = { x: 0, y: 0, w: nw, h: nh };
  }
  const out = makeCanvas(dw, dh);
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, cr.x, cr.y, cr.w, cr.h, 0, 0, dw, dh);
  return out;
}

export const BACKGROUND_COLORS: Record<string, string> = {
  white: '#ffffff',
  'light blue': '#d6e8f7',
  blue: '#1f4e9c',
  red: '#b3261e',
  grey: '#d9d9d9',
  gray: '#d9d9d9',
  black: '#000000',
};

export function backgroundColor(name: string | null): string {
  if (!name) return '#ffffff';
  if (/^#[0-9a-f]{6}$/i.test(name)) return name;
  return BACKGROUND_COLORS[name.toLowerCase()] ?? '#ffffff';
}

export interface LayoutOptions {
  fit: 'crop' | 'pad';
  crop?: CropRect | null;
  background: string;
  focusY?: number;
}

/** Produce an outW×outH canvas. Never stretches: crops (cover) or pads (contain). */
export function renderLayout(src: CanvasImageSource, srcW: number, srcH: number, outW: number, outH: number, opts: LayoutOptions): HTMLCanvasElement {
  const out = makeCanvas(outW, outH);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = opts.background;
  ctx.fillRect(0, 0, out.width, out.height);

  if (opts.crop) {
    // The user's crop is already locked to the target ratio; cover() absorbs rounding differences.
    const inner = coverRect(opts.crop.w, opts.crop.h, out.width, out.height, 0.5);
    const sr = { x: opts.crop.x + inner.x, y: opts.crop.y + inner.y, w: inner.w, h: inner.h };
    ctx.drawImage(scaledCanvas(src, sr, out.width, out.height), 0, 0);
  } else if (opts.fit === 'crop') {
    const sr = coverRect(srcW, srcH, out.width, out.height, opts.focusY ?? 0.4);
    ctx.drawImage(scaledCanvas(src, sr, out.width, out.height), 0, 0);
  } else {
    const r = containRect(srcW, srcH, out.width, out.height);
    const dw = Math.max(1, Math.round(r.w));
    const dh = Math.max(1, Math.round(r.h));
    ctx.drawImage(scaledCanvas(src, { x: 0, y: 0, w: srcW, h: srcH }, dw, dh), Math.round((out.width - dw) / 2), Math.round((out.height - dh) / 2));
  }
  return out;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), type, quality);
  });
}

/** Reduce colours per channel so PNG compresses smaller. `levels` 2..256. */
function quantize(canvas: HTMLCanvasElement, levels: number): HTMLCanvasElement {
  const out = makeCanvas(canvas.width, canvas.height);
  const ctx = out.getContext('2d')!;
  ctx.drawImage(canvas, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const step = 255 / (levels - 1);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.round(d[i] / step) * step;
    d[i + 1] = Math.round(d[i + 1] / step) * step;
    d[i + 2] = Math.round(d[i + 2] / step) * step;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export const levelsForQuality = (q: number) => (q >= 0.99 ? 256 : Math.max(4, Math.min(255, Math.round(q * 256))));

/**
 * Encode a canvas. `quality` is JPEG/WebP quality, or for PNG a 0..1 knob mapped to colour levels.
 */
export async function encodeCanvas(canvas: HTMLCanvasElement, format: RasterFormat, quality: number): Promise<Blob> {
  if (format === 'png') {
    const levels = levelsForQuality(quality);
    return toBlob(levels >= 256 ? canvas : quantize(canvas, levels), MIME.png);
  }
  const blob = await toBlob(canvas, MIME[format], quality);
  if (blob.type !== MIME[format]) {
    throw new FriendlyError(
      format === 'webp'
        ? "This browser can't create WEBP files. Choose JPG instead."
        : 'This browser could not create the requested image format.',
    );
  }
  return blob;
}
