// src/lib/gtm.js

/**
 * Every dataLayer push this store makes, in one file.
 *
 * TWO KINDS OF EVENT, ON PURPOSE.
 *
 * 1. Site events -- Lucira's names, read by the "GA4 bridge" Custom HTML tag in GTM.
 *
 *      event              data key (GTM variable)   GA4 event the tag sends
 *      productImpression  products   (D - products)  view_item_list
 *      productClick       products   (D - products)  select_item
 *      productView        products   (D - products)  view_item
 *      addToCart          products   (D - products)  add_to_cart
 *      removeFromCart     products   (D - products)  remove_from_cart
 *      addToWishlist      products   (D - products)  add_to_wishlist
 *      viewCart           cart       (D - cart)      view_cart
 *      promoView          promoView  (D - promoView) view_promotion
 *      promoClick         promoClick (D - promoClick) select_promotion
 *
 *    The data is NEVER under `ecommerce` on these. The bridge tag clears `ecommerce` and writes
 *    its own; a site event that also wrote there would be read by whichever GA4 tag fired next.
 *
 * 2. The checkout funnel -- begin_checkout, add_shipping_info, add_payment_info, purchase --
 *    pushed in GA4's own recommended format, `{ event, ecommerce }`, with `ecommerce: null`
 *    first. No bridge: the event name already IS the GA4 name, and a bridge translating
 *    `purchase` into `purchase` would fire the GA4 tag twice, once on stale data.
 *
 * ONE ITEM SHAPE, ALREADY IN GA4's FORMAT. Every product-bearing event -- both kinds -- carries
 * items built by `gtmItem` below, so the bridge passes them through rather than renaming fields
 * per event. Lucira's tag reads `sku` in one event, `item_sku` in another and `product_name` in a
 * third; here a container variable written once reads every event.
 *
 * PRICE IS THE PACK PRICE, EVERYWHERE. Tiles are sold by the box and `quantity` counts boxes, so
 * `price` is the box price -- the number that is charged -- on a card, the PDP, a cart line and
 * the order alike. GA4 computes item revenue as price x quantity; a per-sq-ft price on the card and
 * a box price in the cart made the same product look like two different prices in every report.
 * The per-sq-ft rate rides along as `price_per_sqft` for anyone who wants it.
 *
 * THE CONTAINER SNIPPET IS NOT HERE -- it is in app/layout.js. `window.dataLayer` is created on
 * first push, so events fired before the container loads queue up and are read when it does.
 */

export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || "GTM-P2KTHV86";

const BRAND = "Texture House";
const CURRENCY = "INR";

/**
 * Identical events fired inside a second of each other are almost always a component remounting,
 * not a customer doing something twice. Dropped for pageView, warned about in dev for the rest --
 * an addToCart repeated with DIFFERENT data is a real second add and must still get through.
 */
const lastPushedEvents = new Map();
const MIN_EVENT_INTERVAL_MS = 1000;

export const pushToDataLayer = (data) => {
  if (typeof window === "undefined") return;

  if (data.event) {
    const now = Date.now();
    // pageView dedups on event+path, not event alone: a fast redirect (guarded checkout page ->
    // cart) is two REAL page views inside a second, and keying on the event name swallowed the
    // second one.
    const key = data.event === "pageView" ? `pageView:${data.pageData?.page_path || ""}` : data.event;
    const lastPush = lastPushedEvents.get(key);
    if (lastPush && now - lastPush < MIN_EVENT_INTERVAL_MS) {
      if (process.env.NODE_ENV === "development") {
        console.warn(`[GTM] rapid repeat of "${data.event}"`);
      }
      if (data.event === "pageView") return;
    }
    lastPushedEvents.set(key, now);
  }

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(data);
};

/* ------------------------------------------------------------------ value helpers */

/**
 * "gid://shopify/ProductVariant/45678" -> 45678. GTM, GA4 and every ad platform want the bare
 * number; the gid is a Shopify transport detail.
 */
export const getNumericId = (gid) => {
  if (!gid) return 0;
  if (typeof gid === "number") return gid;
  const match = String(gid).match(/\d+$/);
  return match ? Number(match[0]) : 0;
};

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Paise, not floating-point noise. 1844.4999999999998 in a revenue report is a support ticket. */
const money = (value) => Math.round(num(value) * 100) / 100;

const origin = () => (typeof window !== "undefined" ? window.location.origin : "");

/** Sum of price x quantity -- what GA4 expects `value` to be on an item-level event. */
export const itemsValue = (items) =>
  money((items ?? []).reduce((sum, i) => sum + num(i.price) * num(i.quantity ?? 1), 0));

/* -------------------------------------------------------------------- the item shape */

/**
 * ONE product, as every event spells it -- GA4's item parameters plus a few custom ones.
 *
 * Reads whatever this app already holds: a card product from `mapProducts`, a cart line from
 * /api/cart, a saved wishlist row, or a PDP product+variant flattened by `gtmProductItem`.
 *
 *   item_id   the SKU, as Lucira's container uses it. Falls back to the variant id, then the
 *             product id, then the handle -- never "0", because a report joined on "0" joins
 *             everything to everything.
 *   price     the PACK price (see the header). A card that displays per sq ft carries its box
 *             figure in `packPrice`; everything else already holds the pack price in `price`.
 *   discount  GA4's own item field: the per-unit amount off the compare-at. 0 when there is none.
 *
 * `index` is 1-based: it is a position in a list a human is looking at.
 */
export const gtmItem = (source, index = 0) => {
  const perSqFtCard = num(source?.packPrice) > 0;
  const price = money(perSqFtCard ? source.packPrice : source?.price);
  const compareAt = money(perSqFtCard ? source.packCompare : source?.comparePrice);
  const productId = getNumericId(source?.productId ?? source?.id);
  const variantId = getNumericId(source?.variantId);
  const handle = source?.handle || source?.productHandle || "";

  const item = {
    item_id: String(source?.sku || variantId || productId || handle || ""),
    item_name: source?.title || "",
    item_brand: source?.vendor || BRAND,
    item_category: source?.category || "",
    item_category2: source?.collection?.title || source?.collectionTitle || "",
    item_variant: source?.variantTitle || "",
    price,
    discount: compareAt > price ? money(compareAt - price) : 0,
    quantity: Math.max(1, Math.round(num(source?.quantity ?? 1))),
    index: index + 1,
    // Custom item parameters -- register them in GA4 (Admin -> Custom definitions, item scope)
    // to report on them.
    shopify_product_id: productId ? String(productId) : "",
    shopify_variant_id: variantId ? String(variantId) : "",
    item_handle: handle,
    item_url: handle ? `${origin()}/products/${handle}` : "",
    item_image: source?.image || source?.images?.[0] || "",
    compare_at_price: Math.max(compareAt, price),
  };

  // Only where the product actually has a per-sq-ft rate -- a 0 here would read as "free".
  const perSqFt = perSqFtCard ? num(source.price) : num(source?.perSqFt);
  if (perSqFt > 0) item.price_per_sqft = money(perSqFt);

  // Set by list-bearing events only; absent rather than "" everywhere else.
  if (source?.listName) {
    item.item_list_name = source.listName;
    item.item_list_id = source.listName.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  }
  return item;
};

/**
 * A PDP's product + the variant actually selected, flattened into what `gtmItem` reads. The PDP is
 * the one place holding two objects instead of one.
 */
export const gtmProductItem = (product, variant, quantity = 1) =>
  gtmItem({
    id: product?.id,
    handle: product?.handle,
    title: product?.title,
    category: product?.category,
    vendor: product?.vendor,
    collection: product?.collection,
    variantId: variant?.id,
    variantTitle: variant?.title,
    sku: variant?.sku,
    price: variant?.price,
    comparePrice: variant?.comparePrice,
    perSqFt: variant?.perSqFt,
    image: variant?.image || product?.media?.[0]?.url,
    quantity,
  });

/** A list of cart lines or card products, in order. */
export const gtmItems = (list) => (list ?? []).map((item, i) => gtmItem(item, i));

/* ------------------------------------------------------------------ shared payloads */

/**
 * The customer, spelled one way. Used by customerData, login, signup and logout alike.
 */
export const gtmCustomer = (user) => ({
  customer_id: String(getNumericId(user?.id) || user?.id || ""),
  customer_name:
    user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "",
  customer_email: user?.email || "",
  customer_mobile: String(user?.mobile || user?.phone || ""),
});

/** Campaign fields, spelled one way, from wherever the caller read them. */
export const gtmMarketing = (source) => ({
  utm_source: source?.utm_source || "",
  utm_medium: source?.utm_medium || "",
  utm_campaign: source?.utm_campaign || "",
  utm_term: source?.utm_term || "",
  utm_content: source?.utm_content || "",
  gclid: source?.gclid || "",
  fbclid: source?.fbclid || "",
});

/**
 * The GA4 `ecommerce` object every checkout step shares.
 *
 * `coupon` is LEFT OUT when there is none. GA4 reports whatever string it is given, so the old
 * "NA" placeholder showed up as the store's most-used coupon.
 *
 * `value` defaults to the items' own total. A step that charges something else (shipping on top,
 * an advance on part-COD) passes it explicitly.
 */
export const gtmCheckout = ({ items, value, coupon, ...rest }) => {
  const mapped = gtmItems(items);
  const payload = {
    currency: CURRENCY,
    value: value === undefined ? itemsValue(mapped) : money(value),
    ...(coupon ? { coupon } : {}),
    items: mapped,
  };
  for (const [key, val] of Object.entries(rest)) {
    if (val !== undefined && val !== null && val !== "") payload[key] = val;
  }
  return payload;
};

/* --------------------------------------------------------------------- page + user */

export const pushPageView = (pageData) => pushToDataLayer({ event: "pageView", pageData });

export const pushCustomerData = (customer) =>
  pushToDataLayer({ event: "customerData", customer });

export const pushMarketingData = (marketing) =>
  pushToDataLayer({ event: "marketingData", marketing });

export const pushLogin = (user) => pushToDataLayer({ event: "login", user: gtmCustomer(user) });

export const pushSignup = (user) => pushToDataLayer({ event: "signup", user: gtmCustomer(user) });

export const pushLogout = (user) => pushToDataLayer({ event: "logout", user: gtmCustomer(user) });

export const pushNewsletterSubscription = (email) =>
  pushToDataLayer({ event: "newsletterSubscription", newsletter: { email: email || "" } });

/* ------------------------------------------------------- site events (bridged in GTM) */

/**
 * view_item_list. `products` is an ARRAY of items, each carrying its own item_list_name, so the
 * home page's several rails land in GA4 as several lists.
 */
export const pushProductImpression = (products) =>
  pushToDataLayer({ event: "productImpression", products });

/** select_item. One item, with the list it was clicked in. */
export const pushProductClick = (product) =>
  pushToDataLayer({ event: "productClick", products: product });

/** view_item. One item -- the variant the page opened on. */
export const pushProductView = (product) =>
  pushToDataLayer({ event: "productView", products: product });

/** add_to_cart. One item; `quantity` is what was ADDED, not the line's new total. */
export const pushAddToCart = (product) =>
  pushToDataLayer({ event: "addToCart", products: product });

/** remove_from_cart. One item; `quantity` is what was REMOVED. */
export const pushRemoveFromCart = (product) =>
  pushToDataLayer({ event: "removeFromCart", products: product });

/** view_cart. `{ currency, value, coupon?, items }` -- the same shape as a checkout step. */
export const pushViewCart = (cart) => pushToDataLayer({ event: "viewCart", cart });

/** add_to_wishlist. One item. */
export const pushAddToWishlist = (product) =>
  pushToDataLayer({ event: "addToWishlist", products: product });

/** No GA4 equivalent; kept for the container's own use. Not bridged. */
export const pushRemoveFromWishlist = (product) =>
  pushToDataLayer({ event: "removeFromWishlist", products: product });

/**
 * A banner, as GA4's promotion fields name it.
 *   promotion_id    stable id of the campaign
 *   promotion_name  what the marketing team calls it
 *   creative_name   which asset (desktop / mobile)
 *   creative_slot   where on the page: "home_hero_1"
 *   location_id     the page it sat on
 */
export const gtmPromotion = (slide, index = 0, location = "home") => ({
  promotion_id: slide?.id || "",
  promotion_name: slide?.name || slide?.title || "",
  creative_name: slide?.creative || "",
  creative_slot: `${location}_hero_${index + 1}`,
  location_id: location,
});

/** view_promotion. An ARRAY of promotions shown together. */
export const pushPromoView = (promotions) =>
  pushToDataLayer({ event: "promoView", promoView: promotions });

/** select_promotion. One promotion. */
export const pushPromoClick = (promotion) =>
  pushToDataLayer({ event: "promoClick", promoClick: promotion });

/* ------------------------------------------------- checkout funnel (native GA4 format) */

/**
 * GA4's own recommended push: clear `ecommerce`, then the event with a fresh one. Without the
 * clear, GTM's data model MERGES this object into the previous one, and a purchase inherits the
 * coupon from an earlier step that had one.
 */
const pushEcommerce = (event, ecommerce) => {
  pushToDataLayer({ ecommerce: null });
  pushToDataLayer({ event, ecommerce });
};

export const pushBeginCheckout = (data) => pushEcommerce("begin_checkout", data);
export const pushAddShippingInfo = (data) => pushEcommerce("add_shipping_info", data);
export const pushAddPaymentInfo = (data) => pushEcommerce("add_payment_info", data);
export const pushPurchase = (data) => pushEcommerce("purchase", data);

/**
 * Where the purchase payload waits out the redirect.
 *
 * The payment page holds the line items; the success page holds the confirmation. Between them the
 * cart is emptied, so the event is written down on one side and fired on the other. Removed the
 * instant it is read, which is also what stops a refresh of the receipt reporting a second order.
 */
export const GTM_PURCHASE_KEY = "gtm_purchase_data";

/**
 * Not a GA4 recommended event, so not under `ecommerce` -- a key GA4 tags read would carry this
 * failure's items into whatever fired next. The container reads `payment` for it.
 */
export const pushPaymentFailure = (data) =>
  pushToDataLayer({ event: "paymentFailed", payment: data });
