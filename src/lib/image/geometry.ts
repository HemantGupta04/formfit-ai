export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Largest rectangle of the target aspect ratio inside the source (CSS "cover"). `focusY` 0..1 biases vertically. */
export function coverRect(srcW: number, srcH: number, dstW: number, dstH: number, focusY = 0.5): Rect {
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;
  if (srcRatio > dstRatio) {
    const w = srcH * dstRatio;
    return { x: (srcW - w) / 2, y: 0, w, h: srcH };
  }
  const h = srcW / dstRatio;
  return { x: 0, y: (srcH - h) * focusY, w: srcW, h };
}

/** Where to draw the whole source inside the destination without stretching (CSS "contain"). */
export function containRect(srcW: number, srcH: number, dstW: number, dstH: number): Rect {
  const s = Math.min(dstW / srcW, dstH / srcH);
  const w = srcW * s;
  const h = srcH * s;
  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h };
}

/** Initial crop rectangle (source pixels) with the target aspect ratio, centred. */
export function defaultCrop(srcW: number, srcH: number, ratio: number, focusY = 0.5): Rect {
  return coverRect(srcW, srcH, ratio * 1000, 1000, focusY);
}

export function clampRect(r: Rect, srcW: number, srcH: number): Rect {
  const w = Math.min(r.w, srcW);
  const h = Math.min(r.h, srcH);
  return { x: Math.max(0, Math.min(r.x, srcW - w)), y: Math.max(0, Math.min(r.y, srcH - h)), w, h };
}
