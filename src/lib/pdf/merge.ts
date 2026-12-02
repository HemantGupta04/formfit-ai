import { FriendlyError, tick } from '../errors';
import { makeCanvas, scaledCanvas } from '../image/canvas';
import { containRect } from '../image/geometry';
import { loadImage, type LoadedImage } from '../image/load';
import type { ByteWindow } from '../units';
import type { PdfOutput } from './compress';
import { chooseBaseDpi, rasterToWindow, type PageRaster } from './raster';

const A4 = { w: 595.28, h: 841.89 };
const MARGIN_PT = 18;
export const MAX_MERGE_IMAGES = 30;

export type PageSize = 'a4' | 'fit';

/** Merge images (in the given order) into one PDF that fits `win`. */
export async function imagesToPdf(
  files: File[],
  opts: { win: ByteWindow; pageSize: PageSize; onProgress?: (m: string) => void },
): Promise<PdfOutput> {
  const progress = opts.onProgress ?? (() => {});
  if (!files.length) throw new FriendlyError('Add at least one image.');
  if (files.length > MAX_MERGE_IMAGES) throw new FriendlyError(`Please merge at most ${MAX_MERGE_IMAGES} images at a time.`);

  const images: LoadedImage[] = [];
  try {
    for (let i = 0; i < files.length; i++) {
      progress(`Opening image ${i + 1} of ${files.length}…`);
      images.push(await loadImage(files[i]));
      await tick();
    }

    // A4: fixed page. Fit: the page takes the image's shape, longest side = A4's long side.
    const pagesPt = images.map((img) => {
      if (opts.pageSize === 'a4') return { wPt: A4.w, hPt: A4.h };
      const k = A4.h / Math.max(img.width, img.height);
      return { wPt: img.width * k, hPt: img.height * k };
    });

    const render = async (dpi: number): Promise<PageRaster[]> => {
      const out: PageRaster[] = [];
      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        const { wPt, hPt } = pagesPt[i];
        const canvas = makeCanvas((wPt * dpi) / 72, (hPt * dpi) / 72);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const m = opts.pageSize === 'a4' ? (MARGIN_PT * dpi) / 72 : 0;
        const r = containRect(img.width, img.height, canvas.width - 2 * m, canvas.height - 2 * m);
        const part = scaledCanvas(img.source, { x: 0, y: 0, w: img.width, h: img.height }, r.w, r.h);
        ctx.drawImage(part, Math.round(m + r.x), Math.round(m + r.y));
        out.push({ canvas, wPt, hPt });
        await tick();
      }
      return out;
    };

    const res = await rasterToWindow({ render, baseDpi: chooseBaseDpi(pagesPt), win: opts.win, onProgress: progress });
    const notes = [`${files.length} image${files.length > 1 ? 's' : ''} merged into one PDF (${opts.pageSize === 'a4' ? 'A4 pages' : 'pages sized to each image'}), ${res.dpi} DPI, JPEG quality ${Math.round(res.plan.quality * 100)}%.`];
    if (res.padBytes) notes.push('Added invisible filler data to reach the minimum size.');
    return {
      blob: new Blob([res.bytes as BlobPart], { type: 'application/pdf' }),
      bytes: res.bytes.length,
      pages: res.pages,
      method: 'merged',
      notes,
      padBytes: res.padBytes,
      met: res.plan.met,
      reason: res.plan.reason,
    };
  } finally {
    images.forEach((i) => i.dispose());
  }
}
