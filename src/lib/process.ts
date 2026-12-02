import { FriendlyError } from './errors';
import { isHeic, isImage, isPdf } from './image/load';
import { processImage } from './image/pipeline';
import { compressPdf } from './pdf/compress';
import { imagesToPdf, type PageSize } from './pdf/merge';
import { byteWindow } from './units';
import { allMet, buildChecks, type Check } from './verify';
import type { CropRect, Mode, OutFormat, Requirement } from './types';

export interface FileInfo {
  name: string;
  bytes: number;
  format: string;
  width?: number;
  height?: number;
  pages?: number;
}

export interface ProcessResult {
  blob: Blob;
  filename: string;
  original: FileInfo;
  final: FileInfo;
  checks: Check[];
  notes: string[];
  allMet: boolean;
  padBytes: number;
}

export interface ProcessArgs {
  mode: Mode;
  files: File[];
  req: Requirement;
  fit: 'crop' | 'pad';
  crop: CropRect | null;
  pageSize: PageSize;
  onProgress?: (msg: string) => void;
}

const EXT: Record<OutFormat, string> = { jpg: 'jpg', png: 'png', webp: 'webp', pdf: 'pdf' };

export function formatOfFile(f: File): string {
  if (isPdf(f)) return 'PDF';
  if (isHeic(f)) return 'HEIC';
  if (/png/i.test(f.type) || /\.png$/i.test(f.name)) return 'PNG';
  if (/webp/i.test(f.type) || /\.webp$/i.test(f.name)) return 'WEBP';
  return 'JPG';
}

const stem = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '_').slice(0, 40) || 'file';
const fmtFromMime = (m: string): OutFormat => (m.includes('png') ? 'png' : m.includes('webp') ? 'webp' : m.includes('pdf') ? 'pdf' : 'jpg');

export async function runProcess(a: ProcessArgs): Promise<ProcessResult> {
  const { mode, files, req } = a;
  if (!files.length) throw new FriendlyError('Please choose a file first.');
  const win = byteWindow(req.minKB, req.maxKB);

  if (mode === 'photo' || mode === 'signature') {
    const file = files[0];
    if (!isImage(file)) throw new FriendlyError('Please choose a JPG, PNG, WEBP or HEIC image for this mode.');
    if (req.format === 'pdf') throw new FriendlyError('The form asks for a PDF. Choose "Images → one PDF" in step 2.');
    const out = await processImage({ file, req, mode, fit: a.fit, crop: a.crop, onProgress: a.onProgress });
    const format = fmtFromMime(out.mime);
    const checks = buildChecks(req, mode, { bytes: out.bytes, format, width: out.width, height: out.height, dpiEmbedded: out.dpiEmbedded }, { reason: out.plan?.reason });
    return {
      blob: out.blob,
      filename: `${stem(file.name)}-formfit.${EXT[format]}`,
      original: { name: file.name, bytes: file.size, format: formatOfFile(file), width: out.original.width, height: out.original.height },
      final: { name: 'result', bytes: out.bytes, format: format.toUpperCase(), width: out.width, height: out.height },
      checks,
      notes: out.notes,
      allMet: allMet(checks),
      padBytes: out.padBytes,
    };
  }

  if (mode === 'pdf-compress') {
    const file = files[0];
    if (!isPdf(file)) throw new FriendlyError('Please choose a PDF for this mode.');
    const out = await compressPdf(file, win, a.onProgress);
    const checks = buildChecks(req, mode, { bytes: out.bytes, format: 'pdf', pages: out.pages }, { reason: out.reason });
    return {
      blob: out.blob,
      filename: `${stem(file.name)}-formfit.pdf`,
      original: { name: file.name, bytes: file.size, format: 'PDF', pages: out.original?.pages || out.pages },
      final: { name: 'result', bytes: out.bytes, format: 'PDF', pages: out.pages },
      checks,
      notes: out.notes,
      allMet: allMet(checks),
      padBytes: out.padBytes,
    };
  }

  // images-to-pdf
  const imgs = files.filter(isImage);
  if (!imgs.length) throw new FriendlyError('Please add at least one image (JPG, PNG, WEBP or HEIC).');
  const out = await imagesToPdf(imgs, { win, pageSize: a.pageSize, onProgress: a.onProgress });
  const checks = buildChecks(req, mode, { bytes: out.bytes, format: 'pdf', pages: out.pages }, { reason: out.reason });
  return {
    blob: out.blob,
    filename: 'formfit-merged.pdf',
    original: { name: `${imgs.length} image${imgs.length > 1 ? 's' : ''}`, bytes: imgs.reduce((n, f) => n + f.size, 0), format: 'Images', pages: imgs.length },
    final: { name: 'result', bytes: out.bytes, format: 'PDF', pages: out.pages },
    checks,
    notes: out.notes,
    allMet: allMet(checks),
    padBytes: out.padBytes,
  };
}
