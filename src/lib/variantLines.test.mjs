import { test } from "node:test";
import assert from "node:assert/strict";

import { variantLine, sizeLabel } from "./variantLines.js";

const tile = (over) => ({ perSqFt: 86, price: 1376, coverage: 16, packUnit: "box", ...over });

test("colourways carry no second line at all", () => {
  const colours = [tile(), tile(), tile(), tile()];
  for (const v of colours) assert.equal(variantLine(colours, v), "");
});

test("sizes show the coverage they disagree about", () => {
  const sizes = [tile({ coverage: 16 }), tile({ coverage: 10 })];
  assert.equal(variantLine(sizes, sizes[0]), "16 sq ft/box");
  assert.equal(variantLine(sizes, sizes[1]), "10 sq ft/box");
});

test("sizes priced apart show the pack price next to the coverage", () => {
  const sheets = [
    tile({ coverage: 32, price: 4158, packUnit: "sheet" }),
    tile({ coverage: 40, price: 5541, packUnit: "sheet" }),
  ];
  assert.equal(variantLine(sheets, sheets[0]), "32 sq ft/sheet · ₹4,158");
  assert.equal(variantLine(sheets, sheets[1]), "40 sq ft/sheet · ₹5,541");
});

test("price alone when only the price differs", () => {
  const packs = [tile({ price: 1376 }), tile({ price: 990 })];
  assert.equal(variantLine(packs, packs[0]), "₹1,376");
  assert.equal(variantLine(packs, packs[1]), "₹990");
});

test("a differing per-sq-ft rate with the same pack price adds nothing", () => {
  const priced = [tile({ perSqFt: 125 }), tile({ perSqFt: 86 })];
  for (const v of priced) assert.equal(variantLine(priced, v), "");
});

test("a product with no coverage figure shows nothing rather than 'undefined'", () => {
  const packs = [tile({ coverage: 0 }), tile({ coverage: 10 })];
  assert.equal(variantLine(packs, packs[0]), "");
  assert.equal(variantLine(packs, packs[1]), "10 sq ft/box");
});

test("sizeLabel says ft only when the numbers multiply out to the coverage", () => {
  assert.equal(sizeLabel("8X4", 32), "8 × 4 ft");
  assert.equal(sizeLabel("10x4", 40), "10 × 4 ft");
  assert.equal(sizeLabel("600X600", 3.87), "600 × 600");
  assert.equal(sizeLabel("8X4", 0), "8 × 4");
  assert.equal(sizeLabel("Large", 10), "Large");
});
