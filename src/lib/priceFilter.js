import { formatPrice } from "../utils/formatPrice.js";

/**
 * The price filter's unit problem, in one place.
 *
 * Cards show ₹ PER SQ FT ("₹251/sq ft"), but Shopify's price filter can only filter on the
 * variant price -- the price of one sheet or box. A slider reading "₹0 – ₹13,999" under cards
 * reading "₹251/sq ft" looks broken: the shopper cannot map one onto the other (user, 2026-11-30).
 * There is no storefront filter on unit price, and converting a per-sq-ft range into a sheet-price
 * range is only right when every product has the same coverage -- 8 x 4 and 10 x 4 sheets do not.
 * So the filter keeps filtering what Shopify can filter, and SAYS which price it is.
 *
 * Returns the pack unit to name ("sheet", "box"), "pack" when the listing mixes units, or null
 * when the cards already show the pack price -- then "Price" needs no qualifier.
 */
export function pricedPer(products) {
  const units = new Set(
    (products ?? []).filter((p) => p.unit === "sq ft").map((p) => p.packUnit || "box"),
  );
  if (units.size === 0) return null;
  return units.size === 1 ? [...units][0] : "pack";
}

/** Slider step that lands on round rupees: ₹10 under ₹2k, ₹50 under ₹10k, then ₹100/₹500. */
export function priceStep(min, max) {
  const span = max - min;
  if (span <= 2000) return 10;
  if (span <= 10000) return 50;
  if (span <= 50000) return 100;
  return 500;
}

/** Chip text: "Under ₹5,000", "Over ₹2,000", "₹2,000 – ₹5,000", then "/sheet" when it applies. */
export function priceChipLabel(min, max, per) {
  const suffix = per ? `/${per}` : "";
  if (min && max) return `₹${formatPrice(min)} – ₹${formatPrice(max)}${suffix}`;
  if (max) return `Under ₹${formatPrice(max)}${suffix}`;
  return `Over ₹${formatPrice(min ?? 0)}${suffix}`;
}

/**
 * A typed range made safe to send: numbers only, inside the bounds, low end first. Ends that sit
 * on the bounds come back null -- an untouched end must not narrow anything.
 */
export function cleanRange(lo, hi, bounds) {
  const num = (v) => {
    const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
    return Number.isFinite(n) && String(v ?? "").trim() !== "" ? n : null;
  };
  let a = num(lo);
  let b = num(hi);
  if (a != null && b != null && a > b) [a, b] = [b, a];
  const clamp = (n) => Math.min(bounds.max, Math.max(bounds.min, Math.round(n)));
  a = a == null ? null : clamp(a);
  b = b == null ? null : clamp(b);
  return [a != null && a > bounds.min ? a : null, b != null && b < bounds.max ? b : null];
}
