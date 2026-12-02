/**
 * Integration tests: run the REAL image/PDF pipeline in Node with a canvas
 * implementation (@napi-rs/canvas) standing in for the browser's canvas.
 * Skipped automatically if that dev dependency is not installed.
 */
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { byteWindow } from '@/lib/units';
import { EMPTY_REQUIREMENT, type Requirement } from '@/lib/types';
import { readJpegDpi } from '@/lib/image/meta';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let napi: any = null;
try {
  napi = await import('@napi-rs/canvas');
} catch {
  /* optional */
}

const suite = napi ? describe : describe.skip;

function install() {
  const proto = Object.getPrototypeOf(napi.createCanvas(1, 1));
  proto.toBlob = function (cb: (b: Blob) => void, type = 'image/png', q?: number) {
    const quality = q == null ? 92 : Math.max(1, Math.round(q * 100));
    const buf: Buffer =
      type === 'image/jpeg' ? this.toBuffer('image/jpeg', quality) : type === 'image/webp' ? this.toBuffer('image/webp', quality) : this.toBuffer('image/png');
    cb(new Blob([new Uint8Array(buf)], { type }));
  };
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = { createElement: () => napi.createCanvas(1, 1) };
  g.ImageData = napi.ImageData;
  g.createImageBitmap = async (blob: Blob) => {
    const img = await napi.loadImage(Buffer.from(await blob.arrayBuffer()));
    return Object.assign(img, { close() {} });
  };
}

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function makePhoto(w: number, h: number, noise = 40): File {
  const c = napi.createCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#2b6cb0');
  g.addColorStop(1, '#f6e05e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d69e7a';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.42, Math.min(w, h) * 0.22, 0, Math.PI * 2);
  ctx.fill();
  const r = rng(7);
  for (let i = 0; i < w * h * (noise / 100) * 0.05; i++) {
    ctx.fillStyle = `rgb(${(r() * 255) | 0},${(r() * 255) | 0},${(r() * 255) | 0})`;
    ctx.fillRect(r() * w, r() * h, 2, 2);
  }
  return new File([new Uint8Array(c.toBuffer('image/jpeg', 92))], 'photo.jpg', { type: 'image/jpeg' });
}

function makeSignaturePhoto(): File {
  const w = 900, h = 600;
  const c = napi.createCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, 0); // uneven lighting
  g.addColorStop(0, '#f2f2f2');
  g.addColorStop(1, '#a9a9a9');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#14246e';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(220, 330);
  ctx.bezierCurveTo(300, 180, 380, 420, 460, 300);
  ctx.bezierCurveTo(520, 220, 600, 400, 700, 280);
  ctx.stroke();
  return new File([new Uint8Array(c.toBuffer('image/jpeg', 90))], 'sig.jpg', { type: 'image/jpeg' });
}

const req = (o: Partial<Requirement>): Requirement => ({ ...EMPTY_REQUIREMENT, confidence: 1, ...o });

suite('image pipeline (real canvas)', () => {
  it('fits a photo into 20–50 KB at exactly 200×230 px', { timeout: 60000 }, async () => {
    install();
    const { processImage } = await import('@/lib/image/pipeline');
    const r = req({ format: 'jpg', minKB: 20, maxKB: 50, widthPx: 200, heightPx: 230 });
    const out = await processImage({ file: makePhoto(1600, 1200), req: r, mode: 'photo', fit: 'crop', crop: null });
    const win = byteWindow(20, 50);
    expect(out.width).toBe(200);
    expect(out.height).toBe(230);
    expect(out.bytes).toBeGreaterThanOrEqual(win.minBytes);
    expect(out.bytes).toBeLessThanOrEqual(win.maxBytes);
    expect(out.blob.size).toBe(out.bytes);
    const decoded = await napi.loadImage(Buffer.from(await out.blob.arrayBuffer()));
    expect([decoded.width, decoded.height]).toEqual([200, 230]);
  });

  it('converts cm to pixels at the assumed 200 DPI and embeds the DPI', { timeout: 60000 }, async () => {
    install();
    const { processImage } = await import('@/lib/image/pipeline');
    const r = req({ format: 'jpg', maxKB: 100, physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm' });
    const out = await processImage({ file: makePhoto(900, 1200), req: r, mode: 'photo', fit: 'pad', crop: null });
    expect([out.width, out.height]).toEqual([276, 354]);
    expect(readJpegDpi(new Uint8Array(await out.blob.arrayBuffer()))).toBe(200);
  });

  it('shrinks a big photo when only a max size is given', { timeout: 60000 }, async () => {
    install();
    const { processImage } = await import('@/lib/image/pipeline');
    const out = await processImage({ file: makePhoto(3000, 2000, 100), req: req({ maxKB: 30 }), mode: 'photo', fit: 'crop', crop: null });
    expect(out.bytes).toBeLessThanOrEqual(30_000);
    expect(out.width).toBeLessThan(3000);
    expect(out.width / out.height).toBeCloseTo(1.5, 1);
  });

  it('raises a tiny image to the minimum size (enlarge or pad)', { timeout: 60000 }, async () => {
    install();
    const { processImage } = await import('@/lib/image/pipeline');
    const out = await processImage({ file: makePhoto(300, 400, 5), req: req({ minKB: 40, maxKB: 100, widthPx: 120, heightPx: 150 }), mode: 'photo', fit: 'crop', crop: null });
    const win = byteWindow(40, 100);
    expect(out.bytes).toBeGreaterThanOrEqual(win.minBytes);
    expect(out.bytes).toBeLessThanOrEqual(win.maxBytes);
    expect(out.padBytes).toBeGreaterThan(0);
    expect([out.width, out.height]).toEqual([120, 150]);
    // still a valid, decodable JPEG after padding
    const decoded = await napi.loadImage(Buffer.from(await out.blob.arrayBuffer()));
    expect(decoded.width).toBe(120);
  });

  it('honestly misses an impossible limit at fixed dimensions', { timeout: 60000 }, async () => {
    install();
    const { processImage } = await import('@/lib/image/pipeline');
    const out = await processImage({ file: makePhoto(1000, 1000, 100), req: req({ maxKB: 1, widthPx: 600, heightPx: 600 }), mode: 'photo', fit: 'crop', crop: null });
    expect(out.plan?.met).toBe(false);
    expect(out.plan?.reason).toBeTruthy();
    expect([out.width, out.height]).toEqual([600, 600]);
  });

  it('PNG output is sized by colour reduction', { timeout: 60000 }, async () => {
    install();
    const { processImage } = await import('@/lib/image/pipeline');
    const out = await processImage({ file: makePhoto(800, 800, 20), req: req({ format: 'png', maxKB: 60, widthPx: 200, heightPx: 230 }), mode: 'photo', fit: 'crop', crop: null });
    expect(out.mime).toBe('image/png');
    expect(out.bytes).toBeLessThanOrEqual(60_000);
  });

  it('signature: cleans, never stretches, pads to 140×60 and meets 10–20 KB', { timeout: 60000 }, async () => {
    install();
    const { processImage } = await import('@/lib/image/pipeline');
    const out = await processImage({ file: makeSignaturePhoto(), req: req({ format: 'jpg', minKB: 10, maxKB: 20, widthPx: 140, heightPx: 60 }), mode: 'signature', fit: 'pad', crop: null });
    const win = byteWindow(10, 20);
    expect([out.width, out.height]).toEqual([140, 60]);
    expect(out.bytes).toBeGreaterThanOrEqual(win.minBytes);
    expect(out.bytes).toBeLessThanOrEqual(win.maxBytes);
    // corners are white
    const img = await napi.loadImage(Buffer.from(await out.blob.arrayBuffer()));
    const c = napi.createCanvas(140, 60);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    for (const [x, y] of [[0, 0], [139, 0], [0, 59], [139, 59]]) {
      const p = ctx.getImageData(x, y, 1, 1).data;
      expect(p[0]).toBeGreaterThan(245);
      expect(p[1]).toBeGreaterThan(245);
      expect(p[2]).toBeGreaterThan(245);
    }
    // ink survives
    const all = ctx.getImageData(0, 0, 140, 60).data;
    let dark = 0;
    for (let i = 0; i < all.length; i += 4) if (all[i + 1] < 120) dark++;
    expect(dark).toBeGreaterThan(40);
  });
});

suite('images → PDF (real pdf-lib)', () => {
  it('merges in the given order and fits under 100 KB', { timeout: 120000 }, async () => {
    install();
    const { imagesToPdf } = await import('@/lib/pdf/merge');
    const files = [makePhoto(1200, 900, 60), makePhoto(800, 1100, 60), makePhoto(1000, 1000, 60)];
    const out = await imagesToPdf(files, { win: byteWindow(null, 100), pageSize: 'a4' });
    expect(out.met).toBe(true);
    expect(out.bytes).toBeLessThanOrEqual(100_000);
    const doc = await PDFDocument.load(new Uint8Array(await out.blob.arrayBuffer()));
    expect(doc.getPageCount()).toBe(3);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
  });

  it('pads a tiny PDF up to its minimum and stays a valid PDF', { timeout: 120000 }, async () => {
    install();
    const { imagesToPdf } = await import('@/lib/pdf/merge');
    const out = await imagesToPdf([makePhoto(200, 200, 1)], { win: byteWindow(200, 400), pageSize: 'fit' });
    expect(out.bytes).toBeGreaterThanOrEqual(200 * 1024);
    expect(out.bytes).toBeLessThanOrEqual(400_000);
    expect((await PDFDocument.load(new Uint8Array(await out.blob.arrayBuffer()))).getPageCount()).toBe(1);
  });
});
