import { tick } from '../errors';
import { encodeCanvas } from '../image/canvas';
import { padAmount, planSizeTarget, type TargetPlan } from '../image/target';
import type { ByteWindow } from '../units';

/** One page ready to be written into a PDF as a JPEG. */
export interface PageRaster {
  canvas: HTMLCanvasElement;
  wPt: number;
  hPt: number;
}

export interface RasterResult {
  bytes: Uint8Array;
  plan: TargetPlan;
  dpi: number;
  pages: number;
  padBytes: number;
}

/** Descending render-resolution multipliers tried until the PDF fits. */
const LADDER = [1, 0.8, 0.667, 0.567, 0.48, 0.4, 0.333];
/** Keep all page canvases in memory under ~30 megapixels (≈120 MB) so phones survive. */
const PIXEL_BUDGET = 30_000_000;

export function chooseBaseDpi(pagesPt: { wPt: number; hPt: number }[], maxDpi = 150): number {
  let dpi = maxDpi;
  const total = (d: number) => pagesPt.reduce((n, p) => n + ((p.wPt * d) / 72) * ((p.hPt * d) / 72), 0);
  while (total(dpi) > PIXEL_BUDGET && dpi > 50) dpi = Math.round(dpi * 0.9);
  return dpi;
}

export async function buildPdf(pages: PageRaster[], quality: number): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setProducer('FormFit AI');
  doc.setCreator('FormFit AI');
  for (const p of pages) {
    const jpg = new Uint8Array(await (await encodeCanvas(p.canvas, 'jpg', quality)).arrayBuffer());
    const img = await doc.embedJpg(jpg);
    const page = doc.addPage([p.wPt, p.hPt]);
    page.drawImage(img, { x: 0, y: 0, width: p.wPt, height: p.hPt });
  }
  return doc.save();
}

/** Grow a PDF to reach `extra` more bytes by adding an unreferenced (invisible) stream object. */
export async function padPdf(bytes: Uint8Array, extra: number): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  let want = extra;
  let out = bytes;
  for (let i = 0; i < 3 && want > 0; i++) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    doc.context.register(doc.context.stream(new Uint8Array(Math.max(1, want))));
    out = await doc.save({ useObjectStreams: false });
    const missing = extra - (out.length - bytes.length);
    if (missing <= 0) break;
    want += missing + 8;
  }
  return out;
}

/**
 * Render → JPEG → PDF, searching resolution and quality until the file fits `win`.
 * `render(dpi)` must return fresh page canvases; they are freed here.
 */
export async function rasterToWindow(args: {
  render: (dpi: number) => Promise<PageRaster[]>;
  baseDpi: number;
  win: ByteWindow;
  onProgress?: (msg: string) => void;
}): Promise<RasterResult> {
  const { render, baseDpi, win } = args;
  const progress = args.onProgress ?? (() => {});
  let cache: { dpi: number; pages: PageRaster[] } | null = null;

  const free = () => {
    cache?.pages.forEach((p) => {
      p.canvas.width = 0;
      p.canvas.height = 0;
    });
    cache = null;
  };
  const pagesAt = async (scale: number) => {
    const dpi = Math.max(36, Math.round(baseDpi * scale));
    if (cache?.dpi === dpi) return cache.pages;
    free();
    progress(`Rendering pages at ${dpi} DPI…`);
    await tick();
    const pages = await render(dpi);
    cache = { dpi, pages };
    return pages;
  };
  const sizeAt = async (scale: number, q: number) => (await buildPdf(await pagesAt(scale), q)).length;

  try {
    const hasLimits = Number.isFinite(win.maxBytes) || win.minBytes > 0;
    let plan: TargetPlan;
    if (hasLimits) {
      progress('Compressing…');
      plan = await planSizeTarget({
        sizeAt, win, scaleMode: 'flexible', qMin: 0.3, qMax: 0.9, ladder: LADDER, canPad: true,
      });
    } else {
      plan = { scale: 1, quality: 0.85, bytes: 0, met: true, padBytes: 0, steps: [] };
    }
    const pages = await pagesAt(plan.scale);
    let bytes = await buildPdf(pages, plan.quality);
    const dpi = cache ? (cache as { dpi: number }).dpi : baseDpi;
    let padBytes = 0;
    if (hasLimits) {
      padBytes = padAmount(bytes.length, win);
      if (padBytes > 0) bytes = await padPdf(bytes, padBytes);
    }
    return { bytes, plan, dpi, pages: pages.length, padBytes };
  } finally {
    free();
  }
}
