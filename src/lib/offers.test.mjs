import { test } from "node:test";
import assert from "node:assert/strict";

import { mapOffers, offersForProduct, unlockText } from "./offers.js";

const NOW = Date.parse("2026-12-08T12:00:00Z");

const basic = (over = {}) => ({
  codeDiscount: {
    __typename: "DiscountCodeBasic",
    title: "Flat 500 [PDP]",
    endsAt: null,
    appliesOncePerCustomer: true,
    codes: { nodes: [{ code: "FLAT500" }] },
    context: { __typename: "DiscountBuyerSelectionAll" },
    minimumRequirement: {
      __typename: "DiscountMinimumSubtotal",
      greaterThanOrEqualToSubtotal: { amount: "5000.0" },
    },
    customerGets: {
      value: { __typename: "DiscountAmount", amount: { amount: "500.0" } },
      items: { __typename: "AllDiscountItems", allItems: true },
    },
    ...over,
  },
});

test("a marked, public, fixed-amount code becomes an offer", () => {
  assert.deepEqual(mapOffers([basic()], NOW), [
    {
      code: "FLAT500",
      headline: "₹500 off",
      condition: "On orders over ₹5,000",
      ends: null,
      oncePerCustomer: true,
      minSubtotal: 5000,
      minQuantity: null,
      perk: null,
    },
  ]);
});

/** The reason for the marker: the scratch-card codes are open to everyone in Shopify. */
test("an unmarked code is never shown, even when anyone could use it", () => {
  assert.deepEqual(mapOffers([basic({ title: "Signup scratch card — ₹750 OFF" })], NOW), []);
});

test("the marker is matched case-insensitively", () => {
  assert.equal(mapOffers([basic({ title: "flat 500 [pdp]" })], NOW).length, 1);
});

test("codes limited to a segment or named customers are not shown", () => {
  for (const t of ["DiscountCustomerSegments", "DiscountCustomers"]) {
    assert.deepEqual(mapOffers([basic({ context: { __typename: t } })], NOW), [], t);
  }
});

test("an expired code is dropped and a live one says when it ends, in IST", () => {
  assert.deepEqual(mapOffers([basic({ endsAt: "2026-12-01T00:00:00Z" })], NOW), []);
  // 18:30 UTC on the 31st is already 1 Jan in India.
  assert.equal(mapOffers([basic({ endsAt: "2026-12-31T18:30:00Z" })], NOW)[0].ends, "Ends 1 Jan");
});

test("percentages, quantity minimums and capped freight read honestly", () => {
  const pct = basic({
    customerGets: {
      value: { __typename: "DiscountPercentage", percentage: 0.1 },
      items: { __typename: "AllDiscountItems", allItems: true },
    },
    minimumRequirement: { __typename: "DiscountMinimumQuantity", greaterThanOrEqualToQuantity: "3" },
  });
  const [p] = mapOffers([pct], NOW);
  assert.equal(p.headline, "10% off");
  assert.equal(p.condition, "On 3 or more items");

  const freight = {
    codeDiscount: {
      __typename: "DiscountCodeFreeShipping",
      title: "FREESHIPPING2026 [PDP]",
      endsAt: null,
      appliesOncePerCustomer: false,
      codes: { nodes: [{ code: "FREESHIPPING2026" }] },
      context: { __typename: "DiscountBuyerSelectionAll" },
      minimumRequirement: null,
      maximumShippingPrice: { amount: "100.0" },
    },
  };
  // Not "Free shipping": the code covers freight only up to ₹100.
  assert.equal(mapOffers([freight], NOW)[0].headline, "₹100 off freight");
  assert.equal(mapOffers([freight], NOW)[0].condition, null);
});

test("product- and collection-scoped codes only reach their own products", () => {
  const scoped = mapOffers(
    [
      basic({
        codes: { nodes: [{ code: "ONLYTHIS" }] },
        customerGets: {
          value: { __typename: "DiscountAmount", amount: { amount: "100" } },
          items: { __typename: "DiscountProducts", products: { nodes: [{ id: "p1" }] } },
        },
      }),
      basic({
        codes: { nodes: [{ code: "LEATHER" }] },
        customerGets: {
          value: { __typename: "DiscountAmount", amount: { amount: "100" } },
          items: { __typename: "DiscountCollections", collections: { nodes: [{ id: "c9" }] } },
        },
      }),
      basic(),
    ],
    NOW,
  );

  const codes = (product) => offersForProduct(scoped, product).map((o) => o.code);
  assert.deepEqual(codes({ id: "p1", collectionIds: [] }), ["ONLYTHIS", "FLAT500"]);
  assert.deepEqual(codes({ id: "p2", collectionIds: ["c9"] }), ["LEATHER", "FLAT500"]);
  assert.deepEqual(codes({ id: "p2", collectionIds: [] }), ["FLAT500"]);
  // Scope is server detail; it does not travel to the browser.
  assert.equal("productIds" in offersForProduct(scoped, { id: "p1" })[0], false);
});

test("the unlock line counts packs of this product, rounding up", () => {
  const sheet = { price: 1999, packUnit: "sheet" };
  assert.equal(unlockText({ minSubtotal: 5000 }, sheet), "3 sheets unlock this");
  assert.equal(unlockText({ minSubtotal: 1500 }, sheet), "1 sheet unlocks this");
  assert.equal(unlockText({ minQuantity: 3 }, { price: 800, packUnit: "box" }), "3 boxes unlock this");
  assert.equal(unlockText({}, sheet), null);
});

test("volume tiers read as a ladder, in lakh, with the free doorstep carry", () => {
  const tier = (code, pct, min) =>
    basic({
      codes: { nodes: [{ code }] },
      customerGets: {
        value: { __typename: "DiscountPercentage", percentage: pct },
        items: { __typename: "AllDiscountItems", allItems: true },
      },
      minimumRequirement: {
        __typename: "DiscountMinimumSubtotal",
        greaterThanOrEqualToSubtotal: { amount: String(min) },
      },
    });
  const offers = mapOffers([tier("TEXTURE5", 0.05, 500000), tier("TEXTURE1", 0.01, 50000)], NOW);
  assert.deepEqual(offers.map((o) => o.code), ["TEXTURE1", "TEXTURE5"]);
  assert.equal(offers[0].condition, "On orders over ₹50,000");
  assert.equal(offers[1].condition, "On orders over ₹5 lakh");
  assert.equal(offers[1].perk, "Free doorstep delivery");
  // 26 sheets is actionable; 251 is not, so it is left to the order value.
  assert.equal(unlockText(offers[0], { price: 1999, packUnit: "sheet" }), "26 sheets unlock this");
  assert.equal(unlockText(offers[1], { price: 1999, packUnit: "sheet" }), null);
});
