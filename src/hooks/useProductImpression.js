"use client";

import { useEffect } from "react";

import { gtmItem, pushProductImpression } from "@/lib/gtm";

/**
 * productImpression (GA4 view_item_list), fired when a LIST LOADS -- not when a card is clicked,
 * and not card-by-card as it scrolls into view.
 *
 * Every card registers itself as it mounts. Cards that mount together -- a collection's first
 * page, a rail, the next infinite-scroll page -- land inside one short window and go out as ONE
 * event per list. So:
 *
 *   collection / search page load   one event with the first page of products
 *   infinite scroll fetches more    one event with only the NEW products
 *
 * A product is reported once per list per page view. Coming back to the same collection later is
 * a new page view and reports again, which is what it is.
 *
 * Hooks rather than a push from each page: every listing in this store renders ProductCard with a
 * `list`, so this is the one place that cannot be forgotten by the next listing someone adds.
 */

const FLUSH_MS = 300;
/** GA4 drops items past 200 in one event. */
const MAX_ITEMS = 200;

/** listName -> Map(handle -> item), waiting for the flush. */
const queue = new Map();
/** `${list}:${handle}` already reported on this page view. */
const seen = new Set();
let flushTimer = null;
let lastPath = "";

const flush = () => {
  flushTimer = null;
  for (const [, items] of queue) {
    const all = [...items.values()].sort((a, b) => a.index - b.index);
    for (let i = 0; i < all.length; i += MAX_ITEMS) {
      pushProductImpression(all.slice(i, i + MAX_ITEMS));
    }
  }
  queue.clear();
};

/**
 * Only product LISTING pages report impressions: a collection ("collection:<handle>") and search
 * results ("search"). The rows on the homepage and the product page -- category tabs, related,
 * recently viewed -- render the same cards but send nothing; their clicks still send productClick.
 */
const isListingPage = (listName) => listName === "search" || listName.startsWith("collection:");

/**
 * @param {object} product  a card product -- whatever mapProducts returns
 * @param {string} listName which listing this card is in, e.g. "collection:subway-tiles"
 * @param {number} index    0-based position in that listing
 */
export function useProductImpression(product, listName = "", index = 0) {
  useEffect(() => {
    if (!product?.handle || !isListingPage(listName)) return;

    // A new page is a new set of impressions. Same product, same list, different visit.
    const path = `${window.location.pathname}${window.location.search}`;
    if (path !== lastPath) {
      lastPath = path;
      seen.clear();
      queue.clear();
    }

    const key = `${listName}:${product.handle}`;
    if (seen.has(key)) return;
    seen.add(key);

    if (!queue.has(listName)) queue.set(listName, new Map());
    queue.get(listName).set(product.handle, gtmItem({ ...product, listName }, index));

    if (flushTimer === null) flushTimer = setTimeout(flush, FLUSH_MS);
  }, [product, listName, index]);
}
