import { FriendlyError, tick } from '../errors';
import type { CropRect, Requirement } from '../types';
import { byteWindow, resolveDimensions, type ByteWindow } from '../units';
import {
  backgroundColor, encodeCanvas, makeCanvas, MIME, renderLayout, scaledCanvas, type RasterFormat,
} from './canvas';
import { loadImage, type LoadedImage } from './load';
import { canPadMime, padToSize, setDpi } from './meta';
import { padAmount, planWithGrowth, type TargetPlan } from './target';
import { cleanSignature } from './signature';

export interface ImageJob {
  file: File;
  req: Requirement;
  mode: 'photo' | 'signature';
  fit: 'crop' | 'pad';
  crop: CropRect | null;
  onProgress?: (msg: string) => void;
}

export interface ImageOutput {
  blob: Blob;
  mime: string;
  format: RasterFormat;
  width: number;
  height: number;
  bytes: number;
  notes: string[];
  plan: TargetPlan | null;
  padBytes: number;
  dpiEmbedded: number | null;
  original: { width: number; height: number; bytes: number; mime: string };
}

const MAX_FLEX_SIDE = 2000;
const SIGNATURE_WORK_SIDE = 1600;

/** Shrink a window's ceiling slightly to leave room for the metadata we add afterwards. */
function planningWindow(win: ByteWindow): ByteWindow {
  const maxBytes = Number.isFinite(win.maxBytes) ? win.maxBytes - 64 : win.maxBytes;
  return maxBytes < win.minBytes ? win : { minBytes: win.minBytes, maxBytes };
}

async function prepareSignature(loaded: LoadedImage, notes: string[]): Promise<HTMLCanvasElement> {
  const k = Math.min(1, SIGNATURE_WORK_SIDE / Math.max(loaded.width, loaded.height));
  const work = scaledCanvas(loaded.source, { x: 0, y: 0, w: loaded.width, h: loaded.height }, loaded.width * k, loaded.height * k);
  const img = work.getContext('2d')!.getImageData(0, 0, work.width, work.height);
  await tick();
  const res = cleanSignature(img.data, work.width, work.height);
  if (!res) {
    throw new FriendlyError(
      'We could not find a signature in this picture. Sign with a dark pen on plain white paper, take the photo in good light, and try again.',
    );
  }
  const out = makeCanvas(res.width, res.height);
  out.getContext('2d')!.putImageData(new ImageData(res.rgba as unknown as Uint8ClampedArray<ArrayBuffer>, res.width, res.height), 0, 0);
  notes.push('Cropped the empty space, removed shadows and set the background to pure white.');
  return out;
}

export async function processImage(job: ImageJob): Promise<ImageOutput> {
  const { file, req, mode } = job;
  const progress = job.onProgress ?? (() => {});
  const notes: string[] = [];

  progress('Opening your image…');
  const loaded = await loadImage(file);
  const original = { width: loaded.width, height: loaded.height, bytes: file.size, mime: file.type || 'image/*' };
  try {
    let src: CanvasImageSource = loaded.source;
    let sw = loaded.width;
    let sh = loaded.height;

    if (mode === 'signature') {
      progress('Cleaning up the signature…');
      const c = await prepareSignature(loaded, notes);
      src = c;
      sw = c.width;
      sh = c.height;
    }
    await tick();

    // ---- target dimensions ------------------------------------------------
    const dims = resolveDimensions(req);
    let baseW: number;
    let baseH: number;
    let scaleMode: 'fixed' | 'flexible';
    if (dims.widthPx && dims.heightPx) {
      baseW = dims.widthPx;
      baseH = dims.heightPx;
      scaleMode = 'fixed';
    } else if (dims.widthPx) {
      baseW = dims.widthPx;
      baseH = Math.max(1, Math.round((dims.widthPx * sh) / sw));
      scaleMode = 'fixed';
    } else if (dims.heightPx) {
      baseH = dims.heightPx;
      baseW = Math.max(1, Math.round((dims.heightPx * sw) / sh));
      scaleMode = 'fixed';
    } else {
      const k = Math.min(1, MAX_FLEX_SIDE / Math.max(sw, sh));
      baseW = Math.round(sw * k);
      baseH = Math.round(sh * k);
      scaleMode = 'flexible';
    }
    const scaleCeil = scaleMode === 'flexible' ? Math.min(3, Math.max(1, Math.max(sw, sh) / Math.max(baseW, baseH))) : 1;

    const useCrop = mode === 'photo' && job.fit === 'crop' && job.crop && dims.widthPx && dims.heightPx ? job.crop : null;
    const fit: 'crop' | 'pad' = mode === 'signature' ? 'pad' : job.fit;
    const background = mode === 'signature' ? '#ffffff' : backgroundColor(req.background);
    if (mode === 'photo') {
      if (useCrop) notes.push('Used your manual crop.');
      else if (fit === 'crop' && dims.widthPx && dims.heightPx) notes.push('Centre-cropped to the required shape (no stretching).');
      else if (fit === 'pad' && dims.widthPx && dims.heightPx) notes.push(`Padded with ${req.background ?? 'white'} to the required shape (no stretching).`);
    } else if (dims.widthPx && dims.heightPx) {
      notes.push('Padded with white to the required shape (signature is never stretched).');
    }

    // ---- format -----------------------------------------------------------
    let format: RasterFormat = req.format && req.format !== 'pdf' ? req.format : 'jpg';
    const win = byteWindow(req.minKB, req.maxKB);
    const hasLimits = !!(req.minKB || req.maxKB);

    let cache: { scale: number; canvas: HTMLCanvasElement } | null = null;
    const canvasAt = (scale: number) => {
      if (cache?.scale === scale) return cache.canvas;
      const c = renderLayout(src, sw, sh, baseW * scale, baseH * scale, { fit, crop: useCrop, background, focusY: 0.4 });
      cache = { scale, canvas: c };
      return c;
    };
    const sizeAt = async (scale: number, q: number) => (await encodeCanvas(canvasAt(scale), format, q)).size;

    // ---- size targeting ---------------------------------------------------
    let plan: TargetPlan | null = null;
    let scale = 1;
    let quality = format === 'png' ? 1 : 0.92;
    if (hasLimits) {
      progress('Finding the best quality for the size limit…');
      try {
        plan = await planWithGrowth({
          sizeAt, win: planningWindow(win), scaleMode, scaleCeil, canPad: canPadMime(MIME[format]),
          qMin: format === 'png' ? (scaleMode === 'fixed' ? 0.03 : 0.12) : undefined,
        });
      } catch (e) {
        if (format === 'webp' && e instanceof FriendlyError) {
          notes.push('This browser cannot create WEBP, so JPG was used instead.');
          format = 'jpg';
          cache = null;
          plan = await planWithGrowth({
            sizeAt, win: planningWindow(win), scaleMode, scaleCeil, canPad: true,
          });
        } else throw e;
      }
      scale = plan.scale;
      quality = plan.quality;
      notes.push(...plan.steps);
    }

    // ---- final encode -----------------------------------------------------
    progress('Creating your file…');
    const finalCanvas = canvasAt(scale);
    const mime = MIME[format];
    let bytes = new Uint8Array(await (await encodeCanvas(finalCanvas, format, quality)).arrayBuffer());

    const embedDpi = req.dpi ?? (dims.derivedFromPhysical ? dims.dpi : null);
    if (embedDpi) bytes = setDpi(bytes, mime, embedDpi) as typeof bytes;

    let padBytes = 0;
    if (hasLimits && canPadMime(mime)) {
      padBytes = padAmount(bytes.length, win);
      if (padBytes > 0) bytes = padToSize(bytes, mime, padBytes) as typeof bytes;
    }

    return {
      blob: new Blob([bytes as BlobPart], { type: mime }),
      mime,
      format,
      width: finalCanvas.width,
      height: finalCanvas.height,
      bytes: bytes.length,
      notes,
      plan,
      padBytes,
      dpiEmbedded: embedDpi && (mime === 'image/jpeg' || mime === 'image/png') ? embedDpi : null,
      original,
    };
  } finally {
    loaded.dispose();
  }
}
