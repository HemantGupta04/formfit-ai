import { FriendlyError } from './errors';
import { loadImage } from './image/load';
import { makeCanvas, scaledCanvas } from './image/canvas';

/**
 * In-browser OCR (Tesseract.js, English + Hindi). The screenshot never leaves
 * the device; only the language data files are downloaded (cached by the browser).
 */
export async function ocrScreenshot(file: File, onProgress: (pct: number, status: string) => void): Promise<string> {
  onProgress(0, 'Preparing image…');
  const img = await loadImage(file);
  let canvas: HTMLCanvasElement;
  try {
    // Aim for ~1600–2200 px wide: big enough for small print, small enough for phones.
    const k = Math.min(2, Math.max(0.25, 1800 / img.width));
    const w = Math.round(img.width * k);
    const h = Math.round(img.height * k);
    const scaled = scaledCanvas(img.source, { x: 0, y: 0, w: img.width, h: img.height }, w, h);
    canvas = makeCanvas(w, h);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(scaled, 0, 0);
  } finally {
    img.dispose();
  }

  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker(['eng', 'hin'], 1, {
      logger: (m: { status: string; progress: number }) => {
        const label =
          m.status === 'recognizing text' ? 'Reading text…' : m.status.includes('load') || m.status.includes('init') ? 'Loading language data (first time only)…' : m.status;
        onProgress(Math.round((m.progress || 0) * 100), label);
      },
    });
    try {
      const { data } = await worker.recognize(canvas);
      return data.text
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    } finally {
      await worker.terminate();
    }
  } catch {
    throw new FriendlyError('Could not read the screenshot. Check your connection (language data downloads once) or type the requirement instead.');
  }
}
