/** Overlay colours: linework only in the older version, and only in the newer one. */
export const REMOVED_RGB: [number, number, number] = [220, 38, 38];
export const ADDED_RGB: [number, number, number] = [37, 99, 235];

const INK = 170;   // darker than this is linework
const NEAR = 225;  // darker than this, within one pixel, still counts as the same line
/** At most this many differing pixels is treated as scan/compression noise, never a revision. */
const NOISE_PIXELS = 12;

function luma(px: Uint8ClampedArray, n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = (px[j] * 299 + px[j + 1] * 587 + px[j + 2] * 114) / 1000;
  return out;
}

/** 1 where the pixel or any of its 8 neighbours is near-ink, so sub-pixel shifts are not reported as changes. */
function nearMask(l: Uint8Array, w: number, h: number): Uint8Array {
  const n = w * h, row = new Uint8Array(n), out = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    row[i] = l[i] < NEAR || (x > 0 && l[i - 1] < NEAR) || (x < w - 1 && l[i + 1] < NEAR) ? 1 : 0;
  }
  for (let i = 0; i < n; i++) out[i] = row[i] || (i >= w && row[i - w]) || (i + w < n && row[i + w]) ? 1 : 0;
  return out;
}

export type InkDiff = { changed: number; ink: number; overlay: Uint8ClampedArray };

/**
 * Compares two same-size RGBA images of a drawing (older, newer).
 * `overlay` paints unchanged linework faded grey, removed linework REMOVED_RGB and added linework ADDED_RGB.
 */
export function diffInk(older: Uint8ClampedArray, newer: Uint8ClampedArray, w: number, h: number): InkDiff {
  const n = w * h;
  const a = luma(older, n), b = luma(newer, n);
  const nearA = nearMask(a, w, h), nearB = nearMask(b, w, h);
  const overlay = new Uint8ClampedArray(n * 4);
  let changed = 0, ink = 0;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const inA = a[i] < INK, inB = b[i] < INK;
    if (inA || inB) ink++;
    let rgb: [number, number, number] | null = null;
    if (inA && !nearB[i]) rgb = REMOVED_RGB;
    else if (inB && !nearA[i]) rgb = ADDED_RGB;
    if (rgb) { changed++; overlay[j] = rgb[0]; overlay[j + 1] = rgb[1]; overlay[j + 2] = rgb[2]; }
    else { const g = 255 - (255 - Math.min(a[i], b[i])) * 0.45; overlay[j] = g; overlay[j + 1] = g; overlay[j + 2] = g; }
    overlay[j + 3] = 255;
  }
  return { changed, ink, overlay };
}

/** True only when nothing beyond noise differs, so a real revision is never reported as a duplicate. */
export function isSameDrawing(diff: { changed: number }): boolean {
  return diff.changed <= NOISE_PIXELS;
}

/** More than half the linework differing means these are two different drawings, not a revision. */
export function isDifferentDrawing(diff: { changed: number; ink: number }): boolean {
  return diff.ink > 0 && diff.changed / diff.ink > 0.5;
}

export type DrawingMatch = "same" | "changed" | "different";
export function classifyDrawing(diff: { changed: number; ink: number }): DrawingMatch {
  return isSameDrawing(diff) ? "same" : isDifferentDrawing(diff) ? "different" : "changed";
}

/** Pages whose shapes differ by more than 1% are different drawings and are not overlaid for detection. */
export function sameShape(w1: number, h1: number, w2: number, h2: number): boolean {
  if (!w1 || !h1 || !w2 || !h2) return false;
  return Math.abs(w1 / h1 - w2 / h2) / (w2 / h2) <= 0.01;
}
