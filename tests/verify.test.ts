import { describe, expect, it } from 'vitest';
import { allMet, buildChecks } from '@/lib/verify';
import { arrayMove, reconcileMode } from '@/lib/mode';
import { EMPTY_REQUIREMENT, type Requirement } from '@/lib/types';

const req = (o: Partial<Requirement>): Requirement => ({ ...EMPTY_REQUIREMENT, ...o });
const byId = (checks: ReturnType<typeof buildChecks>, id: string) => checks.find((c) => c.id === id)!;

describe('buildChecks', () => {
  const r = req({ format: 'jpg', minKB: 20, maxKB: 50, widthPx: 200, heightPx: 230 });

  it('passes everything when the output matches', () => {
    const checks = buildChecks(r, 'photo', { bytes: 35_000, format: 'jpg', width: 200, height: 230 });
    expect(checks.map((c) => c.status)).toEqual(['pass', 'pass', 'pass']);
    expect(allMet(checks)).toBe(true);
  });

  it('fails size with an explanation (too big)', () => {
    const checks = buildChecks(r, 'photo', { bytes: 80_000, format: 'jpg', width: 200, height: 230 }, { reason: 'Even at the lowest quality…' });
    expect(byId(checks, 'size')).toMatchObject({ status: 'fail', why: 'Even at the lowest quality…' });
    expect(allMet(checks)).toBe(false);
  });

  it('fails size when below the minimum', () => {
    const checks = buildChecks(r, 'photo', { bytes: 5_000, format: 'jpg', width: 200, height: 230 });
    expect(byId(checks, 'size').status).toBe('fail');
    expect(byId(checks, 'size').why).toMatch(/smaller than the 20 KB minimum/);
  });

  it('fails wrong dimensions and wrong format', () => {
    const checks = buildChecks(r, 'photo', { bytes: 30_000, format: 'png', width: 199, height: 230 });
    expect(byId(checks, 'dimensions').status).toBe('fail');
    expect(byId(checks, 'format').status).toBe('fail');
  });

  it('derives pixel targets from cm at the assumed DPI', () => {
    const c = buildChecks(req({ physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm' }), 'photo', { bytes: 1, format: 'jpg', width: 276, height: 354 });
    expect(byId(c, 'dimensions')).toMatchObject({ status: 'pass', expected: '276×354 px' });
  });

  it('treats DPI and photo background as informational, signature white as a pass', () => {
    const photo = buildChecks(req({ dpi: 300, background: 'white' }), 'photo', { bytes: 1, format: 'webp', width: 1, height: 1 });
    expect(byId(photo, 'dpi').status).toBe('info');
    expect(byId(photo, 'background').status).toBe('info');
    expect(allMet(photo)).toBe(true);
    const sig = buildChecks(req({ background: 'white' }), 'signature', { bytes: 1, format: 'jpg', width: 1, height: 1 });
    expect(byId(sig, 'background').status).toBe('pass');
  });

  it('PDF modes check format and size only', () => {
    const c = buildChecks(req({ maxKB: 100, widthPx: 200, heightPx: 200 }), 'pdf-compress', { bytes: 90_000, format: 'pdf', pages: 3 });
    expect(c.map((x) => x.id)).toEqual(['format', 'size', 'pages']);
    expect(allMet(c)).toBe(true);
  });
});

describe('mode helpers', () => {
  const img = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
  const pdf = new File(['x'], 'a.pdf', { type: 'application/pdf' });
  it('reconciles mode with the chosen files', () => {
    expect(reconcileMode('photo', [pdf])).toBe('pdf-compress');
    expect(reconcileMode('photo', [img, img])).toBe('images-to-pdf');
    expect(reconcileMode('pdf-compress', [img])).toBe('images-to-pdf');
    expect(reconcileMode('signature', [img])).toBe('signature');
    expect(reconcileMode('photo', [])).toBe('photo');
  });
  it('arrayMove reorders without mutating', () => {
    const a = [1, 2, 3, 4];
    expect(arrayMove(a, 0, 2)).toEqual([2, 3, 1, 4]);
    expect(arrayMove(a, 3, 0)).toEqual([4, 1, 2, 3]);
    expect(arrayMove(a, 1, 1)).toBe(a);
    expect(arrayMove(a, 9, 0)).toBe(a);
    expect(a).toEqual([1, 2, 3, 4]);
  });
});
