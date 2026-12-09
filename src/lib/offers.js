import { formatPrice } from "../utils/formatPrice.js";
import { FREE_DOORSTEP_CODES } from "./delivery-charges.js";

/**
 * Offers on the product page, read from Shopify's own discount codes.
 *
 * OPT-IN, NOT "EVERY PUBLIC CODE". A code is shown only when its TITLE in Shopify admin contains
 * the marker below. Every scratch-card code (MATERIAL250 ... MATERIAL750) is open to ALL buyers in
 * Shopify -- the scratch card is what keeps them private -- so "show every code anyone can use"
 * would print MATERIAL750 on every product page and end the scratch card. Opt-in also means a
 * staff or influencer code made next month does not appear by itself.
 *
 *   To show a code:  add [PDP] anywhere in its title, e.g. "Diwali flat ₹500 [PDP]".
 *   To hide it:      take [PDP] out, or end/deactivate the discount.
 *
 * The title itself is never shown -- the card is built from the discount's own value, minimum and
 * end date, so the copy cannot promise terms the checkout refuses.
 *
 * Also never shown, even when marked: codes limited to a customer segment or named customers
 * (a stranger cannot use them), and buy-X-get-Y (no honest one-line form; add when one exists).
 */
export const PDP_MARKER = "[pdp]";

export const OFFERS_QUERY = `
  query PdpOffers {
    codeDiscountNodes(first: 50, query: "status:active") {
      nodes {
        codeDiscount {
          __typename
          ... on DiscountCodeBasic {
            title endsAt appliesOncePerCustomer
            codes(first: 1) { nodes { code } }
            context { __typename }
            minimumRequirement { ...Min }
            customerGets {
              value { __typename ... on DiscountAmount { amount { amount } } ... on DiscountPercentage { percentage } }
              items { ...Items }
            }
          }
          ... on DiscountCodeFreeShipping {
            title endsAt appliesOncePerCustomer
            codes(first: 1) { nodes { code } }
            context { __typename }
            minimumRequirement { ...Min }
            maximumShippingPrice { amount }
          }
        }
      }
    }
  }
  fragment Min on DiscountMinimumRequirement {
    __typename
    ... on DiscountMinimumSubtotal { greaterThanOrEqualToSubtotal { amount } }
    ... on DiscountMinimumQuantity { greaterThanOrEqualToQuantity }
  }
  fragment Items on DiscountItems {
    __typename
    ... on AllDiscountItems { allItems }
    ... on DiscountProducts { products(first: 100) { nodes { id } } }
    ... on DiscountCollections { collections(first: 50) { nodes { id } } }
  }
`;

const rupees = (n) => `₹${formatPrice(n)}`;

/** "₹50,000", but "₹1 lakh" / "₹25 lakh" from a lakh up -- how the trade says big order values. */
const orderValue = (n) =>
  n >= 100000 ? `₹${Number((n / 100000).toFixed(2))} lakh` : rupees(n);

/** "On orders over ₹5,000" / "On 3 or more items" / null. */
function conditionText(min) {
  if (min?.__typename === "DiscountMinimumSubtotal") {
    const amount = Number(min.greaterThanOrEqualToSubtotal?.amount);
    return amount > 0 ? `On orders over ${orderValue(amount)}` : null;
  }
  if (min?.__typename === "DiscountMinimumQuantity") {
    const qty = Number(min.greaterThanOrEqualToQuantity);
    return qty > 1 ? `On ${qty} or more items` : null;
  }
  return null;
}

/** The minimum as a number, or null when the discount has none of that kind. */
function minOf(min, kind) {
  if (kind === "subtotal" && min?.__typename === "DiscountMinimumSubtotal") {
    return Number(min.greaterThanOrEqualToSubtotal?.amount) || null;
  }
  if (kind === "quantity" && min?.__typename === "DiscountMinimumQuantity") {
    return Number(min.greaterThanOrEqualToQuantity) || null;
  }
  return null;
}

/** How many packs of this variant reach an offer's minimum: "3 sheets", or null. Pure, tested. */
export function unlockText(offer, variant) {
  const price = Number(variant?.price);
  let n = null;
  if (offer?.minSubtotal && price > 0) n = Math.ceil(offer.minSubtotal / price);
  if (offer?.minQuantity) n = Math.max(n ?? 0, offer.minQuantity);
  // Past ~50 packs "1,251 sheets unlock this" is not a number anyone acts on; the order value says it.
  if (!n || n > 50) return null;
  const unit = variant?.packUnit || "box";
  const plural = n === 1 ? unit : unit === "box" ? "boxes" : `${unit}s`;
  return `${n} ${plural} ${n === 1 ? "unlocks" : "unlock"} this`;
}

/** "Ends 31 Dec", in IST, because that is the day the customer reads it in. */
function endsText(endsAt) {
  if (!endsAt) return null;
  const date = new Date(endsAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
  return `Ends ${date}`;
}

/** Which products a discount reaches: everything, or named products / collections. */
function scopeOf(items) {
  if (items?.__typename === "DiscountProducts") {
    return { productIds: (items.products?.nodes ?? []).map((n) => n.id) };
  }
  if (items?.__typename === "DiscountCollections") {
    return { collectionIds: (items.collections?.nodes ?? []).map((n) => n.id) };
  }
  return {}; // AllDiscountItems, or free shipping (which is on the order, not an item)
}

/**
 * Shopify's discount nodes → the plain offers the page renders. Pure, so it is tested without a
 * network (offers.test.mjs).
 *
 * @returns {{code: string, headline: string, condition: string|null, ends: string|null,
 *            oncePerCustomer: boolean, productIds?: string[], collectionIds?: string[]}[]}
 */
export function mapOffers(nodes, now = Date.now()) {
  const offers = [];

  for (const node of nodes ?? []) {
    const d = node?.codeDiscount;
    if (!d) continue;
    if (!String(d.title ?? "").toLowerCase().includes(PDP_MARKER)) continue;
    if (d.context?.__typename !== "DiscountBuyerSelectionAll") continue;
    if (d.endsAt && new Date(d.endsAt).getTime() <= now) continue;

    const code = d.codes?.nodes?.[0]?.code;
    if (!code) continue;

    let headline = null;
    let scope = {};
    if (d.__typename === "DiscountCodeBasic") {
      const v = d.customerGets?.value;
      if (v?.__typename === "DiscountAmount") headline = `${rupees(v.amount?.amount)} off`;
      // Shopify sends 0.1 for 10%.
      if (v?.__typename === "DiscountPercentage") headline = `${Math.round(v.percentage * 100)}% off`;
      scope = scopeOf(d.customerGets?.items);
    } else if (d.__typename === "DiscountCodeFreeShipping") {
      // "Free shipping" would be untrue when the code only covers freight up to a cap -- freight
      // here is quoted by weight and floor, and usually runs past ₹100. Say what it covers.
      const cap = Number(d.maximumShippingPrice?.amount);
      headline = cap > 0 ? `${rupees(cap)} off freight` : "Free freight";
    }
    if (!headline) continue;

    offers.push({
      code,
      headline,
      condition: conditionText(d.minimumRequirement),
      // The raw minimums, so the page can say how many of THIS product unlock the offer.
      minSubtotal: minOf(d.minimumRequirement, "subtotal"),
      minQuantity: minOf(d.minimumRequirement, "quantity"),
      ends: endsText(d.endsAt),
      oncePerCustomer: Boolean(d.appliesOncePerCustomer),
      // The carry is this app's charge, not Shopify's, so the perk comes from the shared list
      // that the checkout and the backend bill from -- see FREE_DOORSTEP_CODES.
      perk: FREE_DOORSTEP_CODES.includes(code.toUpperCase()) ? "Free doorstep delivery" : null,
      ...scope,
    });
  }

  // A ladder reads bottom-up: no-minimum offers first, then by the order value that unlocks them.
  return offers.sort((a, b) => (a.minSubtotal ?? 0) - (b.minSubtotal ?? 0));
}

/** The offers that reach THIS product. Scope fields are dropped: the client never needs them. */
export function offersForProduct(offers, product) {
  const collections = new Set(product?.collectionIds ?? []);
  return offers
    .filter((o) => {
      if (o.productIds) return o.productIds.includes(product?.id);
      if (o.collectionIds) return o.collectionIds.some((id) => collections.has(id));
      return true;
    })
    .map(({ productIds, collectionIds, ...offer }) => offer);
}

/**
 * Server only: the Admin token never reaches the browser (it is not NEXT_PUBLIC_).
 *
 * Cached an hour and tagged "offers", so POST /api/revalidate {tag:"offers"} shows a new code at
 * once. NOTE the hour also becomes the PDP's ISR window -- Next uses the lowest revalidate of any
 * fetch on a route. That is one Admin call an hour, shared by every product page.
 *
 * Never throws: an offers outage must not take the product page with it. It just shows no offers.
 */
export async function getOffers() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const token = process.env.SHOPIFY_ADMIN_TOKEN;
  const version = process.env.SHOPIFY_API_VERSION || "2026-01";
  if (!domain || !token) return [];

  try {
    const res = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query: OFFERS_QUERY }),
      next: { revalidate: 3600, tags: ["offers"] },
    });
    if (!res.ok) {
      console.warn(`[offers] Shopify returned ${res.status}`);
      return [];
    }
    const { data, errors } = await res.json();
    if (errors?.length) {
      console.warn(`[offers] ${errors[0].message}`);
      return [];
    }
    return mapOffers(data?.codeDiscountNodes?.nodes);
  } catch (err) {
    console.warn(`[offers] request failed: ${err.message}`);
    return [];
  }
}
