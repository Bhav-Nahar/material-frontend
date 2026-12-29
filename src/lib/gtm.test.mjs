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
  gtmCustomer,
  getNumericId,
  itemsValue,
  pushAddToCart,
  pushRemoveFromCart,
  pushPurchase,
  pushProductView,
  pushProductImpression,
  pushViewCart,
  promoClickName,
  pushCallClick,
  pushPromoClick,
  pushWhatsappClick,
  pushLogin,
  pushSignup,
  ga4Ecommerce,
  pushLogout,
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

test("gtmPromotion describes the banner and its slot", () => {
  assert.deepEqual(gtmPromotion({ id: "feel-the-difference", name: "Feel the difference" }, 1), {
    promo_id: "feel-the-difference",
    promo_name: "Feel the difference",
    creative_name: "Feel the difference",
    promo_position: "home_hero_2",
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

// Exactly the fields the container's "GA4 - ecomm - event" tag reads for each event.
test("productView carries what the GA4 tag reads off D - products", () => {
  const [push] = withDataLayer(() => pushProductView(pdp()));
  assert.equal(push.event, "productView");
  const p = push.products;
  assert.equal(p.sku, "TL-05295");
  assert.equal(p.productId, "771");
  assert.equal(p.variantId, "9001");
  assert.equal(p.productName, "Carrara Subway");
  assert.equal(p.productType, "Tiles");
  assert.equal(p.material, "Tiles");
  assert.equal(p.currency, "INR");
  assert.equal(p.price, 1844.5);
  assert.equal(p.offerPrice, 1844.5, "offerPrice is the selling price, as the tag uses it");
  assert.equal(p.compareAtPrice, 3286);
});

test("addToCart: products.price is per unit, value is the total", () => {
  const [push] = withDataLayer(() => pushAddToCart(gtmItem({ ...line, price: 7630, comparePrice: 0, quantity: 3 })));
  assert.equal(push.value, 22890);
  assert.equal(push.currency, "INR");
  assert.equal(push.products.price, 7630);
  assert.equal(push.products.quantity, 3);
  assert.equal(push.products.currency, "INR");
  assert.equal("ecommerce" in push, false);
});

test("removeFromCart sends the product under both products and cart", () => {
  const [push] = withDataLayer(() => pushRemoveFromCart(gtmItem(line)));
  assert.equal(push.products.sku, "TL-05295");
  assert.deepEqual(push.cart, push.products);
});

test("productImpression is an array in Lucira's snake_case", () => {
  const [push] = withDataLayer(() =>
    pushProductImpression([gtmItem({ ...card, listName: "collection:tiles" }, 0)]),
  );
  const [i] = push.products;
  assert.equal(i.item_sku, "TL-05295");
  assert.equal(i.item_id, "771", "item_id is the PRODUCT id here, as in Lucira's impression");
  assert.equal(i.item_name, "Carrara Subway");
  assert.equal(i.category, "Tiles");
  assert.equal(i.offer_price, 1844.5);
  assert.equal(i.index, 1);
  assert.equal(i.item_list_name, "collection:tiles");
});

test("viewCart sends cart.totalValue and Lucira's cart items", () => {
  const [push] = withDataLayer(() => pushViewCart(gtmCheckout({ items: [line], value: 27667.5 })));
  assert.equal(push.cart.totalValue, 27667.5);
  assert.equal(push.cart.currency, "INR");
  const [i] = push.cart.items;
  assert.equal(i.sku, "TL-05295");
  assert.equal(i.id, "771");
  assert.equal(i.product_name, "Carrara Subway");
  assert.equal(i.productType, "Tiles");
  assert.equal(i.quantity, 15);
});

test("promoClickName joins the section and the card", () => {
  assert.equal(promoClickName("topCategory", "All laminates"), "topCategoryAllLaminates");
  assert.equal(promoClickName("shopByType", "Fluted, Linen & Fabric"), "shopByTypeFlutedLinenFabric");
});

test("promoClick names the click and fills in the page, as Lucira pushes it", () => {
  const clickOn = (title, pathname, ...args) => {
    const [push] = withDataLayer(() => {
      globalThis.document = { title };
      globalThis.window.location = { pathname };
      try {
        pushPromoClick(...args);
      } finally {
        delete globalThis.document;
      }
    });
    return push;
  };

  assert.deepEqual(clickOn("Texture House — laminates in Mumbai", "/", "homepageBanner"), {
    event: "promoClick",
    promoClick: {
      promo_id: "N/A",
      promo_name: "Texture House — laminates in Mumbai",
      creative_name: "homepageBanner",
      location_id: "/",
    },
  });

  const { promoClick } = clickOn("Carrara | Texture House", "/products/carrara", "chatWithExperts", {
    productId: "gid://shopify/Product/771",
  });
  assert.equal(promoClick.promo_id, "771");
  assert.equal(promoClick.promo_name, "Carrara");
  assert.equal(promoClick.location_id, "/products/carrara");

  const pincode = clickOn("Carrara | Texture House", "/products/carrara", "headerPincode", { promoName: "400001" });
  assert.equal(pincode.promoClick.promo_name, "400001");
});

test("WhatsApp and call clicks have one creative_name each, and promo_name says where it was", () => {
  globalThis.document = { title: "Carrara | Texture House" };
  try {
    for (const [push, name] of [[pushWhatsappClick, "whatsappClick"], [pushCallClick, "callClick"]]) {
      const [{ promoClick }] = withDataLayer(() => push("Floating button", { productId: "gid://shopify/Product/771" }));
      assert.equal(promoClick.creative_name, name);
      assert.equal(promoClick.promo_name, "Floating button");
      assert.equal(promoClick.promo_id, "771");
    }
  } finally {
    delete globalThis.document;
  }
});

test("checkout steps: eventModel cleared, then { event, eventModel } as Lucira pushes it", () => {
  const layer = withDataLayer(() =>
    pushPurchase(
      gtmCheckout({
        items: [line],
        transaction_id: "#1001",
        tax: 4220.47,
        shipping: 500,
        coupon: "MATERIAL250",
        payment_type: "Razorpay",
        payment_id: "pay_123",
        amount_paid: 5000,
      }),
    ),
  );
  assert.deepEqual(layer[0], { eventModel: null });
  const push = layer[1];
  assert.deepEqual(Object.keys(push).sort(), ["event", "eventModel"]);
  assert.equal(push.event, "purchase");
  // Exactly GA4's purchase parameters -- payment_id / amount_paid / payment_type are not.
  assert.deepEqual(push.eventModel, {
    currency: "INR",
    value: 27667.5,
    transaction_id: "#1001",
    coupon: "MATERIAL250",
    shipping: 500,
    tax: 4220.47,
    items: [
      {
        item_id: "TL-05295",
        item_name: "Carrara Subway",
        affiliation: "Texture House",
        item_brand: "Texture House",
        item_category: "Tiles",
        item_variant: "600x600",
        price: 1844.5,
        discount: 1441.5,
        quantity: 15,
        index: 0,
        productId: "771",
        variant_id: "9001",
      },
    ],
  });
});

test("each checkout step sends only its own GA4 parameters", () => {
  const data = gtmCheckout({ items: [line], shipping_tier: "standard", payment_type: "Razorpay", checkout_step: "x" });
  assert.deepEqual(Object.keys(ga4Ecommerce("begin_checkout", data)), ["currency", "value", "items"]);
  assert.equal(ga4Ecommerce("add_shipping_info", data).shipping_tier, "standard");
  assert.equal("payment_type" in ga4Ecommerce("add_shipping_info", data), false);
  assert.equal(ga4Ecommerce("add_payment_info", data).payment_type, "Razorpay");
  assert.equal("checkout_step" in ga4Ecommerce("purchase", data), false);
  // No empty strings and no custom item fields.
  const item = ga4Ecommerce("begin_checkout", data).items[0];
  assert.equal("item_category2" in item, false);
  assert.equal("shopify_product_id" in item, false);
  assert.equal(item.variant_id, "9001", "Lucira's Facebook tag reads variant_id");
  assert.equal("item_url" in item, false);
});

const asha = { id: "gid://shopify/Customer/55", name: "Asha Rao", email: "a@x.in", mobile: "919800000000" };

test("login is Lucira's exact shape", () => {
  const layer = withDataLayer(() => pushLogin(asha));
  assert.deepEqual(layer, [
    {
      event: "login",
      user: {
        id: "gid://shopify/Customer/55",
        mobile: "+919800000000",
        phone: "+919800000000",
        email: "a@x.in",
        name: "Asha Rao",
        cuid: "+919800000000",
      },
    },
  ]);
});

test("a bare id becomes the gid, a 10-digit mobile gets +91", () => {
  const [push] = withDataLayer(() => pushLogin({ id: "55", name: "A", mobile: "9800000000" }));
  assert.equal(push.user.id, "gid://shopify/Customer/55");
  assert.equal(push.user.mobile, "+919800000000");
});

test("signup: Lucira's signup, then GA4's sign_up", () => {
  const layer = withDataLayer(() => pushSignup(asha, "sms_otp"));
  assert.equal(layer.length, 2);
  assert.equal(layer[0].event, "signup");
  assert.deepEqual(Object.keys(layer[0]), ["event", "user"]);
  assert.equal(layer[0].user.cuid, "+919800000000");
  assert.deepEqual(layer[1], { event: "sign_up", method: "sms_otp", user_id: "gid://shopify/Customer/55" });
});

test("logout is Lucira's exact shape", () => {
  const layer = withDataLayer(() => pushLogout(asha));
  assert.deepEqual(layer, [
    {
      event: "logout",
      user: {
        id: "gid://shopify/Customer/55",
        mobile: "+919800000000",
        first_name: "Asha",
        last_name: "Rao",
        email: "a@x.in",
        phone: "+919800000000",
        cuid: "+919800000000",
      },
    },
  ]);
});

test("every event formats the customer the same way: gid id, +91 mobile", () => {
  for (const raw of [asha, { ...asha, id: "55", mobile: "9800000000" }, { ...asha, mobile: "+91 98000 00000" }]) {
    const c = gtmCustomer(raw);
    const [login] = withDataLayer(() => pushLogin(raw));
    const [logout] = withDataLayer(() => pushLogout(raw));
    const [signup, signUp] = withDataLayer(() => pushSignup(raw));
    for (const u of [c, login.user, logout.user, signup.user]) {
      assert.equal(u.id, "gid://shopify/Customer/55");
      assert.equal(u.mobile, "+919800000000");
      assert.equal(u.phone, "+919800000000");
    }
    assert.equal(signUp.user_id, "gid://shopify/Customer/55");
  }
});
