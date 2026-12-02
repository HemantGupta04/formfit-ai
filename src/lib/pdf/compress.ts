import { FriendlyError, tick } from '../errors';
import { makeCanvas } from '../image/canvas';
import { padAmount } from '../image/target';
import type { ByteWindow } from '../units';
import { chooseBaseDpi, padPdf, rasterToWindow, type PageRaster } from './raster';

export interface PdfOutput {
  blob: Blob;
  bytes: number;
  pages: number;
  method: 'unchanged' | 'lossless' | 'rasterized' | 'merged';
  notes: string[];
  padBytes: number;
  met: boolean;
  reason?: string;
  original?: { bytes: number; pages: number };
}

const MAX_PAGES = 60;

export async function getPdfjs() {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  return pdfjs;
}

const inWindow = (n: number, w: ByteWindow) => n >= w.minBytes && n <= w.maxBytes;
const toBlob = (b: Uint8Array) => new Blob([b as BlobPart], { type: 'application/pdf' });

/** Try the lossless route first: re-save with object streams and no metadata. */
async function tryLossless(bytes: Uint8Array): Promise<{ out: Uint8Array; pages: number } | null> {
  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('FormFit AI');
    doc.setProducer('FormFit AI');
    const out = await doc.save({ useObjectStreams: true });
    return { out, pages: doc.getPageCount() };
  } catch {
    return null;
  }
}

export async function compressPdf(file: File, win: ByteWindow, onProgress: (m: string) => void = () => {}): Promise<PdfOutput> {
  const original = new Uint8Array(await file.arrayBuffer());
  const notes: string[] = [];

  onProgress('Reading the PDF…');
  const lossless = await tryLossless(original);
  let current: Uint8Array = original;
  let pages = lossless?.pages ?? 0;
  let method: PdfOutput['method'] = 'unchanged';
  if (lossless && lossless.out.length < original.length) {
    current = lossless.out;
    method = 'lossless';
  }

  if (inWindow(current.length, win)) {
    notes.push(method === 'unchanged' ? 'The PDF already meets the size limit — returned as is.' : 'Removed extra data without changing how pages look.');
    return { blob: toBlob(current), bytes: current.length, pages, method, notes, padBytes: 0, met: true, original: { bytes: original.length, pages } };
  }

  if (current.length < win.minBytes) {
    const extra = padAmount(current.length, win);
    const out = await padPdf(current, extra);
    notes.push('Added invisible filler data to reach the minimum size (pages are unchanged).');
    return { blob: toBlob(out), bytes: out.length, pages, method, notes, padBytes: extra, met: inWindow(out.length, win), original: { bytes: original.length, pages } };
  }

  // Too big → re-render each page as a JPEG at a resolution/quality that fits.
  onProgress('Loading pages…');
  const pdfjs = await getPdfjs();
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data: original.slice() }).promise;
  } catch (e) {
    const name = (e as { name?: string })?.name;
    throw new FriendlyError(
      name === 'PasswordException'
        ? 'This PDF is password-protected. Remove the password first, then try again.'
        : 'This PDF could not be read. It may be damaged.',
    );
  }
  pages = pdf.numPages;
  if (pages > MAX_PAGES) throw new FriendlyError(`This PDF has ${pages} pages. Please use a file with at most ${MAX_PAGES} pages.`);

  const sizes: { wPt: number; hPt: number }[] = [];
  for (let i = 1; i <= pages; i++) {
    const vp = (await pdf.getPage(i)).getViewport({ scale: 1 });
    sizes.push({ wPt: vp.width, hPt: vp.height });
  }

  const render = async (dpi: number): Promise<PageRaster[]> => {
    const out: PageRaster[] = [];
    for (let i = 1; i <= pages; i++) {
      onProgress(`Rendering page ${i} of ${pages}…`);
      await tick();
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: dpi / 72 });
      const canvas = makeCanvas(vp.width, vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      out.push({ canvas, wPt: sizes[i - 1].wPt, hPt: sizes[i - 1].hPt });
    }
    return out;
  };

  try {
    const res = await rasterToWindow({ render, baseDpi: chooseBaseDpi(sizes), win, onProgress });
    notes.push(`Pages were re-rendered as images at ${res.dpi} DPI, JPEG quality ${Math.round(res.plan.quality * 100)}%. Text in the PDF is no longer selectable.`);
    if (res.padBytes) notes.push('Added invisible filler data to reach the minimum size.');
    return {
      blob: toBlob(res.bytes), bytes: res.bytes.length, pages, method: 'rasterized', notes, padBytes: res.padBytes,
      met: res.plan.met && inWindow(res.bytes.length, win), reason: res.plan.reason,
      original: { bytes: original.length, pages },
    };
  } finally {
    pdf.destroy();
  }
}
