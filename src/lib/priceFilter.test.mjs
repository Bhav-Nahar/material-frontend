import { test } from "node:test";
import assert from "node:assert/strict";

import { pricedPer, priceStep, priceChipLabel, cleanRange } from "./priceFilter.js";

test("pricedPer names the pack unit the slider actually filters", () => {
  const sheet = { unit: "sq ft", packUnit: "sheet" };
  assert.equal(pricedPer([sheet, sheet]), "sheet");
  assert.equal(pricedPer([sheet, { unit: "sq ft", packUnit: "box" }]), "pack");
  assert.equal(pricedPer([{ unit: "sq ft" }]), "box");
  // Cards already show the pack price: plain "Price" is honest.
  assert.equal(pricedPer([{ unit: null, packUnit: "sheet" }]), null);
  assert.equal(pricedPer([]), null);
});

test("priceStep lands on round rupees", () => {
  assert.equal(priceStep(0, 1500), 10);
  assert.equal(priceStep(0, 9000), 50);
  assert.equal(priceStep(0, 13999), 100);
  assert.equal(priceStep(0, 200000), 500);
});

test("priceChipLabel reads as a sentence fragment", () => {
  assert.equal(priceChipLabel(2000, 5000, "sheet"), "₹2,000 – ₹5,000/sheet");
  assert.equal(priceChipLabel(null, 5000, "sheet"), "Under ₹5,000/sheet");
  assert.equal(priceChipLabel(2000, null, null), "Over ₹2,000");
});

test("cleanRange swaps, clamps and drops untouched ends", () => {
  const b = { min: 0, max: 14000 };
  assert.deepEqual(cleanRange("5000", "2000", b), [2000, 5000]);
  assert.deepEqual(cleanRange("₹3,000", "", b), [3000, null]);
  assert.deepEqual(cleanRange("0", "99999", b), [null, null]);
  assert.deepEqual(cleanRange("abc", "4000", b), [null, 4000]);
});
