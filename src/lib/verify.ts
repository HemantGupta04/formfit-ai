import type { Mode, OutFormat, Requirement } from './types';
import { byteWindow, formatBytes, resolveDimensions } from './units';
import { sizeSummary } from './summary';

export interface Check {
  id: string;
  label: string;
  expected: string;
  actual: string;
  status: 'pass' | 'fail' | 'info';
  /** Plain-language explanation, shown when a requirement is not met. */
  why?: string;
}

export interface OutputInfo {
  bytes: number;
  format: OutFormat;
  width?: number;
  height?: number;
  pages?: number;
  dpiEmbedded?: number | null;
}

export function buildChecks(
  req: Requirement,
  mode: Mode,
  out: OutputInfo,
  ctx: { reason?: string } = {},
): Check[] {
  const checks: Check[] = [];
  const isPdfMode = mode === 'pdf-compress' || mode === 'images-to-pdf';

  // Format
  const wantFormat: OutFormat | null = isPdfMode ? 'pdf' : req.format;
  if (wantFormat) {
    const ok = wantFormat === out.format;
    checks.push({
      id: 'format',
      label: 'File format',
      expected: wantFormat.toUpperCase(),
      actual: out.format.toUpperCase(),
      status: ok ? 'pass' : 'fail',
      why: ok ? undefined : 'The output could not be created in the requested format on this browser.',
    });
  }

  // Size
  if (req.minKB || req.maxKB) {
    const win = byteWindow(req.minKB, req.maxKB);
    const ok = out.bytes >= win.minBytes && out.bytes <= win.maxBytes;
    let why: string | undefined;
    if (!ok) {
      if (out.bytes > win.maxBytes) {
        why =
          ctx.reason ??
          `The file is ${formatBytes(out.bytes)} but the limit is ${req.maxKB} KB. Try a simpler image, or if the size is not fixed, allow smaller dimensions.`;
      } else {
        why = ctx.reason ?? `The file is smaller than the ${req.minKB} KB minimum and could not be enlarged for this format.`;
      }
    }
    checks.push({
      id: 'size',
      label: 'File size',
      expected: sizeSummary(req) ?? '',
      actual: formatBytes(out.bytes),
      status: ok ? 'pass' : 'fail',
      why,
    });
  }

  // Dimensions
  if (!isPdfMode) {
    const d = resolveDimensions(req);
    if ((d.widthPx || d.heightPx) && out.width && out.height) {
      const okW = !d.widthPx || d.widthPx === out.width;
      const okH = !d.heightPx || d.heightPx === out.height;
      checks.push({
        id: 'dimensions',
        label: 'Dimensions',
        expected: `${d.widthPx ?? 'any'}×${d.heightPx ?? 'any'} px`,
        actual: `${out.width}×${out.height} px`,
        status: okW && okH ? 'pass' : 'fail',
        why: okW && okH ? undefined : 'The output size differs from the requirement.',
      });
    }
  }

  // DPI
  if (req.dpi && !isPdfMode) {
    const ok = out.dpiEmbedded === req.dpi;
    checks.push({
      id: 'dpi',
      label: 'Resolution (DPI)',
      expected: `${req.dpi} DPI`,
      actual: out.dpiEmbedded ? `${out.dpiEmbedded} DPI` : 'not stored',
      status: ok ? 'pass' : 'info',
      why: ok ? undefined : 'DPI can only be stored inside JPG and PNG files. Most portals check pixels and size, not this value.',
    });
  }

  // Background
  if (req.background && !isPdfMode) {
    const white = /white/i.test(req.background);
    if (mode === 'signature' && white) {
      checks.push({ id: 'background', label: 'Background', expected: req.background, actual: 'pure white', status: 'pass' });
    } else {
      checks.push({
        id: 'background',
        label: 'Background',
        expected: req.background,
        actual: 'not changed',
        status: 'info',
        why: 'We cannot change the background of a photo. Take it against a plain wall in good light.',
      });
    }
  }

  if (isPdfMode && out.pages) {
    checks.push({ id: 'pages', label: 'Pages', expected: '—', actual: String(out.pages), status: 'info' });
  }
  return checks;
}

export const allMet = (checks: Check[]) => checks.every((c) => c.status !== 'fail');
