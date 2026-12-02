import { describe, expect, it } from 'vitest';
import { byteWindow, DEFAULT_DPI, formatBytes, fromPixels, resolveDimensions, toKB, toPixels } from '@/lib/units';
import { summarize } from '@/lib/summary';
import { EMPTY_REQUIREMENT } from '@/lib/types';

describe('toKB', () => {
  it('keeps KB and converts MB with 1 MB = 1024 KB', () => {
    expect(toKB(50, 'kb')).toBe(50);
    expect(toKB(1, 'mb')).toBe(1024);
    expect(toKB(0.5, 'mb')).toBe(512);
  });
});

describe('toPixels', () => {
  it('converts inches, cm and mm using DPI', () => {
    expect(toPixels(1, 'in', 200)).toBe(200);
    expect(toPixels(2.54, 'cm', 200)).toBe(200);
    expect(toPixels(25.4, 'mm', 100)).toBe(100);
    expect(toPixels(3.5, 'cm', 200)).toBe(276);
    expect(toPixels(4.5, 'cm', 200)).toBe(354);
    expect(toPixels(35, 'mm', 300)).toBe(413);
    expect(toPixels(120, 'px', 999)).toBe(120);
  });
  it('round-trips through fromPixels', () => {
    expect(fromPixels(200, 'in', 200)).toBe(1);
    expect(fromPixels(354, 'cm', 200)).toBeCloseTo(4.5, 1);
  });
});

describe('resolveDimensions', () => {
  it('defaults to 200 DPI and flags it as assumed', () => {
    const r = resolveDimensions({ ...EMPTY_REQUIREMENT, physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm' });
    expect(r).toMatchObject({ widthPx: 276, heightPx: 354, dpi: DEFAULT_DPI, dpiAssumed: true, derivedFromPhysical: true });
  });
  it('uses a stated DPI', () => {
    const r = resolveDimensions({ ...EMPTY_REQUIREMENT, physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm', dpi: 300 });
    expect(r).toMatchObject({ widthPx: 413, heightPx: 531, dpi: 300, dpiAssumed: false });
  });
  it('prefers explicit pixels over physical size', () => {
    const r = resolveDimensions({ ...EMPTY_REQUIREMENT, widthPx: 200, heightPx: 230, physicalWidth: 9, physicalHeight: 9, unit: 'cm' });
    expect(r).toMatchObject({ widthPx: 200, heightPx: 230, derivedFromPhysical: false });
  });
  it('returns null for unknown sides', () => {
    expect(resolveDimensions({ ...EMPTY_REQUIREMENT, widthPx: 140 })).toMatchObject({ widthPx: 140, heightPx: null });
  });
});

describe('byteWindow', () => {
  it('is safe under both 1000 and 1024 conventions', () => {
    expect(byteWindow(20, 50)).toEqual({ minBytes: 20 * 1024, maxBytes: 50 * 1000 });
  });
  it('treats open ends', () => {
    expect(byteWindow(null, 100)).toEqual({ minBytes: 0, maxBytes: 100_000 });
    expect(byteWindow(10, null).maxBytes).toBe(Number.POSITIVE_INFINITY);
  });
  it('handles whole megabytes (1 MB)', () => {
    expect(byteWindow(null, 1024).maxBytes).toBe(1_000_000);
    expect(byteWindow(1024, null).minBytes).toBe(1_048_576);
  });
  it('falls back to plain 1024 when the safe window collapses', () => {
    expect(byteWindow(50, 50)).toEqual({ minBytes: 51200, maxBytes: 51200 });
  });
});

describe('formatBytes / summarize', () => {
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(20 * 1024)).toBe('20.0 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
  });
  it('summarises like the spec example', () => {
    expect(summarize({ ...EMPTY_REQUIREMENT, format: 'jpg', minKB: 20, maxKB: 50, widthPx: 200, heightPx: 230 })).toBe('JPG, 20–50 KB, 200×230 px');
  });
  it('shows assumed DPI for physical sizes', () => {
    const s = summarize({ ...EMPTY_REQUIREMENT, maxKB: 50, physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm' });
    expect(s).toContain('3.5×4.5 cm');
    expect(s).toContain('276×354 px at 200 DPI (assumed)');
  });
});
