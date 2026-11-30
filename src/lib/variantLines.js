import { formatPrice } from "../utils/formatPrice.js";

/**
 * The second line on a variant button: the coverage and the price, each ONLY when the variants
 * disagree about it.
 *
 * The rule is that a field has to earn its place by VARYING. A control whose job is to show what
 * separates the options should not be mostly a constant: four colourways repeating "16 sq ft/box"
 * and the headline price underneath each is noise. So colourways, which share size and price, get
 * no second line at all.
 *
 * PRICE came out on 2026-09-05 on the grounds that the catalogue did not price variants apart, and
 * the note left here said to put it back "the day the catalogue has such a product and it reads
 * wrong". That day was 2026-11-29: the polymer laminates sell 8 x 4 ft at Rs 4,158 and 10 x 4 ft at
 * Rs 5,541, and choosing the bigger sheet moved the headline price by Rs 1,383 with nothing on the
 * button to say so. It comes back as the SHEET (pack) price -- what the shopper actually pays for
 * the thing on the button -- not the per-sq-ft rate, which the headline already shows.
 *
 * Pure and separate from the component so every branch of the variance rule is asserted; the
 * uniform case is the one most of the catalogue hits.
 */
export function variantLine(variants, v) {
  const varies = (read) => new Set(variants.map(read)).size > 1;

  const parts = [];
  if (varies((x) => x.coverage) && v.coverage > 0) parts.push(`${v.coverage} sq ft/${v.packUnit}`);
  if (varies((x) => x.price) && v.price > 0) parts.push(`₹${formatPrice(v.price)}`);

  // "" rather than a space, so the button closes up instead of reserving a blank row.
  return parts.join(" · ");
}

/**
 * "8X4" -> "8 × 4 ft" when the two numbers multiply out to the variant's coverage in sq ft, which
 * is how we KNOW they are feet. Anything else -- "600X600" (mm), "Large", a value with no coverage
 * figure -- gets the × and keeps its own wording, because guessing a unit would print a wrong one.
 */
export function sizeLabel(value, coverage) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*$/.exec(String(value));
  if (!m) return value;
  const [w, h] = [Number(m[1]), Number(m[2])];
  const feet = coverage > 0 && Math.abs(w * h - coverage) < 0.01;
  return `${m[1]} × ${m[2]}${feet ? " ft" : ""}`;
}
