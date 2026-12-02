/**
 * PRESETS — the single place to edit exam / form presets.
 *
 * Add a row, change a number, save: the dropdown updates automatically.
 *
 * Values are the commonly published limits at the time of writing
 * (last reviewed: 2026-12). Where third-party guides disagreed we picked the
 * range that satisfies ALL of the cited limits. Upload rules change every
 * cycle and between notifications, so the app shows PRESET_DISCLAIMER next to
 * every preset. Always verify against the official notification.
 *
 * Field meanings: see `Requirement` in src/lib/types.ts. Use either
 * widthPx/heightPx OR physicalWidth/physicalHeight + unit (+ optional dpi).
 */
import type { Kind, Requirement } from '@/lib/types';

export const PRESET_DISCLAIMER = 'Specs change every year. Verify against the official notification.';
export const PRESETS_REVIEWED = '2026-12';

export interface Preset {
  id: string;
  exam: string;
  item: 'Photo' | 'Signature';
  kind: Kind;
  /** Only the fields that are known; the rest default to null. */
  spec: Partial<Omit<Requirement, 'confidence'>>;
  /** Extra context shown with the preset. */
  note?: string;
}

export const PRESETS: Preset[] = [
  {
    id: 'ssc-photo',
    exam: 'SSC',
    item: 'Photo',
    kind: 'photo',
    spec: { format: 'jpg', minKB: 20, maxKB: 50, physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm', background: 'white' },
    note: 'Several recent SSC notices capture the photo live instead of an upload. Use this only if your notice asks for a file.',
  },
  {
    id: 'ssc-signature',
    exam: 'SSC',
    item: 'Signature',
    kind: 'signature',
    spec: { format: 'jpg', minKB: 10, maxKB: 20, physicalWidth: 6, physicalHeight: 2, unit: 'cm', background: 'white' },
    note: 'Some notices print 4.0 cm width in an annexure. Check yours.',
  },
  {
    id: 'upsc-photo',
    exam: 'UPSC',
    item: 'Photo',
    kind: 'photo',
    spec: { format: 'jpg', minKB: 20, maxKB: 200, widthPx: 350, heightPx: 350 },
    note: 'Guides cite 20–200 KB and 20–300 KB; the stricter range is used. Name and date may need to be on the photo.',
  },
  {
    id: 'upsc-signature',
    exam: 'UPSC',
    item: 'Signature',
    kind: 'signature',
    spec: { format: 'jpg', minKB: 20, maxKB: 100, widthPx: 350, heightPx: 350, background: 'white' },
    note: 'Guides disagree on signature limits; the stricter range is used.',
  },
  {
    id: 'ibps-photo',
    exam: 'IBPS',
    item: 'Photo',
    kind: 'photo',
    spec: { format: 'jpg', minKB: 20, maxKB: 50, widthPx: 200, heightPx: 230 },
  },
  {
    id: 'ibps-signature',
    exam: 'IBPS',
    item: 'Signature',
    kind: 'signature',
    spec: { format: 'jpg', minKB: 10, maxKB: 20, widthPx: 140, heightPx: 60, background: 'white' },
  },
  {
    id: 'rrb-photo',
    exam: 'RRB',
    item: 'Photo',
    kind: 'photo',
    spec: { format: 'jpg', minKB: 20, maxKB: 50, physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm' },
    note: 'Recent RRB notices capture the photo live. Use this only if your notice asks for a file.',
  },
  {
    id: 'rrb-signature',
    exam: 'RRB',
    item: 'Signature',
    kind: 'signature',
    spec: { format: 'jpg', minKB: 30, maxKB: 49, widthPx: 140, heightPx: 60, background: 'white' },
    note: 'Some RRB notices print 30–49 KB, others 10–40 KB; check yours.',
  },
  {
    id: 'neet-photo',
    exam: 'NEET',
    item: 'Photo',
    kind: 'photo',
    spec: { format: 'jpg', minKB: 10, maxKB: 200, background: 'white' },
    note: 'No pixel size is published. Keep the face clear, ears visible.',
  },
  {
    id: 'neet-signature',
    exam: 'NEET',
    item: 'Signature',
    kind: 'signature',
    spec: { format: 'jpg', minKB: 10, maxKB: 30, background: 'white' },
    note: 'Guides cite 10–100, 10–50 and 3–30 KB; 10–30 KB satisfies all of them.',
  },
  {
    id: 'jee-photo',
    exam: 'JEE',
    item: 'Photo',
    kind: 'photo',
    spec: { format: 'jpg', minKB: 10, maxKB: 200, physicalWidth: 3.5, physicalHeight: 4.5, unit: 'cm', background: 'white' },
  },
  {
    id: 'jee-signature',
    exam: 'JEE',
    item: 'Signature',
    kind: 'signature',
    spec: { format: 'jpg', minKB: 10, maxKB: 30, physicalWidth: 3.5, physicalHeight: 1.5, unit: 'cm', background: 'white' },
    note: 'Guides cite 10–100, 10–50 and 4–30 KB; 10–30 KB satisfies all of them.',
  },
  {
    id: 'passport-photo',
    exam: 'Passport',
    item: 'Photo',
    kind: 'photo',
    spec: { format: 'jpg', minKB: 10, maxKB: 250, widthPx: 630, heightPx: 810, background: 'white' },
    note: 'The portal checks the exact pixel size.',
  },
  {
    id: 'passport-signature',
    exam: 'Passport',
    item: 'Signature',
    kind: 'signature',
    spec: { format: 'jpg', maxKB: 100, background: 'white' },
    note: 'No exact pixel size is published; 100 KB is the most conservative figure cited.',
  },
];

export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function presetLabel(p: Preset): string {
  return `${p.exam} — ${p.item}`;
}
