export type OutFormat = 'jpg' | 'png' | 'webp' | 'pdf';
export type PhysUnit = 'cm' | 'mm' | 'in';
/** What the user is uploading. Drives defaults (signature cleaning, PDF handling). */
export type Kind = 'photo' | 'signature' | 'document';
/** Which processing pipeline runs. */
export type Mode = 'photo' | 'signature' | 'pdf-compress' | 'images-to-pdf';

/** The strict JSON contract returned by the AI parser (and the regex fallback). */
export interface Requirement {
  format: OutFormat | null;
  minKB: number | null;
  maxKB: number | null;
  widthPx: number | null;
  heightPx: number | null;
  physicalWidth: number | null;
  physicalHeight: number | null;
  unit: PhysUnit | null;
  dpi: number | null;
  background: string | null;
  notes: string;
  confidence: number; // 0..1
}

export type FieldKey = keyof Requirement;

export const EMPTY_REQUIREMENT: Requirement = {
  format: null,
  minKB: null,
  maxKB: null,
  widthPx: null,
  heightPx: null,
  physicalWidth: null,
  physicalHeight: null,
  unit: null,
  dpi: null,
  background: null,
  notes: '',
  confidence: 0,
};

export interface ParseResponse {
  requirement: Requirement;
  kind: Kind;
  source: 'ai' | 'regex' | 'preset';
  /** Fields the user should double-check. */
  uncertain: FieldKey[];
  warning?: string;
}

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const LOW_CONFIDENCE = 0.6;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
