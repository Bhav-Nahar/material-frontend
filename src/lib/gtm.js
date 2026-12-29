// src/lib/gtm.js

/**
 * Every dataLayer push this store makes, in one file.
 *
 * SAME KEYS AND FIELDS AS LUCIRA'S. The GTM container is a copy of Lucira's (GTM-MKZBJB8M), so
 * every push here carries the data under the key its variables read, in the field names its tags
 * read:
 *
 *      event                    key           GTM variable     shape
 *      productView              products      D - products     one product, camelCase
 *      productClick             products      D - products     (luciraProduct below)
 *      addToCart                products      D - products
 *      removeFromCart           products+cart D - products / D-removeCart
 *      addToWishlist            products      D - products
 *      productImpression        products      D - products     array, snake_case (luciraImpression)
 *      viewCart                 cart          D - cart         { currency, totalValue, items }
 *      promoClick               promoClick    D - promoClick   promo_id, promo_name, ...
 *      begin_checkout,          eventModel    D - eventModel   { event, eventModel }, as Lucira does;
 *      add_shipping_info,                     + Ecom - GA4     GA4's own parameters and items
 *      add_payment_info,                                       (see ga4Item / GA4_PARAMS)
 *      purchase
 *      login / signup / logout  user          D - user         Lucira's exact shape (gid, +91…, cuid)
 *      customerData             customer      D - customer…
 *      pageView                 pageData + pageType            D - pageData, D - pagetype
 *      marketingData            marketing + utm_*              D - marketing, utm_source…
 *      photoSearch              photoSearch                    our own: no Lucira equivalent
 *
 * Search by photo is measured by three pushes: photoSearch (each search, matched or failed),
 * productClick from cards whose listName is "search:photo" (index = rank of the match clicked),
 * and searchHelpClick with query "photo" (no good match, asked on WhatsApp).
 *
 * The Custom HTML tag "GA4 - ecomm - event" turns the first seven into GA4 events.
 *
 * ONE ITEM, MANY SPELLINGS. Every product is built once by `gtmItem` (GA4's own item format) and
 * only reshaped into Lucira's spelling at the moment it is pushed -- so a card, a cart line and an
 * order line cannot disagree on the SKU or the price, whatever each key calls them.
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

/* ------------------------------------------------- Lucira's dataLayer shapes */

/**
 * The container is Lucira's (variables `D - products`, `D - cart`, `D - eventModel`, …), and its
 * tags read Lucira's field names. Everything above builds ONE GA4-format item (`gtmItem`); the
 * functions below turn it into the shape each Lucira key carries. Page code never sees these.
 */

/** `products` on productView / productClick / addToCart / removeFromCart / addToWishlist. */
export const luciraProduct = (item) => ({
  productId: item.shopify_product_id,
  variantId: item.shopify_variant_id,
  sku: item.item_id,
  productName: item.item_name,
  productType: item.item_category,
  productCategory: item.item_category,
  // The container's view_item maps collection -> item_brand and material -> item_category.
  collection: item.item_category2 || item.item_category,
  material: item.item_category,
  variantTitle: item.item_variant,
  // Selling price in both: the GA4 tag reads `offerPrice || price` in some events, `price` in
  // others, and both must land on what is charged. The struck-out MRP is compareAtPrice.
  price: item.price,
  offerPrice: item.price,
  compareAtPrice: item.compare_at_price,
  discount: item.discount,
  currency: CURRENCY,
  quantity: item.quantity,
  index: item.index,
  listName: item.item_list_name || "",
  listId: item.item_list_id || "",
  handle: item.item_handle,
  productUrl: item.item_url,
  imageUrl: item.item_image,
  ...(item.price_per_sqft ? { pricePerSqft: item.price_per_sqft } : {}),
});

/** Each entry of `products` on productImpression -- Lucira spells this one in snake_case. */
export const luciraImpression = (item) => ({
  item_sku: item.item_id,
  item_id: item.shopify_product_id,
  variant_id: item.shopify_variant_id,
  item_name: item.item_name,
  productName: item.item_name,
  category: item.item_category,
  item_variant: item.item_variant,
  price: item.price,
  offer_price: item.price,
  compare_at_price: item.compare_at_price,
  index: item.index,
  item_list_name: item.item_list_name || "",
  item_list_id: item.item_list_id || "",
  item_url: item.item_url,
  image_url: item.item_image,
});

/** Each entry of `cart.items` on viewCart. */
const luciraCartItem = (item) => ({
  sku: item.item_id,
  id: item.shopify_product_id,
  variant_id: item.shopify_variant_id,
  product_name: item.item_name,
  productType: item.item_category,
  item_variant: item.item_variant,
  price: item.price,
  compare_at_price: item.compare_at_price,
  quantity: item.quantity,
  item_url: item.item_url,
  image_url: item.item_image,
});

/**
 * One item as GA4 defines it for ecommerce events -- its documented item parameters and nothing
 * else. Empty strings are left out rather than sent (GA4 would report "" as a real category), and
 * `index` is 0-based, as in GA4's own examples.
 */
const ga4Item = (item) => {
  const out = {
    item_id: item.item_id,
    item_name: item.item_name,
    affiliation: BRAND,
    item_brand: item.item_brand,
    item_category: item.item_category,
    item_category2: item.item_category2,
    item_list_id: item.item_list_id,
    item_list_name: item.item_list_name,
    item_variant: item.item_variant,
    price: item.price,
    discount: item.discount > 0 ? item.discount : undefined,
    quantity: item.quantity,
    index: Math.max(0, (item.index || 1) - 1),
    // Not GA4 parameters (GA4 ignores them unless registered as item-scoped custom dimensions):
    // Lucira's Facebook, Nitro and ChatGPT tags read these two off eventModel.items.
    productId: item.shopify_product_id,
    variant_id: item.shopify_variant_id,
  };
  for (const key of Object.keys(out)) if (out[key] === undefined || out[key] === "") delete out[key];
  return out;
};

/* ------------------------------------------------------------------ shared payloads */

/**
 * ONE format for the customer, in every event that carries one (customerData, login, signup,
 * logout, sign_up), as Lucira's site sends it:
 *   id     the full Shopify gid -- "gid://shopify/Customer/8007960363226"
 *   mobile "+917021052482" -- +91 and the 10 digits, the same value in `phone` and `cuid`
 */
const luciraMobile = (raw) => {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
};

const customerGid = (rawId) => {
  const id = String(rawId || "");
  return !id || id.startsWith("gid://") ? id : `gid://shopify/Customer/${id}`;
};

/** customerData's `customer` -- D - customerName / customerEmail / customerMobile. */
export const gtmCustomer = (user) => {
  const name = user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`.trim();
  const [first = "", ...rest] = name.split(" ");
  const mobile = luciraMobile(user?.mobile || user?.phone);
  return {
    id: customerGid(user?.id),
    name,
    firstName: user?.firstName || first,
    lastName: user?.lastName || rest.join(" "),
    email: user?.email || "",
    mobile,
    phone: mobile,
  };
};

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
 * One checkout step's data. It may carry more than GA4 takes (the purchase stash keeps
 * payment_id / amount_paid for the order record); pushCheckoutEvent sends GA4 only its own.
 *
 * `coupon` is LEFT OUT when there is none -- GA4 reports whatever string it is given, so a
 * placeholder like "NA" shows up as the store's most-used coupon. `value` defaults to the items'
 * own total; a step that charges something else passes it explicitly.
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

/** `D - pageData` reads pageData; `D - pagetype` reads pageType at the top. */
export const pushPageView = (pageData) =>
  pushToDataLayer({ event: "pageView", pageType: pageData?.page_type || "", pageData });

export const pushCustomerData = (customer) =>
  pushToDataLayer({ event: "customerData", customer });

/** `D - marketing` reads marketing; the utm_* variables read the top level. */
export const pushMarketingData = (marketing) =>
  pushToDataLayer({
    event: "marketingData",
    marketing,
    utm_source: marketing?.utm_source || "",
    utm_medium: marketing?.utm_medium || "",
    utm_campaign: marketing?.utm_campaign || "",
  });

const luciraUserBase = (user) => {
  const mobile = luciraMobile(user?.mobile || user?.phone);
  return {
    id: customerGid(user?.id),
    mobile,
    phone: mobile,
    email: user?.email || "",
    cuid: mobile,
  };
};

const fullName = (user) =>
  user?.name || `${user?.firstName || ""} ${user?.lastName || ""}`.trim();

/** login, as Lucira: `user: { id, mobile, phone, email, name, cuid }`. */
export const pushLogin = (user) => {
  const { id, mobile, phone, email, cuid } = luciraUserBase(user);
  pushToDataLayer({ event: "login", user: { id, mobile, phone, email, name: fullName(user), cuid } });
};

/**
 * signup: Lucira's `signup` in the login shape (WebEngage, Facebook CompleteRegistration and CAPI
 * fire on it), then GA4's recommended `sign_up` with `method`. No Lucira trigger matches
 * `sign_up`, so nothing fires twice.
 */
export const pushSignup = (user, method = "email_otp") => {
  const { id, mobile, phone, email, cuid } = luciraUserBase(user);
  pushToDataLayer({ event: "signup", user: { id, mobile, phone, email, name: fullName(user), cuid } });
  pushToDataLayer({ event: "sign_up", method, user_id: customerGid(user?.id) });
};

/** logout, as Lucira: `user: { id, mobile, first_name, last_name, email, phone, cuid }`. */
export const pushLogout = (user) => {
  const { id, mobile, phone, email, cuid } = luciraUserBase(user);
  const [first = "", ...rest] = fullName(user).split(" ");
  pushToDataLayer({
    event: "logout",
    user: {
      id,
      mobile,
      first_name: user?.firstName || first,
      last_name: user?.lastName || rest.join(" "),
      email,
      phone,
      cuid,
    },
  });
};

export const pushNewsletterSubscription = (email) =>
  pushToDataLayer({ event: "newsletterSubscription", newsletterSubscription: { email: email || "" } });

/* ----------------------------------------------------------------------- site events */

/**
 * A one-product event. `products` is Lucira's product object; `value` beside it is the event's
 * total (price x quantity) -- 3 sheets at 7,630 reads value 22,890, while `products.price` stays
 * the price of ONE.
 */
const pushProductEvent = (event, item, extra = {}) =>
  pushToDataLayer({
    event,
    currency: CURRENCY,
    value: itemsValue([item]),
    products: luciraProduct(item),
    ...extra,
  });

/** view_item_list. `products` is an ARRAY, in Lucira's snake_case impression shape. */
/**
 * A search by photo. Nothing about the photo itself -- it never leaves the device -- only how the
 * search went:
 *   status       "matched" | "failed"
 *   frameSize    the framed square, % of the photo's short side (are people framing tightly?)
 *   firstRun     true when the model downloaded first (the slow, once-per-device search)
 *   durationMs   tap of Find to matches ready
 *   topMatch     best match's product code, e.g. "ll0016"
 *   error        why it failed, when it did
 */
export const pushPhotoSearch = (photoSearch) => pushToDataLayer({ event: "photoSearch", photoSearch });

export const pushProductImpression = (items) =>
  pushToDataLayer({ event: "productImpression", products: items.map(luciraImpression) });

/** select_item. */
export const pushProductClick = (item) => pushProductEvent("productClick", item);

/** view_item. */
export const pushProductView = (item) => pushProductEvent("productView", item);

/** add_to_cart. `quantity` is what was ADDED, not the line's new total. */
export const pushAddToCart = (item) => pushProductEvent("addToCart", item);

/**
 * remove_from_cart. `quantity` is what was REMOVED. Under `products` for the GA4 tag and under
 * `cart` too, because WebEngage reads this event through `D-removeCart`.
 */
export const pushRemoveFromCart = (item) =>
  pushProductEvent("removeFromCart", item, { cart: luciraProduct(item) });

/**
 * viewCart fires ONLY when the customer opened the cart from the header's cart icon -- not after
 * the add-to-cart redirect, a typed URL, a refresh, or the checkout stepper. The icon's onClick
 * leaves a one-time marker; the cart page consumes it on load and fires viewCart if it was there.
 * (A marker rather than pushing on click: the cart page has the fresh lines and totals.)
 */
const VIEW_CART_KEY = "gtm_view_cart_from_header";

/** Header cart icon onClick. Pass the current pathname: re-clicking on the cart page does nothing. */
export const markCartOpenedFromHeader = (pathname) => {
  if (typeof window === "undefined" || pathname === "/checkout/cart") return;
  try {
    sessionStorage.setItem(VIEW_CART_KEY, "1");
  } catch {}
};

/** Cart page: true once, if the customer arrived from the header icon. Clears the marker. */
export const takeCartOpenedFromHeader = () => {
  if (typeof window === "undefined") return false;
  try {
    const marked = sessionStorage.getItem(VIEW_CART_KEY) === "1";
    sessionStorage.removeItem(VIEW_CART_KEY);
    return marked;
  } catch {
    return false;
  }
};

/** view_cart. Takes a `gtmCheckout(...)` payload; sends Lucira's `cart`. */
export const pushViewCart = (checkout) =>
  pushToDataLayer({
    event: "viewCart",
    cart: {
      currency: checkout.currency,
      totalValue: checkout.value,
      value: checkout.value,
      ...(checkout.coupon ? { coupon: checkout.coupon } : {}),
      total_quantity: checkout.items.reduce((sum, i) => sum + i.quantity, 0),
      items: checkout.items.map(luciraCartItem),
    },
  });

/** add_to_wishlist. */
export const pushAddToWishlist = (item) => pushProductEvent("addToWishlist", item);

/** No GA4 equivalent; the container has no tag for it yet. */
export const pushRemoveFromWishlist = (item) => pushProductEvent("removeFromWishlist", item);

/** A banner as promoView reports it: which campaign was on screen, and in which slot. */
export const gtmPromotion = (slide, index = 0, location = "home") => ({
  promo_id: slide?.id || "",
  promo_name: slide?.name || slide?.title || "",
  creative_name: slide?.creative || slide?.name || "",
  promo_position: `${location}_hero_${index + 1}`,
  location_id: location,
});

/** Banner shown. The container has no tag for it yet; promoClick (below) is the one Lucira tracks. */
export const pushPromoView = (promotions) =>
  pushToDataLayer({ event: "promoView", promoView: promotions });

/**
 * ("shopByType", "Digital Print") -> "shopByTypeDigitalPrint". The section AND the card are in the
 * creative_name, so a report says which one was chosen.
 */
export const promoClickName = (section, label) =>
  section +
  label
    .split(/[^a-z0-9]+/i)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");

/**
 * An important click, anywhere on the site, as Lucira's site reports it (user, 2026-12-29):
 *
 *   promo_id       the product's id where the click is about one, else "N/A"
 *   promo_name     the page it happened on: the tab title without its "| Texture House" (or "— …") suffix.
 *                  `promoName` replaces it where the click carries an answer: the pincode given
 *   creative_name  WHAT was clicked, in camelCase: "homepageBanner", "chatWithExperts"
 *   location_id    the page's path, "/" for home
 *
 * The page fields are read at the click, so a caller only names the click. Call it from onClick,
 * which runs before the navigation; any later and it would report the page being opened.
 */
export const pushPromoClick = (creativeName, { productId, promoName } = {}) => {
  if (typeof window === "undefined") return;
  pushToDataLayer({
    event: "promoClick",
    promoClick: {
      promo_id: productId ? String(getNumericId(productId)) : "N/A",
      promo_name: promoName || document.title.replace(/\s*[|—]\s*Texture House\s*$/, ""),
      creative_name: creativeName,
      location_id: window.location.pathname,
    },
  });
};

/**
 * Any WhatsApp click. ONE creative_name for all of them, so an ads conversion needs a single GTM
 * trigger, and promo_name says where the button was (user, 2026-12-29). The page is location_id.
 */
export const pushWhatsappClick = (place, { productId } = {}) =>
  pushPromoClick("whatsappClick", { productId, promoName: place });

/** Any phone number click, the same way. */
export const pushCallClick = (place, { productId } = {}) =>
  pushPromoClick("callClick", { productId, promoName: place });

/* ------------------------------------------------------------------- checkout funnel */

/**
 * begin_checkout, add_shipping_info, add_payment_info, purchase -- pushed exactly as Lucira's site
 * pushes them: `{ event, eventModel }`. That is also how GTM stores a gtag("event", ...) command
 * internally, which is why the GA4 Event tag with "Send Ecommerce data -> Data Layer" (Ecom - GA4)
 * reads it, and `D - eventModel` / `D - grandtotal` / Criteo_Product_Id read it as well.
 *
 * `eventModel` holds exactly the parameters GA4 documents for that event (GA4_PARAMS) plus `items`.
 * It is cleared first: GTM MERGES a pushed object into the previous one, arrays included, so
 * without the clear a 2-line add_payment_info would keep the 3rd line of begin_checkout, and
 * shipping_tier would leak from one step into the next.
 */
const GA4_PARAMS = {
  begin_checkout: ["currency", "value", "coupon"],
  add_shipping_info: ["currency", "value", "coupon", "shipping_tier"],
  add_payment_info: ["currency", "value", "coupon", "payment_type"],
  purchase: ["currency", "value", "transaction_id", "coupon", "shipping", "tax"],
};

export const ga4Ecommerce = (event, checkout) => {
  const ecommerce = {};
  for (const key of GA4_PARAMS[event]) {
    const val = checkout[key];
    if (val !== undefined && val !== null && val !== "") ecommerce[key] = val;
  }
  ecommerce.items = checkout.items.map(ga4Item);
  return ecommerce;
};

const pushCheckoutEvent = (event, checkout) => {
  pushToDataLayer({ eventModel: null });
  pushToDataLayer({ event, eventModel: ga4Ecommerce(event, checkout) });
};

export const pushBeginCheckout = (data) => pushCheckoutEvent("begin_checkout", data);
export const pushAddShippingInfo = (data) => pushCheckoutEvent("add_shipping_info", data);
export const pushAddPaymentInfo = (data) => pushCheckoutEvent("add_payment_info", data);
export const pushPurchase = (data) => pushCheckoutEvent("purchase", data);

/**
 * Where the purchase payload waits out the redirect.
 *
 * The payment page holds the line items; the success page holds the confirmation. Between them the
 * cart is emptied, so the event is written down on one side and fired on the other. Removed the
 * instant it is read, which is also what stops a refresh of the receipt reporting a second order.
 */
export const GTM_PURCHASE_KEY = "gtm_purchase_data";

/** Lucira's event name and key, kept as-is. Not a GA4 event, so nothing in GA4 reads it. */
export const pushPaymentFailure = (data) =>
  pushToDataLayer({ event: "Payment failure", eventModel: data });
