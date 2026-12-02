import { describe, expect, it } from 'vitest';
import { extractJson, sanitizeRequirement } from '@/lib/parser/llm';
import { findUncertain, needsReview } from '@/lib/parser/uncertain';
import { parseRequirementRegex } from '@/lib/parser/regex';
import { EMPTY_REQUIREMENT } from '@/lib/types';
import { memoryLimit, _resetMemoryLimiter } from '@/lib/rateLimit';
import { PRESETS, PRESET_DISCLAIMER } from '@/config/presets';
import { containRect, coverRect } from '@/lib/image/geometry';
import { crc32, padJpeg, padPng, readJpegDpi, setJpegDpi, setPngDpi } from '@/lib/image/meta';
import { cleanSignature } from '@/lib/image/signature';

describe('LLM output handling', () => {
  it('extracts JSON from chatty replies', () => {
    expect(extractJson('Sure! ```json\n{"maxKB": 50, "notes": "a } b"}\n``` done')).toEqual({ maxKB: 50, notes: 'a } b' });
    expect(extractJson('no json here')).toBeNull();
    expect(extractJson('{"a": ')).toBeNull();
  });
  it('sanitises and coerces', () => {
    const r = sanitizeRequirement({
      format: 'JPEG', minKB: '20', maxKB: 50, widthPx: 200.4, heightPx: '230', unit: 'inches',
      physicalWidth: null, dpi: 5000, background: ' white ', notes: 'x', confidence: 7,
    })!;
    expect(r).toMatchObject({ format: 'jpg', minKB: 20, maxKB: 50, widthPx: 200, heightPx: 230, unit: null, dpi: null, background: 'white', confidence: 1 });
  });
  it('swaps inverted min/max and maps px units', () => {
    const r = sanitizeRequirement({ minKB: 90, maxKB: 10, physicalWidth: 140, physicalHeight: 60, unit: 'px' })!;
    expect(r).toMatchObject({ minKB: 10, maxKB: 90, widthPx: 140, heightPx: 60, physicalWidth: null, unit: null });
  });
  it('rejects empty or junk objects', () => {
    expect(sanitizeRequirement({})).toBeNull();
    expect(sanitizeRequirement('hi')).toBeNull();
    expect(sanitizeRequirement({ maxKB: 'abc' })).toBeNull();
  });
});

describe('findUncertain', () => {
  const text = 'photo between 20KB and 50KB, 200 x 230 pixels';
  const rx = parseRequirementRegex(text).requirement;

  it('flags nothing when AI and regex agree', () => {
    const ai = { ...rx, confidence: 0.95 };
    expect(findUncertain(ai, rx, text)).toEqual([]);
    expect(needsReview(ai, [])).toBe(false);
  });
  it('flags disagreements', () => {
    const ai = { ...rx, maxKB: 100, confidence: 0.95 };
    expect(findUncertain(ai, rx, text)).toContain('maxKB');
  });
  it('flags numbers that never appear in the text', () => {
    const ai = { ...EMPTY_REQUIREMENT, maxKB: 77, confidence: 0.9 };
    expect(findUncertain(ai, null, text)).toContain('maxKB');
  });
  it('accepts MB converted to KB', () => {
    const ai = { ...EMPTY_REQUIREMENT, maxKB: 1024, confidence: 0.9 };
    expect(findUncertain(ai, null, 'under 1 MB')).toEqual([]);
  });
  it('flags everything filled when confidence is low and nothing specific is wrong', () => {
    const ai = { ...EMPTY_REQUIREMENT, maxKB: 50, confidence: 0.3 };
    expect(findUncertain(ai, null, 'size 50 kb')).toEqual(['maxKB']);
    expect(needsReview(ai, ['maxKB'])).toBe(true);
  });
  it('flags a missing unit', () => {
    const ai = { ...EMPTY_REQUIREMENT, physicalWidth: 3.5, physicalHeight: 4.5, confidence: 0.9 };
    expect(findUncertain(ai, null, '3.5 x 4.5')).toContain('unit');
  });
});

describe('rate limiter', () => {
  it('allows up to max then blocks until the window resets', () => {
    _resetMemoryLimiter();
    const t0 = 1_000_000;
    expect(memoryLimit('ip', 2, 60, t0).ok).toBe(true);
    expect(memoryLimit('ip', 2, 60, t0 + 1).ok).toBe(true);
    const blocked = memoryLimit('ip', 2, 60, t0 + 2);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
    expect(memoryLimit('other', 2, 60, t0 + 2).ok).toBe(true);
    expect(memoryLimit('ip', 2, 60, t0 + 61_000).ok).toBe(true);
  });
});

describe('presets config', () => {
  it('covers every required exam with photo and signature', () => {
    for (const exam of ['SSC', 'UPSC', 'IBPS', 'RRB', 'NEET', 'JEE', 'Passport']) {
      const items = PRESETS.filter((p) => p.exam === exam).map((p) => p.item).sort();
      expect(items, exam).toEqual(['Photo', 'Signature']);
    }
  });
  it('has unique ids and sane numbers', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      const s = p.spec;
      if (s.minKB && s.maxKB) expect(s.minKB).toBeLessThanOrEqual(s.maxKB);
      if (s.physicalWidth) expect(s.unit).toBeTruthy();
      expect(s.maxKB ?? s.minKB).toBeTruthy();
    }
  });
  it('ships the verification disclaimer', () => {
    expect(PRESET_DISCLAIMER).toBe('Specs change every year. Verify against the official notification.');
  });
});

describe('geometry', () => {
  it('cover never stretches and keeps the aspect ratio', () => {
    const r = coverRect(4000, 3000, 200, 230);
    expect(r.w / r.h).toBeCloseTo(200 / 230, 5);
    expect(r.h).toBe(3000);
  });
  it('contain pads instead of stretching', () => {
    const r = containRect(300, 100, 140, 60);
    expect(r.w).toBeCloseTo(140, 5);
    expect(r.h).toBeCloseTo(140 / 3, 5);
    expect(r.y).toBeGreaterThan(0);
  });
});

function fakeJpeg(withJfif: boolean): Uint8Array {
  const head = withJfif
    ? [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]
    : [0xff, 0xd8];
  return new Uint8Array([...head, 0xff, 0xdb, 0x00, 0x03, 0x00, 0xff, 0xd9]);
}
function fakePng(): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = new Uint8Array(25);
  ihdr.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  const iend = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  return new Uint8Array([...sig, ...ihdr, ...iend]);
}

describe('file metadata helpers', () => {
  it('crc32 matches the known check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('sets DPI on existing and missing JFIF headers', () => {
    expect(readJpegDpi(setJpegDpi(fakeJpeg(true), 200))).toBe(200);
    const added = setJpegDpi(fakeJpeg(false), 300);
    expect(readJpegDpi(added)).toBe(300);
    expect(added.length).toBe(fakeJpeg(false).length + 18);
  });
  it('pads a JPEG by exactly the requested bytes and stays structurally valid', () => {
    const src = setJpegDpi(fakeJpeg(true), 200);
    for (const extra of [4, 100, 70_000, 140_000]) {
      const out = padJpeg(src, extra);
      expect(out.length).toBe(src.length + extra);
      expect(out[0]).toBe(0xff);
      expect(out[1]).toBe(0xd8);
      expect(out[out.length - 2]).toBe(0xff);
      expect(out[out.length - 1]).toBe(0xd9);
      // walk the COM segments: each must declare a length that lands on the next marker
      let p = 2 + 18;
      let added = 0;
      while (out[p] === 0xff && out[p + 1] === 0xfe) {
        const len = (out[p + 2] << 8) | out[p + 3];
        added += len + 2;
        p += len + 2;
      }
      expect(added).toBe(extra);
      expect(out[p]).toBe(0xff);
      expect(out[p + 1]).toBe(0xdb);
    }
  });
  it('adds valid PNG pHYs and tEXt chunks', () => {
    const src = fakePng();
    const withDpi = setPngDpi(src, 200);
    expect(withDpi.length).toBe(src.length + 21);
    const padded = padPng(withDpi, 5000);
    expect(padded.length).toBe(withDpi.length + 5000);
    // verify the tEXt chunk CRC
    const dv = new DataView(padded.buffer);
    let p = 8;
    let found = false;
    while (p < padded.length) {
      const len = dv.getUint32(p);
      const type = String.fromCharCode(...padded.subarray(p + 4, p + 8));
      if (type === 'tEXt') {
        expect(dv.getUint32(p + 8 + len)).toBe(crc32(padded.subarray(p + 4, p + 8 + len)));
        found = true;
      }
      p += 12 + len;
    }
    expect(found).toBe(true);
  });
});

describe('signature cleaning', () => {
  /** Grey, shadowed page with a dark diagonal stroke and a speck. */
  function makePage(w: number, h: number) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const shade = 235 - Math.round((x / w) * 60); // lighting falls off to the right
        const o = (y * w + x) * 4;
        px[o] = px[o + 1] = px[o + 2] = shade;
        px[o + 3] = 255;
      }
    }
    const stroke = (x: number, y: number) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const o = ((y + dy) * w + (x + dx)) * 4;
        px[o] = 20; px[o + 1] = 30; px[o + 2] = 120;
      }
    };
    for (let i = 0; i < 100; i++) stroke(60 + i, 80 + Math.round(i * 0.4));
    for (let i = 0; i < 60; i++) stroke(100 + i, 150 - i);
    px[(10 * w + 10) * 4] = 0; // lone speck, must be dropped
    return px;
  }

  it('whitens the page, keeps the ink and crops tightly', () => {
    const w = 300, h = 220;
    const res = cleanSignature(makePage(w, h), w, h)!;
    expect(res).not.toBeNull();
    expect(res.width).toBeLessThan(w * 0.7);
    expect(res.height).toBeLessThan(h * 0.8);
    let white = 0, dark = 0;
    for (let i = 0; i < res.width * res.height; i++) {
      const v = res.rgba[i * 4 + 1];
      if (v > 250) white++;
      if (v < 120) dark++;
    }
    expect(white / (res.width * res.height)).toBeGreaterThan(0.6);
    expect(dark).toBeGreaterThan(100);
    // corners are pure white (shadow gradient removed)
    for (const [cx, cy] of [[0, 0], [res.width - 1, 0], [0, res.height - 1], [res.width - 1, res.height - 1]]) {
      const o = (cy * res.width + cx) * 4;
      expect([res.rgba[o], res.rgba[o + 1], res.rgba[o + 2]]).toEqual([255, 255, 255]);
    }
  });
  it('returns null for a blank page', () => {
    const w = 100, h = 100;
    const px = new Uint8ClampedArray(w * h * 4).fill(240);
    expect(cleanSignature(px, w, h)).toBeNull();
  });
});
