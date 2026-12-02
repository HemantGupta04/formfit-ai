const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/**
 * Turn English / Hindi / Hinglish requirement text into a canonical,
 * lower-case form where units are always one of: kb mb cm mm in px dpi,
 * digits are ASCII and dimension separators are a plain " x ".
 */
export function normalizeText(input: string): string {
  let s = input.normalize('NFC');
  s = s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
  s = s.replace(/[–—−]/g, '-');
  s = s.replace(/[×✕✖]/g, ' x ');
  s = s.toLowerCase();
  // 1,024 -> 1024 (thousands separators)
  s = s.replace(/(\d),(\d{3})(?!\d)/g, '$1$2');

  // Resolution first, so "dots per inch" is not read as inches.
  s = s.replace(/dots\s*per\s*inch|(?<![a-z])dpi(?![a-z])|डीपीआई|डी\.?\s?पी\.?\s?आई\.?/g, ' dpi ');
  // File sizes
  s = s.replace(/(?<![a-z])(?:kilo\s*bytes?|kbs?|kib|k\.b\.?)(?![a-z])|केबी|किलो\s*बाइट्?स?/g, ' kb ');
  s = s.replace(/(?<![a-z])(?:mega\s*bytes?|mbs?|mib)(?![a-z])|एमबी|मेगा\s*बाइट्?स?/g, ' mb ');
  // Lengths
  s = s.replace(/(?<![a-z])(?:centi\s*met(?:er|re)s?|cms?)(?![a-z])|सेंटीमीटर|सेमी|से\.\s?मी\.?|सें\.\s?मी\.?/g, ' cm ');
  s = s.replace(/(?<![a-z])(?:milli\s*met(?:er|re)s?|mms?)(?![a-z])|मिलीमीटर|मिमी/g, ' mm ');
  s = s.replace(/(?<![a-z])inch(?:es)?(?![a-z])|इंच/g, ' in ');
  s = s.replace(/(\d)\s*(?:"|”|″)/g, '$1 in ');
  s = s.replace(/(?<![a-z])(?:pixels?|pxs?)(?![a-z])|पिक्सेल्स?|पिक्सल्स?/g, ' px ');

  // 140*60 and "140 by 60" -> "140 x 60"
  s = s.replace(/(\d)\s*\*\s*(?=\d)/g, '$1 x ');
  s = s.replace(
    /(\d(?:\.\d+)?)\s*(px|cm|mm|in)?\s+(?:by|बाय)\s+(?=\d)/g,
    (_m, n: string, u?: string) => `${n} ${u ?? ''} x `,
  );

  return s.replace(/\s+/g, ' ').trim();
}
