import { describe, expect, it } from 'vitest';
import { parseRequirementRegex } from '@/lib/parser/regex';
import { normalizeText } from '@/lib/parser/normalize';

const p = (t: string) => parseRequirementRegex(t);

describe('normalizeText', () => {
  it('normalises units, digits and separators', () => {
    expect(normalizeText('Size: ५० केबी, 3.5 सेमी × 4.5 सेमी')).toBe('size: 50 kb , 3.5 cm x 4.5 cm');
    expect(normalizeText('140*60 Pixels')).toBe('140 x 60 px');
    expect(normalizeText('200 by 230 pixel')).toBe('200 x 230 px');
    expect(normalizeText('1,024 KB')).toBe('1024 kb');
    expect(normalizeText('200 dots per inch')).toBe('200 dpi');
  });
});

describe('size ranges and limits (English)', () => {
  it('between X and Y', () => {
    const r = p('Photo size should be between 20KB and 50KB, dimensions 200 x 230 pixels, JPG format').requirement;
    expect(r).toMatchObject({ format: 'jpg', minKB: 20, maxKB: 50, widthPx: 200, heightPx: 230 });
    expect(r.confidence).toBeGreaterThanOrEqual(0.8);
  });
  it('dash range with unit at the end', () => {
    expect(p('Signature 10-20 KB, 140x60 px').requirement).toMatchObject({ minKB: 10, maxKB: 20, widthPx: 140, heightPx: 60 });
  });
  it('explicit min and max words', () => {
    expect(p('Minimum 10KB, maximum 100 KB').requirement).toMatchObject({ minKB: 10, maxKB: 100 });
    expect(p('min 20 kb max 50 kb').requirement).toMatchObject({ minKB: 20, maxKB: 50 });
  });
  it('at least … but not more than …', () => {
    expect(p('file size should be at least 20KB but not more than 50KB').requirement).toMatchObject({ minKB: 20, maxKB: 50 });
  });
  it('not less than / not exceed', () => {
    expect(p('not less than 15 KB').requirement).toMatchObject({ minKB: 15, maxKB: null });
    expect(p('File size must not exceed 1 MB').requirement).toMatchObject({ minKB: null, maxKB: 1024 });
  });
  it('only a maximum', () => {
    const r = p('Upload PDF not more than 200 KB').requirement;
    expect(r).toMatchObject({ format: 'pdf', minKB: null, maxKB: 200 });
    expect(p('photo less than 100kb').requirement.maxKB).toBe(100);
    expect(p('photo upto 2 mb jpeg').requirement).toMatchObject({ maxKB: 2048, format: 'jpg' });
  });
  it('assumes a bare size is the maximum and says so', () => {
    const r = p('photo size 50 KB').requirement;
    expect(r.maxKB).toBe(50);
    expect(r.notes).toMatch(/assumed/i);
    expect(r.confidence).toBeLessThan(0.6);
  });
  it('swaps reversed ranges', () => {
    expect(p('between 50 KB and 20 KB').requirement).toMatchObject({ minKB: 20, maxKB: 50 });
  });
});

describe('Hinglish', () => {
  it('"se kam" means maximum', () => {
    const r = p('photo 50kb se kam honi chahiye').requirement;
    expect(r).toMatchObject({ maxKB: 50, minKB: null });
    expect(r.confidence).toBeGreaterThanOrEqual(0.6);
  });
  it('"se zyada" min and "se kam" max in one line', () => {
    expect(p('photo 20kb se zyada aur 50kb se kam honi chahiye').requirement).toMatchObject({ minKB: 20, maxKB: 50 });
  });
  it('range with "se" and "ke beech"', () => {
    expect(p('signature 10 kb se 20 kb ke beech').requirement).toMatchObject({ minKB: 10, maxKB: 20 });
  });
  it('kam se kam / zyada se zyada', () => {
    expect(p('kam se kam 20 kb').requirement).toMatchObject({ minKB: 20, maxKB: null });
    expect(p('zyada se zyada 50 kb').requirement).toMatchObject({ minKB: null, maxKB: 50 });
  });
  it('negations', () => {
    expect(p('50 kb se zyada nahi').requirement).toMatchObject({ maxKB: 50, minKB: null });
    expect(p('20 kb se kam nahi').requirement).toMatchObject({ minKB: 20, maxKB: null });
  });
  it('"tak" means up to', () => {
    expect(p('photo 100 kb tak').requirement.maxKB).toBe(100);
  });
  it('detects kind', () => {
    expect(p('photo 50kb se kam').kind).toBe('photo');
    expect(p('signature 10 kb se 20 kb').kind).toBe('signature');
  });
});

describe('Hindi (Devanagari)', () => {
  it('range with से … के बीच', () => {
    expect(p('फोटो का आकार 20 केबी से 50 केबी के बीच होना चाहिए').requirement).toMatchObject({ minKB: 20, maxKB: 50 });
  });
  it('Devanagari digits and से कम', () => {
    expect(p('फोटो ५० केबी से कम').requirement).toMatchObject({ maxKB: 50, minKB: null });
  });
  it('signature in Hindi with pixels', () => {
    const r = p('हस्ताक्षर 10 से 20 केबी, 140×60 पिक्सेल');
    expect(r.requirement).toMatchObject({ minKB: 10, maxKB: 20, widthPx: 140, heightPx: 60 });
    expect(r.kind).toBe('signature');
  });
  it('से अधिक नहीं', () => {
    expect(p('आकार 100 KB से अधिक नहीं होना चाहिए').requirement.maxKB).toBe(100);
  });
  it('अधिकतम / न्यूनतम', () => {
    expect(p('न्यूनतम 10 KB अधिकतम 40 KB').requirement).toMatchObject({ minKB: 10, maxKB: 40 });
  });
});

describe('dimensions and units', () => {
  it('cm with dpi', () => {
    const r = p('Size of photograph: 3.5 cm x 4.5 cm, 20 KB - 50 KB, 300 dpi').requirement;
    expect(r).toMatchObject({ physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm', dpi: 300, minKB: 20, maxKB: 50, widthPx: null });
  });
  it('mm and inch', () => {
    expect(p('35 mm x 45 mm').requirement).toMatchObject({ physicalWidth: 35, physicalHeight: 45, unit: 'mm' });
    expect(p('2 inch x 2 inch').requirement).toMatchObject({ physicalWidth: 2, physicalHeight: 2, unit: 'in' });
  });
  it('height-first labels are swapped', () => {
    expect(p('Dimensions: 4.5cm (H) x 3.5cm (W)').requirement).toMatchObject({ physicalWidth: 3.5, physicalHeight: 4.5 });
    expect(p('size 4.5 cm x 3.5 cm (height x width)').requirement).toMatchObject({ physicalWidth: 3.5, physicalHeight: 4.5 });
  });
  it('labelled single values', () => {
    expect(p('Width 200 px, Height 230 px').requirement).toMatchObject({ widthPx: 200, heightPx: 230 });
  });
  it('does not mistake "200 x 200 dpi" for dimensions', () => {
    const r = p('scan at 200 x 200 dpi, 20 to 50 kb').requirement;
    expect(r.widthPx).toBeNull();
    expect(r).toMatchObject({ minKB: 20, maxKB: 50 });
  });
  it('assumes pixels for big unitless numbers and says so', () => {
    const r = p('140 x 60, 10-20 KB').requirement;
    expect(r).toMatchObject({ widthPx: 140, heightPx: 60 });
    expect(r.notes).toMatch(/assumed pixels/);
  });
});

describe('format, background, confidence', () => {
  it('formats', () => {
    expect(p('JPEG only 50 kb').requirement.format).toBe('jpg');
    expect(p('PNG, max 1 MB').requirement.format).toBe('png');
    expect(p('webp 30 kb').requirement.format).toBe('webp');
  });
  it('background', () => {
    expect(p('white background photo 50kb').requirement.background).toBe('white');
    expect(p('photo with light blue background 50 kb').requirement.background).toBe('light blue');
    expect(p('सफेद पृष्ठभूमि फोटो 50 kb').requirement.background).toBe('white');
  });
  it('gives up gracefully on nonsense', () => {
    const r = p('hello world').requirement;
    expect(r.confidence).toBeLessThan(0.2);
    expect(r.minKB).toBeNull();
    expect(r.maxKB).toBeNull();
  });
});
