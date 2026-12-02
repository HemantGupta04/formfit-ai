import { EMPTY_REQUIREMENT, type Kind, type OutFormat, type PhysUnit, type Requirement } from '../types';
import { toKB } from '../units';
import { normalizeText } from './normalize';

/**
 * Offline fallback parser. Understands English, Hindi (Devanagari) and
 * Hinglish ("photo 50kb se kam honi chahiye"). It is deliberately
 * conservative: anything it has to guess is written into `notes` and lowers
 * `confidence`.
 */

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const UNIT = String.raw`(?:(px|cm|mm|in)(?![a-z]))`;

type Role = 'min' | 'max';
type Rule = [RegExp, Role];

// Order matters: negations first ("not less than" must not read as "less than").
const BEFORE_RULES: Rule[] = [
  [/(?:not|no|never)\s+(?:be\s+)?(?:less|lower|smaller|below|under|lesser)(?:\s+than)?/g, 'min'],
  [/(?:not|no|never)\s+(?:be\s+)?(?:more|greater|larger|bigger|higher|exceed(?:ing)?|over|above)(?:\s+than)?|cannot\s+exceed|can't\s+exceed/g, 'max'],
  [
    /kam\s*se\s*kam|km\s*se\s*km|कम\s*से\s*कम|न्यूनतम|nyuntam|at\s*least|atleast|minimum|(?<![a-z])min(?![a-z])|greater\s+than|more\s+than|larger\s+than|bigger\s+than|above|over|>=|≥|>/g,
    'min',
  ],
  [
    /zyada\s*se\s*zyada|jyada\s*se\s*jyada|jada\s*se\s*jada|ज.{0,2}यादा\s*से\s*ज.{0,2}यादा|अधिक\s*से\s*अधिक|अधिकतम|adhiktam|at\s*most|atmost|up\s*to|upto|maximum|(?<![a-z])max(?![a-z])|less\s+than|lesser\s+than|lower\s+than|smaller\s+than|below|under|within|limit(?:ed)?(?:\s+to)?|<=|≤|</g,
    'max',
  ],
];

const GREATER_WORDS = String.raw`(?:zyada|jyada|jada|jyaada|zyaada|adhik|upar|bada|badi|ज.{0,2}यादा|अधिक|ऊपर|बड़[ाी])`;
const LESSER_WORDS = String.raw`(?:kam|km|kum|chhota|chota|choti|neeche|niche|कम|छोटा|छोटी|नीचे)`;
const NOT_WORDS = String.raw`(?:nahi|nhi|nahin|नहीं|na(?![a-z]))`;

const AFTER_RULES: Rule[] = [
  [new RegExp(String.raw`(?:se|से)\s*(?:kam|km|कम)\s*${NOT_WORDS}`), 'min'],
  [new RegExp(String.raw`(?:se|से)\s*${GREATER_WORDS}\s*${NOT_WORDS}`), 'max'],
  [new RegExp(String.raw`(?:se|से)\s*${GREATER_WORDS}|or\s+(?:more|above|greater|larger|bigger|over)|and\s+(?:above|over|more|up)|\+`), 'min'],
  [
    new RegExp(
      String.raw`(?:se|से)\s*${LESSER_WORDS}|(?:^|\s)(?:tak|तक)(?![a-z])|or\s+(?:less|below|under|smaller|lower|fewer)|and\s+(?:below|under)|(?:ke|के)\s*(?:andar|ander|अंदर|भीतर)|\(\s*max(?:imum)?\s*\)|(?:^|\s)max(?:imum)?(?![a-z])|within`,
    ),
    'max',
  ],
];

function maskRange(text: string, start: number, end: number): string {
  return text.slice(0, start) + ' '.repeat(end - start) + text.slice(end);
}

/** Closest direction keyword in `s`, or null. */
function roleFromRules(s: string, rules: Rule[], pick: 'closest' | 'first'): Role | null {
  let work = s;
  const hits: { role: Role; at: number }[] = [];
  for (const [re, role] of rules) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const m of work.matchAll(g)) {
      if (!m[0].trim()) continue;
      hits.push({ role, at: pick === 'closest' ? m.index! + m[0].length : -m.index! });
      work = maskRange(work, m.index!, m.index! + m[0].length);
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.at - a.at);
  return hits[0].role;
}

function beforeClause(text: string, idx: number): string {
  let before = text.slice(Math.max(0, idx - 40), idx);
  const lastNum = [...before.matchAll(/\d+(?:\.\d+)?\s*(?:px|cm|mm|in|dpi|kb|mb)?/g)].pop();
  if (lastNum) before = before.slice(lastNum.index! + lastNum[0].length);
  const parts = before.split(/[,;\n]|(?<![a-z])(?:and|aur|but|और|lekin|लेकिन)(?![a-z])|&/);
  return parts[parts.length - 1];
}

function afterClause(text: string, end: number): string {
  let after = text.slice(end, end + 34);
  const cut = after.search(/[,;\n]|\d|(?<![a-z])(?:and|aur|but|और|lekin|लेकिन)(?![a-z])|&/);
  if (cut >= 0) after = after.slice(0, cut);
  return after;
}

interface SizeResult {
  minKB: number | null;
  maxKB: number | null;
  explicit: boolean;
  notes: string[];
  conflict: boolean;
}

function parseSizes(text: string): SizeResult {
  const notes: string[] = [];
  let minKB: number | null = null;
  let maxKB: number | null = null;
  let explicit = false;
  let conflict = false;
  let work = text;

  // 1) Ranges: "20 kb to 50 kb", "between 20 and 50 kb", "10 से 20 kb"
  const rangeRe = new RegExp(
    String.raw`${NUM}\s*(kb|mb)?\s*(?:-|to|and|&|se|से|aur|और|till|upto)\s*${NUM}\s*(kb|mb)(?![a-z])`,
    'g',
  );
  const ranges = [...work.matchAll(rangeRe)];
  for (const m of ranges) {
    const unit2 = m[4] as 'kb' | 'mb';
    const unit1 = (m[2] as 'kb' | 'mb' | undefined) ?? unit2;
    const a = toKB(parseFloat(m[1]), unit1);
    const b = toKB(parseFloat(m[3]), unit2);
    if (minKB === null && maxKB === null) {
      minKB = Math.min(a, b);
      maxKB = Math.max(a, b);
      explicit = true;
    } else {
      conflict = true;
    }
  }
  for (const m of [...ranges].reverse()) work = maskRange(work, m.index!, m.index! + m[0].length);

  // 2) Single values with a direction keyword (before or after the number).
  const singleRe = new RegExp(String.raw`${NUM}\s*(kb|mb)(?![a-z])`, 'g');
  const unlabeled: number[] = [];
  const mins: number[] = [];
  const maxs: number[] = [];
  for (const m of work.matchAll(singleRe)) {
    const kb = toKB(parseFloat(m[1]), m[2] as 'kb' | 'mb');
    const start = m.index!;
    const end = start + m[0].length;
    const role =
      roleFromRules(beforeClause(work, start), BEFORE_RULES, 'closest') ??
      roleFromRules(afterClause(work, end), AFTER_RULES, 'first');
    if (role === 'min') mins.push(kb);
    else if (role === 'max') maxs.push(kb);
    else unlabeled.push(kb);
  }

  if (mins.length || maxs.length) explicit = true;
  if (minKB === null && mins.length) minKB = mins[0];
  if (maxKB === null && maxs.length) maxKB = maxs[0];
  if (mins.length + maxs.length + (ranges.length ? 1 : 0) > 2 && (mins.length > 1 || maxs.length > 1)) {
    conflict = true;
    notes.push('Several size limits found — used the first of each; please check.');
  }

  if (unlabeled.length) {
    if (minKB === null && maxKB === null && unlabeled.length === 2) {
      minKB = Math.min(...unlabeled);
      maxKB = Math.max(...unlabeled);
      notes.push('Two sizes found without min/max words — assumed smaller = minimum, larger = maximum.');
    } else if (maxKB === null) {
      maxKB = unlabeled[0];
      notes.push(`Assumed ${unlabeled[0]} KB is the maximum size.`);
      if (unlabeled.length > 1) conflict = true;
    }
  }

  if (minKB !== null && maxKB !== null && minKB > maxKB) {
    [minKB, maxKB] = [maxKB, minKB];
    notes.push('Minimum was larger than maximum — swapped them.');
    conflict = true;
  }
  return { minKB, maxKB, explicit, notes, conflict };
}

interface DimResult {
  widthPx: number | null;
  heightPx: number | null;
  physicalWidth: number | null;
  physicalHeight: number | null;
  unit: PhysUnit | null;
  notes: string[];
}

const HEIGHT_FIRST_AFTER = /^\s*[\s(\[]*(?:h|ht|height|l|length|ऊ.{0,2}चाई|ल.{0,2}बाई)\s*(?:x|\*)\s*(?:w|wd|width|b|breadth|चौ.{1,2}ाई)\s*[)\]]?/;
const HEIGHT_FIRST_BEFORE = /(?:(?:^|[\s(\[:])(?:h|ht|height|l|length)|ऊ.{0,2}चाई|ल.{0,2}बाई)\s*(?:x|\*)\s*(?:w|wd|width|b|breadth|चौ.{1,2}ाई)\s*[)\]]?\s*[:=-]?\s*$/;

function parseDims(text: string): DimResult {
  const notes: string[] = [];
  const out: DimResult = { widthPx: null, heightPx: null, physicalWidth: null, physicalHeight: null, unit: null, notes };

  const pairRe = new RegExp(
    String.raw`${NUM}\s*(?:${UNIT})?\s*(?:\(\s*(w|h|width|height)\s*\))?\s*x\s*${NUM}\s*(?:${UNIT})?\s*(?:\(\s*(w|h|width|height)\s*\))?`,
    'g',
  );
  for (const m of text.matchAll(pairRe)) {
    const end = m.index! + m[0].length;
    if (/^\s*dpi/.test(text.slice(end))) continue; // "200 x 200 dpi" is a resolution
    if (/^\s*(?:kb|mb)/.test(text.slice(end))) continue;
    let a = parseFloat(m[1]);
    let b = parseFloat(m[4]);
    let unit = (m[2] ?? m[5] ?? null) as 'px' | PhysUnit | null;
    if (!unit) {
      if (a >= 50 && b >= 50) {
        unit = 'px';
        notes.push('Dimensions had no unit — assumed pixels.');
      } else {
        unit = 'cm';
        notes.push('Dimensions had no unit — assumed centimetres.');
      }
    }
    const la = m[3];
    const lb = m[6];
    const labelSwap = (la && /^h/.test(la)) || (lb && /^w/.test(lb));
    const ctxSwap =
      HEIGHT_FIRST_AFTER.test(text.slice(end, end + 30)) ||
      HEIGHT_FIRST_BEFORE.test(text.slice(Math.max(0, m.index! - 30), m.index!));
    if (labelSwap || ctxSwap) [a, b] = [b, a];

    if (unit === 'px') {
      out.widthPx = Math.round(a);
      out.heightPx = Math.round(b);
    } else {
      out.physicalWidth = a;
      out.physicalHeight = b;
      out.unit = unit;
    }
    return out;
  }

  // Labelled single values: "width 200 px", "height: 3.5 cm", "230 px high"
  const take = (value: number, unit: string | undefined, axis: 'w' | 'h') => {
    const u = (unit ?? (value >= 50 ? 'px' : 'cm')) as 'px' | PhysUnit;
    if (u === 'px') {
      if (axis === 'w') out.widthPx = Math.round(value);
      else out.heightPx = Math.round(value);
    } else {
      if (axis === 'w') out.physicalWidth = value;
      else out.physicalHeight = value;
      out.unit = u;
    }
  };
  const w1 = new RegExp(String.raw`(?:width|wide|चौ.{1,2}ाई|chaudai|chodai|breadth)\s*(?:of|is|:|=|-|should\s*be|must\s*be)?\s*${NUM}\s*(?:${UNIT})?`).exec(text);
  const w2 = new RegExp(String.raw`${NUM}\s*(?:${UNIT})?\s*(?:wide|width|\(\s*w\s*\))`).exec(text);
  const h1 = new RegExp(String.raw`(?:height|high|tall|ऊ.{0,2}चाई|ल.{0,2}बाई|unchai|lambai|length)\s*(?:of|is|:|=|-|should\s*be|must\s*be)?\s*${NUM}\s*(?:${UNIT})?`).exec(text);
  const h2 = new RegExp(String.raw`${NUM}\s*(?:${UNIT})?\s*(?:high|tall|height|\(\s*h\s*\))`).exec(text);
  if (w1) take(parseFloat(w1[1]), w1[2], 'w');
  else if (w2) take(parseFloat(w2[1]), w2[2], 'w');
  if (h1) take(parseFloat(h1[1]), h1[2], 'h');
  else if (h2) take(parseFloat(h2[1]), h2[2], 'h');
  return out;
}

const FORMAT_MAP: Record<string, OutFormat> = {
  jpg: 'jpg', jpeg: 'jpg', jfif: 'jpg', png: 'png', webp: 'webp', pdf: 'pdf',
  'जेपीजी': 'jpg', 'पीएनजी': 'png', 'पीडीएफ': 'pdf',
};

function parseFormat(text: string): { format: OutFormat | null; mixedPdf: boolean } {
  const found: OutFormat[] = [];
  for (const m of text.matchAll(/(?<![a-z])(jpe?g|jfif|png|webp|pdf)(?![a-z])|जेपीजी|पीएनजी|पीडीएफ/g)) {
    const f = FORMAT_MAP[m[0]];
    if (f && !found.includes(f)) found.push(f);
  }
  const mixedPdf = found.includes('pdf') && found.length > 1;
  return { format: found[0] ?? null, mixedPdf };
}

const BG_WORDS = String.raw`white|सफेद|सफ़ेद|safed|light\s+(?:blue|grey|gray)|off[\s-]?white|cream|blue|red|grey|gray|black`;

function parseBackground(text: string): string | null {
  const m =
    new RegExp(String.raw`(${BG_WORDS})\s*(?:colou?r(?:ed)?\s*)?(?:background|backdrop|bg|पृष्ठभूमि|prishthbhumi)`).exec(text) ??
    new RegExp(String.raw`background\s*(?:colou?r\s*)?(?:should\s*be|must\s*be|is|:|=|-)?\s*(${BG_WORDS})`).exec(text);
  if (!m) return null;
  const w = m[1].replace(/\s+/g, ' ');
  if (/white|सफेद|सफ़ेद|safed|cream/.test(w)) return 'white';
  return w;
}

function parseDpi(text: string): number | null {
  const m = /(\d{2,4})\s*dpi/.exec(text) ?? /dpi\s*[:=]?\s*(\d{2,4})/.exec(text);
  if (!m) return null;
  const v = parseInt(m[1], 10);
  return v >= 50 && v <= 1200 ? v : null;
}

export function guessKind(rawText: string, format: OutFormat | null = null): Kind {
  const t = normalizeText(rawText);
  if (format === 'pdf') return 'document';
  const sig = t.search(/sign(?:ature|ing)?|हस्ताक्षर|dastkhat|dastakhat|दस्तखत/);
  const photo = t.search(/photo|picture|image|pic(?![a-z])|फोटो|तस्वीर|चित्र|passport/);
  const doc = t.search(/certificate|marksheet|document|दस्तावेज|प्रमाण\s*पत्र/);
  if (sig >= 0 && (photo < 0 || sig < photo)) return 'signature';
  if (photo >= 0) return 'photo';
  if (doc >= 0) return 'document';
  return 'photo';
}

export interface RegexParseResult {
  requirement: Requirement;
  kind: Kind;
}

export function parseRequirementRegex(rawText: string): RegexParseResult {
  const text = normalizeText(rawText);
  const size = parseSizes(text);
  const dims = parseDims(text);
  const fmt = parseFormat(text);
  const dpi = parseDpi(text);
  const background = parseBackground(text);

  const hasSize = size.minKB !== null || size.maxKB !== null;
  const hasDims = dims.widthPx !== null || dims.heightPx !== null || dims.physicalWidth !== null || dims.physicalHeight !== null;

  let confidence = 0.1;
  if (hasSize || hasDims) {
    confidence = 0.25;
    if (hasSize) confidence += size.explicit ? 0.4 : 0.25;
    if (hasDims) confidence += 0.2;
    if (fmt.format) confidence += 0.1;
    if (size.conflict) confidence -= 0.2;
    if (fmt.mixedPdf) confidence -= 0.15;
    if (dims.notes.some((n) => n.includes('no unit'))) confidence -= 0.1;
  }

  const notes = [...size.notes, ...dims.notes];
  if (fmt.mixedPdf) notes.push('Both PDF and image formats mentioned — check the format.');
  if (!hasSize && !hasDims) notes.push('Could not find any size or dimension in the text.');

  const requirement: Requirement = {
    ...EMPTY_REQUIREMENT,
    format: fmt.format,
    minKB: size.minKB,
    maxKB: size.maxKB,
    widthPx: dims.widthPx,
    heightPx: dims.heightPx,
    physicalWidth: dims.physicalWidth,
    physicalHeight: dims.physicalHeight,
    unit: dims.unit,
    dpi,
    background,
    notes: notes.join(' '),
    confidence: Math.max(0, Math.min(0.95, Math.round(confidence * 100) / 100)),
  };
  return { requirement, kind: guessKind(rawText, fmt.format) };
}
