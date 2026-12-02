import { describe, expect, it } from 'vitest';
import { padAmount, planSizeTarget, planWithGrowth, searchQuality } from '@/lib/image/target';
import { byteWindow } from '@/lib/units';

/** Synthetic encoder: size grows with scale² and quality². */
const model = (base: number) => async (scale: number, q: number) => Math.round(base * scale * scale * (0.05 + q * q));

describe('searchQuality', () => {
  it('finds the highest quality inside the window', async () => {
    const win = byteWindow(20, 50);
    const r = await searchQuality(async (q) => Math.round(120_000 * q * q), win);
    expect(r.status).toBe('in-window');
    expect(r.bytes).toBeLessThanOrEqual(win.maxBytes);
    expect(r.bytes).toBeGreaterThanOrEqual(win.minBytes);
    expect(r.iterations).toBeLessThanOrEqual(12);
  });
  it('returns quality 1 when everything already fits', async () => {
    const r = await searchQuality(async () => 30_000, byteWindow(20, 50));
    expect(r).toMatchObject({ quality: 1, status: 'in-window' });
  });
  it('reports below-min when even max quality is too small', async () => {
    const r = await searchQuality(async (q) => Math.round(8_000 * q), byteWindow(20, 50));
    expect(r.status).toBe('below-min');
    expect(r.quality).toBe(1);
  });
  it('reports above-max when even min quality is too big', async () => {
    const r = await searchQuality(async (q) => 90_000 + q, byteWindow(20, 50));
    expect(r.status).toBe('above-max');
  });
});

describe('padAmount', () => {
  it('is zero when already large enough', () => {
    expect(padAmount(25_000, byteWindow(20, 50))).toBe(0);
  });
  it('pads just past the minimum but stays below the maximum', () => {
    const win = byteWindow(10, 20);
    const pad = padAmount(3_000, win);
    expect(3_000 + pad).toBeGreaterThanOrEqual(win.minBytes);
    expect(3_000 + pad).toBeLessThan(win.maxBytes);
  });
});

describe('planSizeTarget', () => {
  const win = byteWindow(20, 50);

  it('lands in the window by quality alone when dimensions are fixed', async () => {
    const plan = await planSizeTarget({ sizeAt: model(120_000), win, scaleMode: 'fixed', canPad: true });
    expect(plan.met).toBe(true);
    expect(plan.scale).toBe(1);
    expect(plan.bytes).toBeGreaterThanOrEqual(win.minBytes);
    expect(plan.bytes).toBeLessThanOrEqual(win.maxBytes);
  });

  it('fails honestly when fixed dimensions cannot be met', async () => {
    const plan = await planSizeTarget({ sizeAt: async () => 400_000, win, scaleMode: 'fixed', canPad: true });
    expect(plan.met).toBe(false);
    expect(plan.reason).toMatch(/lowest quality/);
  });

  it('shrinks the image when dimensions are flexible', async () => {
    const plan = await planSizeTarget({ sizeAt: model(4_000_000), win, scaleMode: 'flexible', canPad: true });
    expect(plan.met).toBe(true);
    expect(plan.scale).toBeLessThan(0.5);
    expect(plan.bytes).toBeLessThanOrEqual(win.maxBytes);
    expect(plan.bytes).toBeGreaterThanOrEqual(win.minBytes);
  });

  it('pads when the file is below the minimum and padding is allowed', async () => {
    const plan = await planSizeTarget({ sizeAt: model(9_000), win, scaleMode: 'fixed', canPad: true });
    expect(plan.met).toBe(true);
    expect(plan.padBytes).toBeGreaterThan(0);
    expect(plan.bytes).toBeGreaterThanOrEqual(win.minBytes);
    expect(plan.bytes).toBeLessThanOrEqual(win.maxBytes);
  });

  it('reports failure below minimum when padding is not possible', async () => {
    const plan = await planSizeTarget({ sizeAt: model(9_000), win, scaleMode: 'fixed', canPad: false });
    expect(plan.met).toBe(false);
    expect(plan.reason).toMatch(/minimum/);
  });

  it('walks a ladder of scales (PDF-style)', async () => {
    const plan = await planSizeTarget({
      sizeAt: model(900_000),
      win: byteWindow(null, 100),
      scaleMode: 'flexible',
      qMin: 0.25,
      qMax: 0.9,
      ladder: [1, 0.8, 0.667, 0.5, 0.4, 0.3],
      canPad: false,
    });
    expect(plan.met).toBe(true);
    expect(plan.bytes).toBeLessThanOrEqual(100_000);
    expect([1, 0.8, 0.667, 0.5, 0.4, 0.3]).toContain(plan.scale);
  });
});

describe('planWithGrowth', () => {
  it('enlarges instead of padding when allowed', async () => {
    const win = byteWindow(20, 50);
    const plan = await planWithGrowth({ sizeAt: model(14_000), win, scaleMode: 'flexible', scaleCeil: 3, canPad: true });
    expect(plan.met).toBe(true);
    expect(plan.padBytes).toBe(0);
    expect(plan.scale).toBeGreaterThan(1);
    expect(plan.bytes).toBeGreaterThanOrEqual(win.minBytes);
    expect(plan.bytes).toBeLessThanOrEqual(win.maxBytes);
  });
  it('falls back to padding when it cannot grow', async () => {
    const win = byteWindow(20, 50);
    const plan = await planWithGrowth({ sizeAt: model(14_000), win, scaleMode: 'flexible', scaleCeil: 1, canPad: true });
    expect(plan.padBytes).toBeGreaterThan(0);
  });
});
