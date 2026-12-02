import { LOW_CONFIDENCE, type FieldKey, type Requirement } from '../types';
import { normalizeText } from './normalize';

const CORE_FIELDS: FieldKey[] = [
  'format', 'minKB', 'maxKB', 'widthPx', 'heightPx', 'physicalWidth', 'physicalHeight', 'unit', 'dpi',
];
const NUMERIC_FIELDS: FieldKey[] = ['minKB', 'maxKB', 'widthPx', 'heightPx', 'physicalWidth', 'physicalHeight', 'dpi'];

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.01);
  return a === b;
}

function numbersIn(text: string): number[] {
  return [...normalizeText(text).matchAll(/\d+(?:\.\d+)?/g)].map((m) => parseFloat(m[0]));
}

/**
 * Decide which fields the user should double-check:
 *  - the AI and the regex parser disagree,
 *  - the AI returned a number that never appears in the text (possible invention),
 *  - the AI missed something the regex parser found,
 *  - internal contradictions (min > max, absurd sizes),
 *  - or confidence is low and nothing more specific can be said.
 */
export function findUncertain(req: Requirement, regexReq: Requirement | null, rawText: string): FieldKey[] {
  const flagged = new Set<FieldKey>();
  const nums = numbersIn(rawText);
  const inText = (v: number) => nums.some((n) => sameValue(n, v) || sameValue(n * 1024, v) || sameValue(n / 1024, v));

  for (const key of CORE_FIELDS) {
    const v = req[key];
    const r = regexReq ? regexReq[key] : null;
    if (v !== null && r !== null && !sameValue(v, r)) flagged.add(key);
    if (v === null && r !== null && ['minKB', 'maxKB', 'widthPx', 'heightPx'].includes(key)) flagged.add(key);
    if (v !== null && NUMERIC_FIELDS.includes(key) && typeof v === 'number' && !inText(v)) flagged.add(key);
  }

  if (req.minKB !== null && req.maxKB !== null && req.minKB > req.maxKB) {
    flagged.add('minKB');
    flagged.add('maxKB');
  }
  if (req.maxKB !== null && (req.maxKB <= 0 || req.maxKB > 25 * 1024)) flagged.add('maxKB');
  if (req.widthPx !== null && (req.widthPx < 10 || req.widthPx > 10000)) flagged.add('widthPx');
  if (req.heightPx !== null && (req.heightPx < 10 || req.heightPx > 10000)) flagged.add('heightPx');
  if (req.dpi !== null && (req.dpi < 50 || req.dpi > 1200)) flagged.add('dpi');
  if ((req.physicalWidth !== null || req.physicalHeight !== null) && !req.unit) flagged.add('unit');

  if (req.confidence < LOW_CONFIDENCE && flagged.size === 0) {
    const filled = CORE_FIELDS.filter((k) => req[k] !== null);
    (filled.length ? filled : (['minKB', 'maxKB', 'widthPx', 'heightPx'] as FieldKey[])).forEach((k) => flagged.add(k));
  }
  return [...flagged];
}

export function needsReview(req: Requirement, uncertain: FieldKey[]): boolean {
  return req.confidence < LOW_CONFIDENCE || uncertain.length > 0;
}
