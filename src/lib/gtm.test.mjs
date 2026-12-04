// node --test src/lib/gtm.test.mjs
//
// `gtmItem` is the single shape EVERY event carries, so a card product, a cart line and a PDP
// variant have to come out of it identical field-for-field and at the same price. If they drift,
// every funnel report joins on nothing and nothing in the app breaks loudly enough to notice.

import assert from "node:assert/strict";
import test from "node:test";

import {
  gtmItem,
  gtmProductItem,
  gtmCheckout,
  gtmPromotion,
  getNumericId,
  itemsValue,
  pushAddToCart,
  pushRemoveFromCart,
  pushPurchase,
} from "./gtm.js";

// What mapProducts returns for a product priced per sq ft: `price` is the per-sq-ft DISPLAY price,
// the box figures sit in packPrice / packCompare.
const card = {
  id: "gid://shopify/Product/771",
  variantId: "gid://shopify/ProductVariant/9001",
  handle: "carrara-subway",
  title: "Carrara Subway",
  category: "Tiles",
  sku: "TL-05295",
  price: 119,
  comparePrice: 212,
  packPrice: 1844.5,
  packCompare: 3286,
  images: ["https://cdn/a.jpg", "https://cdn/b.jpg"],
};

// What /api/cart returns per line: `price` is the box price.
const line = {
  productId: "gid://shopify/Product/771",
  variantId: "gid://shopify/ProductVariant/9001",
  handle: "carrara-subway",
  title: "Carrara Subway",
  category: "Tiles",
  variantTitle: "600x600",
  sku: "TL-05295",
  image: "https://cdn/a.jpg",
  price: 1844.5,
  comparePrice: 3286,
  quantity: 15,
};

const pdp = () =>
  gtmProductItem(
    { id: card.id, handle: card.handle, title: card.title, category: card.category, media: [{ url: "https://cdn/a.jpg" }] },
    { id: card.variantId, title: "600x600", sku: card.sku, price: 1844.5, comparePrice: 3286, perSqFt: 119, perSqFtCompare: 212 },
    3,
  );

test("getNumericId strips the gid", () => {
  assert.equal(getNumericId("gid://shopify/ProductVariant/9001"), 9001);
  assert.equal(getNumericId(9001), 9001);
  assert.equal(getNumericId(null), 0);
});

test("card, cart line and PDP agree on the join keys AND the price", () => {
  for (const item of [gtmItem(card), gtmItem(line), pdp()]) {
    assert.equal(item.item_id, "TL-05295", "item_id is the SKU, as Lucira's container reads it");
    assert.equal(item.shopify_product_id, "771");
    assert.equal(item.shopify_variant_id, "9001");
    assert.equal(item.item_name, "Carrara Subway");
    assert.equal(item.item_brand, "Texture House");
    // The box price everywhere -- a per-sq-ft card and a per-box cart line must not disagree.
    assert.equal(item.price, 1844.5);
    assert.equal(item.discount, 1441.5);
    assert.equal(item.compare_at_price, 3286);
  }
});

test("the per-sq-ft rate is kept as its own field, never as `price`", () => {
  assert.equal(gtmItem(card).price_per_sqft, 119);
  assert.equal(pdp().price_per_sqft, 119);
  // A cart line knows no per-sq-ft rate, and must not invent a 0 for it.
  assert.equal("price_per_sqft" in gtmItem(line), false);
});

test("no compare-at means no discount, and compare_at_price falls back to price", () => {
  const item = gtmItem({ ...line, comparePrice: 0 });
  assert.equal(item.discount, 0);
  assert.equal(item.compare_at_price, 1844.5);
});

test("a compare-at BELOW the selling price is not a negative discount", () => {
  const item = gtmItem({ ...line, comparePrice: 50 });
  assert.equal(item.discount, 0);
  assert.equal(item.compare_at_price, 1844.5);
});

test("item_id falls back to variant, product, then handle -- never 0", () => {
  assert.equal(gtmItem({ ...line, sku: null }).item_id, "9001");
  assert.equal(gtmItem({ ...line, sku: null, variantId: null }).item_id, "771");
  assert.equal(gtmItem({ handle: "carrara-subway", title: "X", price: 1 }).item_id, "carrara-subway");
});

test("a saved wishlist row (productHandle, no handle) still gets a URL and handle", () => {
  const item = gtmItem({ productHandle: "carrara-subway", title: "X", price: 10 });
  assert.equal(item.item_handle, "carrara-subway");
  assert.match(item.item_url, /\/products\/carrara-subway$/);
});

test("list name rides on the item, and only when there is one", () => {
  const listed = gtmItem({ ...card, listName: "collection:subway-tiles" }, 4);
  assert.equal(listed.item_list_name, "collection:subway-tiles");
  assert.equal(listed.item_list_id, "collection_subway_tiles");
  assert.equal(listed.index, 5);
  assert.equal("item_list_name" in gtmItem(line), false);
});

test("quantity is a whole number of boxes, at least 1", () => {
  assert.equal(gtmItem({ ...line, quantity: 0 }).quantity, 1);
  assert.equal(gtmItem({ ...line, quantity: "3" }).quantity, 3);
});

test("itemsValue is price x quantity, to the paisa", () => {
  assert.equal(itemsValue([gtmItem(line), gtmItem({ ...line, quantity: 2 })]), 31356.5);
});

test("gtmCheckout is GA4's ecommerce object", () => {
  const payload = gtmCheckout({
    items: [line, { ...line, quantity: 2 }],
    value: 30000.005,
    coupon: null,
    payment_type: "Razorpay",
    shipping_tier: "",
  });
  assert.equal(payload.currency, "INR");
  assert.equal(payload.value, 30000.01);
  // No coupon key at all -- GA4 would report a placeholder string as a real coupon.
  assert.equal("coupon" in payload, false);
  // Empty extras are dropped, real ones kept.
  assert.equal("shipping_tier" in payload, false);
  assert.equal(payload.payment_type, "Razorpay");
  assert.deepEqual(payload.items.map((i) => i.index), [1, 2]);
});

test("gtmCheckout defaults value to the items' total", () => {
  assert.equal(gtmCheckout({ items: [line] }).value, 27667.5);
  assert.equal(gtmCheckout({ items: [line], coupon: "MATERIAL250" }).coupon, "MATERIAL250");
});

test("gtmPromotion uses GA4's promotion fields", () => {
  assert.deepEqual(gtmPromotion({ id: "terra-collection", name: "Terra collection" }, 1), {
    promotion_id: "terra-collection",
    promotion_name: "Terra collection",
    creative_name: "",
    creative_slot: "home_hero_2",
    location_id: "home",
  });
});

/* ---------------------------------------------------------------- what reaches the dataLayer */

const withDataLayer = (fn) => {
  globalThis.window = { dataLayer: [], location: { origin: "https://texturehouse.in" } };
  try {
    fn();
    return globalThis.window.dataLayer;
  } finally {
    delete globalThis.window;
  }
};

test("cart events carry the item under `products`, never under `ecommerce`", () => {
  const layer = withDataLayer(() => {
    pushAddToCart(gtmItem(line));
    pushRemoveFromCart(gtmItem({ ...line, sku: "OTHER" }));
  });
  assert.deepEqual(layer.map((e) => e.event), ["addToCart", "removeFromCart"]);
  for (const entry of layer) {
    assert.equal(entry.products.item_name, "Carrara Subway");
    assert.equal("ecommerce" in entry, false);
  }
});

test("checkout events clear ecommerce first, then push GA4's own format", () => {
  const layer = withDataLayer(() => pushPurchase(gtmCheckout({ items: [line], transaction_id: "#1001" })));
  assert.deepEqual(layer[0], { ecommerce: null });
  assert.equal(layer[1].event, "purchase");
  assert.equal(layer[1].ecommerce.transaction_id, "#1001");
  assert.equal(layer[1].ecommerce.items[0].item_id, "TL-05295");
});
