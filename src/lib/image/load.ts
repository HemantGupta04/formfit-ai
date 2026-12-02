import { FriendlyError } from '../errors';

export interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose(): void;
}

export const isHeic = (f: File) => /hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);
export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export const isImage = (f: File) => /^image\/(jpeg|png|webp)$/i.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name) || isHeic(f);

const fromBitmap = (bmp: ImageBitmap): LoadedImage => ({
  source: bmp,
  width: bmp.width,
  height: bmp.height,
  dispose: () => bmp.close(),
});

async function decode(blob: Blob): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      return fromBitmap(await createImageBitmap(blob, { imageOrientation: 'from-image' }));
    } catch {
      /* fall through */
    }
    try {
      return fromBitmap(await createImageBitmap(blob));
    } catch {
      /* fall through */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode failed'));
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, dispose: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    // Very large photos can exceed mobile memory: retry decoding at a reduced size.
    if (typeof createImageBitmap === 'function') {
      try {
        return fromBitmap(await createImageBitmap(blob, { resizeWidth: 3000, resizeQuality: 'high' }));
      } catch {
        /* give up below */
      }
    }
    throw e;
  }
}

/** Decode a JPG/PNG/WEBP/HEIC file into something drawable. EXIF rotation is applied. */
export async function loadImage(file: File): Promise<LoadedImage> {
  try {
    return await decode(file);
  } catch {
    if (!isHeic(file)) {
      throw new FriendlyError('This image could not be opened. Please choose a JPG, PNG, WEBP or HEIC file.');
    }
  }
  try {
    const { default: heic2any } = await import('heic2any');
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
    return await decode(Array.isArray(out) ? out[0] : out);
  } catch {
    throw new FriendlyError('This HEIC photo could not be converted on your device. Try choosing "Most Compatible" in your camera settings, or share it as JPG.');
  }
}
