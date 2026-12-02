import type { PhysUnit, Requirement } from './types';

export const DEFAULT_DPI = 200;

/** 1 MB = 1024 KB (the convention Indian application portals use). */
export function toKB(value: number, unit: 'kb' | 'mb'): number {
  return unit === 'mb' ? value * 1024 : value;
}

const MM_PER_INCH = 25.4;

/** Convert a physical (or pixel) length to pixels at the given DPI. */
export function toPixels(value: number, unit: PhysUnit | 'px', dpi: number): number {
  switch (unit) {
    case 'px':
      return Math.round(value);
    case 'in':
      return Math.round(value * dpi);
    case 'cm':
      return Math.round((value / 2.54) * dpi);
    case 'mm':
      return Math.round((value / MM_PER_INCH) * dpi);
  }
}

export function fromPixels(px: number, unit: PhysUnit, dpi: number): number {
  const inches = px / dpi;
  const v = unit === 'in' ? inches : unit === 'cm' ? inches * 2.54 : inches * MM_PER_INCH;
  return Math.round(v * 100) / 100;
}

export interface ResolvedDims {
  widthPx: number | null;
  heightPx: number | null;
  dpi: number;
  /** True when no DPI was stated by the form (we fell back to the default). */
  dpiAssumed: boolean;
  /** True when at least one pixel size was computed from cm/mm/in. */
  derivedFromPhysical: boolean;
}

/**
 * Work out the exact pixel size to produce. Pixel values win; otherwise
 * physical sizes are converted using the stated DPI (default 200).
 */
export function resolveDimensions(req: Pick<Requirement, 'widthPx' | 'heightPx' | 'physicalWidth' | 'physicalHeight' | 'unit' | 'dpi'>): ResolvedDims {
  const dpiAssumed = !req.dpi || req.dpi <= 0;
  const dpi = dpiAssumed ? DEFAULT_DPI : (req.dpi as number);
  let derived = false;

  const pick = (px: number | null, phys: number | null): number | null => {
    if (px && px > 0) return Math.round(px);
    if (phys && phys > 0 && req.unit) {
      derived = true;
      return Math.max(1, toPixels(phys, req.unit, dpi));
    }
    return null;
  };

  return {
    widthPx: pick(req.widthPx, req.physicalWidth),
    heightPx: pick(req.heightPx, req.physicalHeight),
    dpi,
    dpiAssumed,
    derivedFromPhysical: derived,
  };
}

export interface ByteWindow {
  minBytes: number;
  maxBytes: number;
}

/**
 * Convert the KB range into a byte window that is safe under BOTH common
 * conventions (1 KB = 1000 B and 1 KB = 1024 B): the minimum is measured with
 * 1024 and the maximum with 1000. Whole-MB values use 1,000,000 / 1,048,576.
 * If that window collapses (e.g. 50–50 KB) we fall back to plain 1024.
 */
export function byteWindow(minKB: number | null, maxKB: number | null): ByteWindow {
  const lo = (() => {
    if (!minKB || minKB <= 0) return 0;
    if (minKB >= 1024 && minKB % 1024 === 0) return (minKB / 1024) * 1_048_576;
    return Math.ceil(minKB * 1024);
  })();
  const hi = (() => {
    if (!maxKB || maxKB <= 0) return Number.POSITIVE_INFINITY;
    if (maxKB >= 1024 && maxKB % 1024 === 0) return (maxKB / 1024) * 1_000_000;
    return Math.floor(maxKB * 1000);
  })();
  if (lo > hi) {
    return {
      minBytes: minKB ? Math.ceil(minKB * 1024) : 0,
      maxBytes: maxKB ? Math.floor(maxKB * 1024) : Number.POSITIVE_INFINITY,
    };
  }
  return { minBytes: lo, maxBytes: hi };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(2) : kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
