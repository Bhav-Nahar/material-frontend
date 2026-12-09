// node --test src/lib/collection.test.mjs
//
// The URL is the collection page's whole filter state, so this covers the one translation that can
// be wrong without anything looking broken: a dropped or malformed filter silently returns MORE
// products than the shopper asked for, which reads as "the filter did nothing".
import assert from "node:assert/strict";
import test from "node:test";
import { readFilters, cleanFacet } from "./collection.js";

test("each Shopify filter id maps to the input Shopify would have handed back", () => {
  const { filters, unresolved } = readFilters(
    "filter.v.availability=In stock" +
      "&filter.p.product_type=Floor tiles" +
      "&filter.p.vendor=Kajaria" +
      "&filter.p.tag=anti-skid" +
      "&filter.v.option.Size=600x600" +
      "&filter.p.m.custom.look=Marble" +
      "&filter.v.m.spec.finish=Matte",
  );

  assert.deepEqual(filters, [
    { available: true },
    { productType: "Floor tiles" },
    { productVendor: "Kajaria" },
    { tag: "anti-skid" },
    { variantOption: { name: "Size", value: "600x600" } },
    { productMetafield: { namespace: "custom", key: "look", value: "Marble" } },
    { variantMetafield: { namespace: "spec", key: "finish", value: "Matte" } },
  ]);
  assert.deepEqual(unresolved, []);
});

test("several values of one facet each become their own input, so Shopify ORs them", () => {
  const { filters } = readFilters("filter.p.m.custom.look=Marble&filter.p.m.custom.look=Cement");
  assert.equal(filters.length, 2);
  assert.equal(filters[1].productMetafield.value, "Cement");
});

test("sort and cursor are not filters, and an unknown param is never guessed at", () => {
  const { filters, unresolved } = readFilters("sort=price-high&cursor=abc&q=marble&look=marble");
  assert.deepEqual(filters, []);
  // Held back for name-matching against the collection's own facets, not passed to Shopify.
  assert.deepEqual(unresolved, [["look", "marble"]]);
});

test("only the end of the price range that was actually set is sent", () => {
  assert.deepEqual(readFilters("price.gte=500").filters, [{ price: { min: 500 } }]);
  assert.deepEqual(readFilters("price.lte=2000").filters, [{ price: { max: 2000 } }]);
  assert.deepEqual(readFilters("price.gte=500&price.lte=2000").filters, [
    { price: { min: 500, max: 2000 } },
  ]);
  assert.deepEqual(readFilters("").filters, []);
});

test("a facet that cannot narrow anything is dropped rather than rendered", () => {
  const oneOption = {
    id: "filter.p.vendor",
    label: "Brand",
    type: "LIST",
    values: [
      { id: "a", label: "Kajaria", count: 12 },
      { id: "b", label: "Somany", count: 0 },
    ],
  };
  assert.equal(cleanFacet(oneOption), null);

  const priced = {
    id: "filter.v.price",
    label: "Price",
    type: "PRICE_RANGE",
    values: [{ id: "filter.v.price", input: '{"price":{"min":0,"max":1844.5}}' }],
  };
  assert.deepEqual(cleanFacet(priced), {
    id: "filter.v.price",
    label: "Price",
    type: "PRICE_RANGE",
    min: 0,
    max: 1844.5,
  });

  // Everything free: a slider from 0 to 0 is a control that cannot move.
  const freeEverything = {
    ...priced,
    values: [{ id: "filter.v.price", input: '{"price":{"min":0,"max":0}}' }],
  };
  assert.equal(cleanFacet(freeEverything), null);
});

test("toSearch keeps two values of one facet as two params, not 'a,b'", async () => {
  const { toSearch, readFilters } = await import("./collection.js");
  const search = toSearch({
    "filter.p.m.custom.colour_family": ["Beige", "Black"],
    sort: "price-asc",
  });
  assert.equal(
    search,
    "filter.p.m.custom.colour_family=Beige&filter.p.m.custom.colour_family=Black&sort=price-asc",
  );
  const values = readFilters(search).filters.map((f) => f.productMetafield.value);
  assert.deepEqual(values, ["Beige", "Black"]);
  assert.equal(toSearch(undefined), "");
});

test("a unit in the facet name moves onto its values; the URL label is untouched", () => {
  const f = cleanFacet({
    id: "filter.v.m.custom.thickness_mm",
    label: "Thickness (mm)",
    type: "LIST",
    values: [
      { id: "a", label: "1.0", count: 410 },
      { id: "b", label: "1.2", count: 6 },
    ],
  });
  assert.equal(f.label, "Thickness");
  assert.deepEqual(f.values.map((v) => [v.label, v.display]), [["1.0", "1.0 mm"], ["1.2", "1.2 mm"]]);
});

test("colour facets carry a swatch per value, null for a name we cannot paint", () => {
  const f = cleanFacet({
    id: "filter.p.m.custom.colour_family",
    label: "Colour",
    type: "LIST",
    values: [
      { id: "a", label: "Beige", count: 3 },
      { id: "b", label: "Terracotta", count: 2 },
    ],
  });
  assert.equal(f.kind, "colour");
  assert.equal(f.values[0].swatch, "#d8c3a0");
  assert.equal(f.values[1].swatch, null);
});

test("withFullPriceTrack swaps in the unfiltered price track only when price is filtered", async () => {
  const { withFullPriceTrack } = await import("./collection.js");
  const narrow = [{ id: "p", type: "PRICE_RANGE", label: "Price", min: 0, max: 3000 }, { id: "x" }];
  const wide = [{ id: "p", type: "PRICE_RANGE", label: "Price", values: [{ input: '{"price":{"min":0,"max":13999}}' }] }];
  let asked = null;
  const fetchWide = async (f) => ((asked = f), wide);

  const out = await withFullPriceTrack(narrow, [{ price: { max: 3000 } }, { a: 1 }], fetchWide);
  assert.equal(out[0].max, 13999);
  assert.deepEqual(asked, [{ a: 1 }]);
  assert.equal(out[1].id, "x");

  asked = null;
  assert.equal(await withFullPriceTrack(narrow, [{ a: 1 }], fetchWide), narrow);
  assert.equal(asked, null);
  assert.equal(await withFullPriceTrack(narrow, [{ price: {} }], async () => { throw new Error(); }), narrow);
});

test("photo search: batch facets merge into one sidebar with exact counts", async () => {
  const { mergeProductFilters } = await import("./collection.js");
  const price = (min, max) => ({ id: "filter.v.price", type: "PRICE_RANGE", label: "Price", values: [{ id: "p", label: "Price", count: 0, input: JSON.stringify({ price: { min, max } }) }] });
  const finish = (values) => ({ id: "filter.p.m.custom.finish", type: "LIST", label: "Finish", values });
  const merged = mergeProductFilters([
    [finish([{ id: "matte", label: "Matte", count: 3, input: "{}" }]), price(1000, 5000)],
    [finish([{ id: "matte", label: "Matte", count: 2, input: "{}" }, { id: "gloss", label: "Gloss", count: 1, input: "{}" }]), price(800, 4000)],
    null,
  ]);
  const f = merged.find((x) => x.id === "filter.p.m.custom.finish");
  assert.deepEqual(f.values.map((v) => [v.label, v.count]), [["Matte", 5], ["Gloss", 1]]);
  assert.deepEqual(JSON.parse(merged.find((x) => x.type === "PRICE_RANGE").values[0].input).price, { min: 800, max: 5000 });
});
