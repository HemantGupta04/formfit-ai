import { isPdf } from './image/load';
import type { Kind, Mode, Requirement } from './types';

export const MODE_INFO: Record<Mode, { title: string; hint: string }> = {
  photo: { title: 'Photo', hint: 'Resize and compress a passport-style photo' },
  signature: { title: 'Signature', hint: 'Crop, whiten and fit a signature' },
  'pdf-compress': { title: 'Compress PDF', hint: 'Shrink a PDF to a target size' },
  'images-to-pdf': { title: 'Images → one PDF', hint: 'Merge pictures into a single PDF' },
};

export function modeForKind(kind: Kind, req: Requirement): Mode {
  if (kind === 'signature') return 'signature';
  if (kind === 'document' || req.format === 'pdf') return 'pdf-compress';
  return 'photo';
}

/** Keep the chosen mode compatible with the files that were picked. */
export function reconcileMode(mode: Mode, files: File[]): Mode {
  if (!files.length) return mode;
  if (files.some(isPdf)) return 'pdf-compress';
  if (mode === 'pdf-compress') return 'images-to-pdf';
  if ((mode === 'photo' || mode === 'signature') && files.length > 1) return 'images-to-pdf';
  return mode;
}

export const acceptFor = (mode: Mode) =>
  mode === 'pdf-compress'
    ? 'application/pdf,.pdf'
    : 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';

export function arrayMove<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
