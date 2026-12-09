/**
 * Search-by-photo maths, shared by the index builder (scripts/build-visual-index.mjs, Node) and the
 * browser (lib/visualSearch.js). One copy, so a fingerprint made at build time and one made on a
 * customer's phone are made the same way. Pure: no model, no DOM, no network -- tested in
 * visualSearch.test.mjs.
 *
 * A fingerprint is two things:
 *   v  the model's vectors -- pattern and texture (grain, veining, leather pebble, flutes). A
 *      catalogue product carries one per VIEW (swatch, studio, in-hand): a customer's photo looks
 *      like any of them, and the best-matching view is the one that counts.
 *   c  the average colour in CIELAB -- the exact shade, which the model only roughly keeps. Taken
 *      from the flat swatch, the one photo whose colour is calibrated.
 * and `rank` blends them, because a laminate shopper wants the right texture IN the right shade.
 */

/** The model both sides run. See the --eval numbers in the build script for why this one. */
export const MODEL_ID = "Xenova/dinov2-small";
/** "cls" (the model's summary token) or "mean" (average of every patch). */
export const POOL = "mean";
/** Share of the score given to pattern/texture; the rest is colour. Tuned with --eval on 842
 * products (2026-12-09): 0.5 gave top-1 74% / top-5 89%, against 68% / 85% at 0.7. */
export const VISUAL_WEIGHT = 0.5;

/**
 * A handle's product code -- "ll0016-leather-laminate" → "ll0016", "olive-gold-asa082-asa-laminate"
 * → "asa082". Every product carries one (checked across the catalogue, 2026-12-09: 842 of 842, no
 * two alike), and Shopify search finds products by it exactly, which is what lets photo results run
 * through the normal search with its filters and counts. null if a handle ever lacks one.
 */
export function codeOf(handle) {
  return /(?:^|-)([a-z]{1,4}\d{3,5})(?=-|$)/.exec(String(handle))?.[1] ?? null;
}

/**
 * Lighting correction for a customer's photo ("shades of grey" white balance): estimate the colour
 * of the light from the WHOLE photo, walls and all, and divide it out of the framed square.
 *
 * Warm evening light turns white into cream and grey into beige -- which the colour half of the
 * score reads as a different laminate. The estimate is clamped and applied at partial strength: a
 * photo that is nothing but a red laminate would otherwise be "corrected" to grey. Tuned with
 * --eval (see the build script): STRENGTH and the clamp were chosen there, not guessed.
 *
 * In and out: RGB bytes. Worked in linear light, where light actually multiplies.
 */
// OFF (0): measured 2026-12-09 on 485 held-out shots, it cost more than it gave -- top-1 30% → 21%
// on photos as shot, and only 9% → 11% under a simulated warm cast. Kept, with its tests, for a
// better illuminant estimate to be tried against the same --eval.
export const WB_STRENGTH = 0;
const WB_P = 6; // the norm: 1 is grey-world, ∞ is white-patch; 6 is the usual middle
const WB_CLAMP = [0.8, 1.25];

const fromLinear = (x) => {
  const v = x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
};

/** Per-channel gains that would neutralise the light in `rgb` (the whole photo, small is fine). */
export function lightGains(rgb, strength = WB_STRENGTH) {
  const acc = [0, 0, 0];
  const n = rgb.length / 3;
  for (let i = 0; i < rgb.length; i += 3) {
    for (let k = 0; k < 3; k++) acc[k] += toLinear(rgb[i + k]) ** WB_P;
  }
  const e = acc.map((a) => (a / n) ** (1 / WB_P));
  const grey = (e[0] + e[1] + e[2]) / 3;
  return e.map((ek) => {
    const g = Math.min(WB_CLAMP[1], Math.max(WB_CLAMP[0], ek > 0 ? grey / ek : 1));
    return 1 + strength * (g - 1);
  });
}

/** `rgb` with the gains applied, as new bytes. Also how --eval fakes a warm cast. */
export function applyGains(rgb, gains) {
  const out = new Uint8ClampedArray(rgb.length);
  for (let i = 0; i < rgb.length; i += 3) {
    for (let k = 0; k < 3; k++) out[i + k] = fromLinear(toLinear(rgb[i + k]) * gains[k]);
  }
  return out;
}

function normalize(arr) {
  let sum = 0;
  for (const x of arr) sum += x * x;
  const n = Math.sqrt(sum) || 1;
  return Float32Array.from(arr, (x) => x / n);
}

/**
 * The model's output → one unit vector. Handles the three shapes image models return:
 *   [1, tokens, dims]   transformers (DINOv2): the CLS token, or the mean of the patch tokens
 *   [1, ch, h, w]       convolutional features (MobileViT): averaged over the grid
 *   [1, dims]           an already-pooled vector or logits
 */
export function embedFromOutput(out, pool = POOL) {
  const t = out.last_hidden_state ?? out.pooler_output ?? out.logits ?? Object.values(out)[0];
  const [, a, b, c] = t.dims;
  const data = t.data;
  if (t.dims.length === 3) {
    const tokens = a;
    const dims = b;
    if (pool === "cls") return normalize(data.subarray(0, dims));
    const acc = new Float32Array(dims);
    for (let i = 1; i < tokens; i++) for (let d = 0; d < dims; d++) acc[d] += data[i * dims + d];
    return normalize(acc);
  }
  if (t.dims.length === 4) {
    const ch = a;
    const cells = b * c;
    const acc = new Float32Array(ch);
    for (let k = 0; k < ch; k++) {
      let s = 0;
      for (let j = 0; j < cells; j++) s += data[k * cells + j];
      acc[k] = s / cells;
    }
    return normalize(acc);
  }
  return normalize(data);
}

const toLinear = (u) => {
  const x = u / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};

/**
 * Average colour of RGB bytes (r,g,b,r,g,b...) in CIELAB (D65). Averaged in LINEAR light, as a
 * surface reflects it, then converted -- averaging the gamma-encoded bytes darkens mid-tones.
 */
export function labOf(rgb) {
  let r = 0;
  let g = 0;
  let b = 0;
  const n = rgb.length / 3;
  for (let i = 0; i < rgb.length; i += 3) {
    r += toLinear(rgb[i]);
    g += toLinear(rgb[i + 1]);
    b += toLinear(rgb[i + 2]);
  }
  r /= n;
  g /= n;
  b /= n;
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** Vector → base64 int8, ~4x smaller than float32. Direction is what matters, and int8 keeps it. */
export function quantize(v) {
  let max = 0;
  for (const x of v) max = Math.max(max, Math.abs(x));
  const bytes = Uint8Array.from(v, (x) => (Math.round((x / (max || 1)) * 127) + 256) % 256);
  let s = "";
  for (const byte of bytes) s += String.fromCharCode(byte);
  return btoa(s);
}

/** base64 int8 → unit Float32Array. */
export function dequantize(b64) {
  const s = atob(b64);
  return normalize(Array.from(s, (ch) => {
    const u = ch.charCodeAt(0);
    return u > 127 ? u - 256 : u;
  }));
}

function cosine(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** 1 for the same shade, ~0.37 at ΔE 20 (clearly a different colour), → 0 beyond. */
const colourSimilarity = (a, b) => Math.exp(-Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 20);

/**
 * Catalogue items, best match first, each with its `score` (0-1). An item's `v` is one vector or
 * several (one per view); the closest view is the one that counts.
 * @param {{v: Float32Array, c: number[]}} query
 * @param {{h: string, v: Float32Array | Float32Array[], c: number[]}[]} items
 */
export function rank(query, items, visualWeight = VISUAL_WEIGHT) {
  return items
    .map((it) => {
      // Several views is a list of vectors; one view is a vector (a list of numbers).
      const views = typeof it.v[0] === "number" ? [it.v] : it.v;
      let visual = -1;
      for (const v of views) visual = Math.max(visual, cosine(query.v, v));
      return { h: it.h, score: visualWeight * visual + (1 - visualWeight) * colourSimilarity(query.c, it.c) };
    })
    .sort((x, y) => y.score - x.score);
}
