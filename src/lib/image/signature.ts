/**
 * Signature clean-up. Pure array code (no canvas) so it can be unit-tested.
 *
 *  1. Estimate the paper brightness locally and divide it out → removes
 *     shadows, gradients and uneven lighting.
 *  2. Threshold (Otsu) → soft ink coverage ("alpha") per pixel.
 *  3. Drop specks and page-edge lines (connected components).
 *  4. Paint ink in a single colour on pure white.
 *  5. Crop tightly around the ink.
 */

export interface SignatureResult {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  inkColor: [number, number, number];
}

function percentileGrid(gray: Uint8ClampedArray, w: number, h: number, B: number, pct: number): { grid: Float32Array; gw: number; gh: number } {
  const gw = Math.ceil(w / B);
  const gh = Math.ceil(h / B);
  const grid = new Float32Array(gw * gh);
  const hist = new Uint32Array(256);
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      hist.fill(0);
      let count = 0;
      const y1 = Math.min(h, (cy + 1) * B);
      const x1 = Math.min(w, (cx + 1) * B);
      for (let y = cy * B; y < y1; y++) {
        for (let x = cx * B; x < x1; x++) {
          hist[gray[y * w + x]]++;
          count++;
        }
      }
      const target = count * pct;
      let acc = 0;
      let v = 255;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= target) {
          v = i;
          break;
        }
      }
      grid[cy * gw + cx] = v;
    }
  }
  return { grid, gw, gh };
}

function dilate3(grid: Float32Array, gw: number, gh: number): Float32Array {
  const out = new Float32Array(grid.length);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) m = Math.max(m, grid[yy * gw + xx]);
        }
      }
      out[y * gw + x] = m;
    }
  }
  return out;
}

function blur3(grid: Float32Array, gw: number, gh: number): Float32Array {
  const out = new Float32Array(grid.length);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) {
            s += grid[yy * gw + xx];
            n++;
          }
        }
      }
      out[y * gw + x] = s / n;
    }
  }
  return out;
}

/** Per-pixel paper brightness (bilinear over the coarse grid). */
export function estimatePaper(gray: Uint8ClampedArray, w: number, h: number): Float32Array {
  const B = Math.max(8, Math.round(Math.min(w, h) / 20));
  const { grid, gw, gh } = percentileGrid(gray, w, h, B, 0.8);
  const smooth = blur3(blur3(dilate3(grid, gw, gh), gw, gh), gw, gh);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const gy = Math.max(0, Math.min(gh - 1, (y + 0.5) / B - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(gh - 1, y0 + 1);
    const fy = gy - y0;
    for (let x = 0; x < w; x++) {
      const gx = Math.max(0, Math.min(gw - 1, (x + 0.5) / B - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(gw - 1, x0 + 1);
      const fx = gx - x0;
      const a = smooth[y0 * gw + x0] * (1 - fx) + smooth[y0 * gw + x1] * fx;
      const b = smooth[y1 * gw + x0] * (1 - fx) + smooth[y1 * gw + x1] * fx;
      out[y * w + x] = a * (1 - fy) + b * fy;
    }
  }
  return out;
}

export function otsu(hist: Uint32Array): number {
  let total = 0;
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    total += hist[i];
    sum += i * hist[i];
  }
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

interface Component {
  area: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  touchesEdge: boolean;
  id: number;
}

function label(mask: Uint8Array, w: number, h: number): { labels: Int32Array; comps: Component[] } {
  const labels = new Int32Array(w * h);
  const comps: Component[] = [];
  const stack = new Int32Array(w * h);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue;
    const id = comps.length + 1;
    const c: Component = { area: 0, minX: w, maxX: 0, minY: h, maxY: 0, touchesEdge: false, id };
    let sp = 0;
    stack[sp++] = start;
    labels[start] = id;
    while (sp > 0) {
      const p = stack[--sp];
      const x = p % w;
      const y = (p - x) / w;
      c.area++;
      if (x < c.minX) c.minX = x;
      if (x > c.maxX) c.maxX = x;
      if (y < c.minY) c.minY = y;
      if (y > c.maxY) c.maxY = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) c.touchesEdge = true;
      // 8-connectivity so thin diagonal strokes stay together
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (mask[q] && !labels[q]) {
            labels[q] = id;
            stack[sp++] = q;
          }
        }
      }
    }
    comps.push(c);
  }
  return { labels, comps };
}

/**
 * @returns the cleaned, tightly-cropped signature on white, or null if no ink was found.
 */
export function cleanSignature(rgba: Uint8ClampedArray, w: number, h: number): SignatureResult | null {
  const n = w * h;
  const gray = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) gray[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;

  const paper = estimatePaper(gray, w, h);
  const norm = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = Math.min(255, (gray[i] * 255) / Math.max(paper[i], 40));
    norm[i] = v;
    hist[norm[i]]++;
  }

  let darkish = 0;
  for (let i = 0; i < 200; i++) darkish += hist[i];
  if (darkish < Math.max(8, n * 0.0002)) return null;

  const t = otsu(hist);
  const thHi = Math.max(140, Math.min(220, t + 10));
  const range = thHi * 0.55;
  const alpha = new Float32Array(n);
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, Math.min(1, ((thHi - norm[i]) / range) * 1.15));
    alpha[i] = a;
    if (a > 0.35) mask[i] = 1;
  }

  const { labels, comps } = label(mask, w, h);
  const minArea = Math.max(6, Math.round(n * 0.00001));
  const keep = new Uint8Array(comps.length + 1);
  let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
  for (const c of comps) {
    const bw = c.maxX - c.minX + 1;
    const bh = c.maxY - c.minY + 1;
    const edgeLine = c.touchesEdge && (bw > 0.6 * w || bh > 0.6 * h);
    if (c.area < minArea || edgeLine) continue;
    keep[c.id] = 1;
    bx0 = Math.min(bx0, c.minX); by0 = Math.min(by0, c.minY);
    bx1 = Math.max(bx1, c.maxX); by1 = Math.max(by1, c.maxY);
  }
  if (bx1 < 0) return null;

  // Ink colour = mean paper-normalised colour of solid ink pixels.
  let r = 0, g = 0, b = 0, cnt = 0;
  for (let i = 0; i < n; i++) {
    if (alpha[i] > 0.85 && keep[labels[i]]) {
      const f = 255 / Math.max(paper[i], 40);
      r += Math.min(255, rgba[i * 4] * f);
      g += Math.min(255, rgba[i * 4 + 1] * f);
      b += Math.min(255, rgba[i * 4 + 2] * f);
      cnt++;
    }
  }
  let ink: [number, number, number] = cnt ? [r / cnt, g / cnt, b / cnt] : [20, 20, 40];
  const lum = (ink[0] * 299 + ink[1] * 587 + ink[2] * 114) / 1000;
  if (lum > 90) ink = [ink[0] * (90 / lum), ink[1] * (90 / lum), ink[2] * (90 / lum)];
  ink = [Math.round(ink[0]), Math.round(ink[1]), Math.round(ink[2])];

  const margin = Math.max(4, Math.round(0.05 * Math.max(bx1 - bx0 + 1, by1 - by0 + 1)));
  const x0 = Math.max(0, bx0 - margin);
  const y0 = Math.max(0, by0 - margin);
  const x1 = Math.min(w - 1, bx1 + margin);
  const y1 = Math.min(h - 1, by1 + margin);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;

  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const src = (y0 + y) * w + (x0 + x);
      const a = keep[labels[src]] ? alpha[src] : 0;
      const o = (y * cw + x) * 4;
      out[o] = 255 - a * (255 - ink[0]);
      out[o + 1] = 255 - a * (255 - ink[1]);
      out[o + 2] = 255 - a * (255 - ink[2]);
      out[o + 3] = 255;
    }
  }
  return { rgba: out, width: cw, height: ch, inkColor: ink };
}
