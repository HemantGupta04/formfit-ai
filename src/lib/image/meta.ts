/**
 * Byte-level helpers for JPEG / PNG files produced by canvas:
 *  - embed a DPI value,
 *  - append harmless filler so a file reaches a required minimum size.
 * Both keep the files fully valid; image pixels are never touched.
 */

let crcTable: Uint32Array | null = null;
export function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const isJpeg = (b: Uint8Array) => b.length > 4 && b[0] === 0xff && b[1] === 0xd8;
const isPng = (b: Uint8Array) =>
  b.length > 33 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

const hasJfif = (b: Uint8Array) =>
  b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46 && b[10] === 0;

/** Offset just after SOI and (if present) the JFIF APP0 segment. */
function jpegInsertOffset(b: Uint8Array): number {
  if (hasJfif(b)) return 4 + ((b[4] << 8) | b[5]);
  return 2;
}

export function setJpegDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (!isJpeg(bytes)) return bytes;
  const d = Math.max(1, Math.min(65535, Math.round(dpi)));
  if (hasJfif(bytes)) {
    const out = bytes.slice();
    out[13] = 1; // units: dots per inch
    out[14] = d >> 8; out[15] = d & 255;
    out[16] = d >> 8; out[17] = d & 255;
    return out;
  }
  const seg = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, d >> 8, d & 255, d >> 8, d & 255, 0, 0,
  ]);
  const out = new Uint8Array(bytes.length + seg.length);
  out.set(bytes.subarray(0, 2), 0);
  out.set(seg, 2);
  out.set(bytes.subarray(2), 2 + seg.length);
  return out;
}

export function readJpegDpi(bytes: Uint8Array): number | null {
  if (!isJpeg(bytes) || !hasJfif(bytes) || bytes[13] !== 1) return null;
  return (bytes[14] << 8) | bytes[15];
}

/** Insert COM (comment) segments totalling exactly `extra` bytes (min 4). */
export function padJpeg(bytes: Uint8Array, extra: number): Uint8Array {
  if (!isJpeg(bytes) || extra <= 0) return bytes;
  const total = Math.max(4, Math.floor(extra));
  const segs: Uint8Array[] = [];
  let remaining = total;
  while (remaining > 0) {
    let segTotal = Math.min(remaining, 65535 + 2);
    // If the leftover would be too small for a segment, borrow from this one.
    if (remaining - segTotal > 0 && remaining - segTotal < 4) segTotal -= 4 - (remaining - segTotal);
    const lenField = segTotal - 2; // marker (2 bytes) is not counted in the length
    const seg = new Uint8Array(segTotal);
    seg[0] = 0xff; seg[1] = 0xfe;
    seg[2] = lenField >> 8; seg[3] = lenField & 255;
    seg.fill(0x20, 4);
    segs.push(seg);
    remaining -= segTotal;
  }
  const at = jpegInsertOffset(bytes);
  const out = new Uint8Array(bytes.length + total);
  out.set(bytes.subarray(0, at), 0);
  let p = at;
  for (const s of segs) {
    out.set(s, p);
    p += s.length;
  }
  out.set(bytes.subarray(at), p);
  return out;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function insertAfterIhdr(bytes: Uint8Array, chunks: Uint8Array[]): Uint8Array {
  const at = 33; // 8-byte signature + 25-byte IHDR chunk
  const add = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(bytes.length + add);
  out.set(bytes.subarray(0, at), 0);
  let p = at;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  out.set(bytes.subarray(at), p);
  return out;
}

export function setPngDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (!isPng(bytes)) return bytes;
  const ppm = Math.round(dpi / 0.0254);
  const data = new Uint8Array(9);
  const dv = new DataView(data.buffer);
  dv.setUint32(0, ppm);
  dv.setUint32(4, ppm);
  data[8] = 1; // unit: metre
  return insertAfterIhdr(bytes, [pngChunk('pHYs', data)]);
}

/** Insert one tEXt chunk so the file grows by exactly `extra` bytes (min 20). */
export function padPng(bytes: Uint8Array, extra: number): Uint8Array {
  if (!isPng(bytes) || extra <= 0) return bytes;
  const total = Math.max(20, Math.floor(extra));
  const dataLen = total - 12;
  const data = new Uint8Array(dataLen);
  const key = 'Comment\0';
  for (let i = 0; i < key.length; i++) data[i] = key.charCodeAt(i);
  data.fill(0x20, key.length);
  return insertAfterIhdr(bytes, [pngChunk('tEXt', data)]);
}

export function setDpi(bytes: Uint8Array, mime: string, dpi: number): Uint8Array {
  if (mime === 'image/jpeg') return setJpegDpi(bytes, dpi);
  if (mime === 'image/png') return setPngDpi(bytes, dpi);
  return bytes;
}

export function padToSize(bytes: Uint8Array, mime: string, extra: number): Uint8Array {
  if (mime === 'image/jpeg') return padJpeg(bytes, extra);
  if (mime === 'image/png') return padPng(bytes, extra);
  return bytes;
}

export function canPadMime(mime: string): boolean {
  return mime === 'image/jpeg' || mime === 'image/png';
}
