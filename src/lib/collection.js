// Relative, not "@/lib/...": that alias is a bundler feature, and these two lines are what let
// collection.test.mjs run under plain `node --test` with no config.
import { PRODUCT_FIELDS, mapProducts, storefront } from "./products.js";
import { attachRatings } from "./reviews.js";
import { SEARCH_SORTS, SORTS } from "./sorts.js";
import { safeHtml } from "./safeHtml.js";
import { codeOf } from "./visualSearch.shared.js";

/**
 * The collection page's data layer.
 *
 * ONE Shopify query returns the products AND the filter sidebar AND the counts. Shopify's
 * `products(filters:)` connection already computes every facet, its labels and its per-value
 * counts against the current filter set -- that IS the filter model, so there is nothing here that
 * derives, merges or re-counts facets.
 *
 * What that replaces, measured on the jewelry build's live PLP (see the notes on `filterInput` and
 * `PAGE_SIZE`): two round trips per filter change (filters first, then products, because the
 * product call needed the filter call's `input` strings), plus two more requests per product card
 * for live pricing and reviews. One page of 25 products came to 1.22 MB, 98% of it variants the
 * card never renders.
 */

/** Divisible by 2, 3 and 4, so the last row is full at every grid width. */
export const PAGE_SIZE = 24;

/** Query keys that steer the page rather than filter it. Everything else is a facet. */
const CONTROL_PARAMS = new Set(["sort", "cursor", "q", "page", "photo"]);

/** Price arrives as two params so the two ends of a slider can move independently. */
const PRICE_MIN = "price.gte";
const PRICE_MAX = "price.lte";

/**
 * A Shopify filter id, plus the value's own label, is enough to rebuild the `input` Shopify would
 * have handed back -- the mapping is fixed and documented, not guessed.
 *
 * That is the whole reason this page makes one request where the jewelry build's makes two: the
 * jewelry build reads `input` off a filters response, so it cannot ask for filtered products until
 * a filters call has returned. Deriving the input from the URL breaks that dependency.
 *
 * Returns null for an id we do not recognise, and the caller drops it -- an unknown param must
 * never silently widen or narrow the result set.
 */
function filterInput(id, value) {
  if (id === "filter.v.availability") return { available: value === "In stock" };
  if (id === "filter.p.product_type") return { productType: value };
  if (id === "filter.p.vendor") return { productVendor: value };
  if (id === "filter.p.tag") return { tag: value };

  const option = id.match(/^filter\.v\.option\.(.+)$/);
  if (option) return { variantOption: { name: option[1], value } };

  const metafield = id.match(/^filter\.([pv])\.m\.([^.]+)\.(.+)$/);
  if (metafield) {
    const field = { namespace: metafield[2], key: metafield[3], value };
    return metafield[1] === "p" ? { productMetafield: field } : { variantMetafield: field };
  }

  return null;
}

/**
 * A page's `searchParams` object -> a query string, keeping repeated keys repeated.
 *
 * Next hands a server page `{ "filter.p.m.custom.colour_family": ["Beige", "Black"] }` for two
 * ticks in one facet. `new URLSearchParams(thatObject)` stringifies the array to "Beige,Black" --
 * ONE value no product has -- so ticking a second value in any facet emptied the grid (user,
 * 2026-11-29). Shopify itself ORs two values of the same filter; it was never asked to.
 */
export function toSearch(params) {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    for (const v of [].concat(value)) if (v != null) out.append(key, v);
  }
  return out.toString();
}

/**
 * URLSearchParams (or a query string) -> the `filters:` argument, plus the leftovers.
 *
 * Exported for the self-check: this mapping is the one piece of the page that can be wrong in a
 * way nothing visibly breaks -- a dropped filter just returns more products than it should.
 */
export function readFilters(params) {
  const search = params instanceof URLSearchParams ? params : new URLSearchParams(params);
  const filters = [];
  const unresolved = [];

  const min = Number(search.get(PRICE_MIN));
  const max = Number(search.get(PRICE_MAX));
  if (min > 0 || max > 0) {
    const price = {};
    if (min > 0) price.min = min;
    if (max > 0) price.max = max;
    filters.push({ price });
  }

  for (const [key, value] of search.entries()) {
    if (CONTROL_PARAMS.has(key) || key === PRICE_MIN || key === PRICE_MAX) continue;
    const input = filterInput(key, value);
    if (input) filters.push(input);
    else unresolved.push([key, value]);
  }

  return { filters, unresolved };
}

/**
 * The mega menu and the homepage link with readable params -- `?look=marble`, `?room=bathroom`
 * (see data/catalog.js). Those are not Shopify filter ids, so they are matched by NAME against the
 * facets the collection actually returned: a group labelled "Look" with a value labelled "Marble".
 *
 * ponytail: costs a second request, and only when such a param is present. Resolving it in the
 * first request would mean fetching the facet list before the products, which is exactly the extra
 * round trip this file exists to avoid -- so the cost lands on the legacy links instead of on
 * every page view. It disappears entirely once those links carry filter ids.
 */
function resolveNamedFilters(unresolved, facets) {
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

  return unresolved.flatMap(([key, value]) => {
    const group = facets.find((f) => slug(f.label) === slug(key));
    const match = group?.values.find((v) => slug(v.label) === slug(value));
    if (!match) return [];
    try {
      return [JSON.parse(match.input)];
    } catch {
      return [];
    }
  });
}

const COLLECTION_QUERY = `
  query Collection(
    $handle: String!
    $first: Int!
    $after: String
    $sortKey: ProductCollectionSortKeys!
    $reverse: Boolean!
    $filters: [ProductFilter!]
    $withFacets: Boolean!
  ) {
    collection(handle: $handle) {
      title
      # The <meta description>'s fallback. The page prints descriptionHtml, under the grid.
      description
      descriptionHtml @include(if: $withFacets)
      image @include(if: $withFacets) { url altText }
      seo @include(if: $withFacets) { title description }
      products(first: $first, after: $after, sortKey: $sortKey, reverse: $reverse, filters: $filters) {
        # Only on the first page. A scroll-to-load page does not need the sidebar resent 20 times,
        # and @include is the native way to say so without a second query string to keep in step.
        filters @include(if: $withFacets) {
          id
          label
          type
          values { id label count input }
        }
        pageInfo { hasNextPage endCursor }
        nodes { ${PRODUCT_FIELDS} }
      }
    }
  }
`;

/**
 * Shopify reports the price range of the products it is RETURNING, so with "under ₹3,000" applied
 * the slider's track became ₹0–₹3,000 and could never be widened again (2026-11-30). The track has
 * to come from the same filters minus price: `fetchWide` asks again for one product without the
 * price filter, only when one is set. A failure keeps the narrow track rather than the page.
 */
export async function withFullPriceTrack(facets, filters, fetchWide) {
  if (!filters) return facets;
  const unpriced = filters.filter((f) => !f.price);
  if (unpriced.length === filters.length) return facets;
  const wide = await fetchWide(unpriced).catch(() => null);
  const track = (wide ?? [])
    .filter((f) => f.type === "PRICE_RANGE")
    .map(cleanFacet)
    .find(Boolean);
  return track ? facets.map((f) => (f.type === "PRICE_RANGE" ? track : f)) : facets;
}

/**
 * One page of a collection, with its facets.
 *
 * `cursor` paginates. Shopify's cursors are opaque and stable, so page 20 is as correct as page 2
 * -- the jewelry build's are `{last_id, last_value, offset}` encoded by hand, which is what makes
 * its deep pages drift.
 *
 * Returns null when the collection does not exist (Shopify returns `collection: null`, not an
 * error), so the caller can 404.
 */
export async function getCollection({
  handle,
  search = "",
  cursor = null,
  first = PAGE_SIZE,
  withFacets = true,
}) {
  const params = new URLSearchParams(search);
  const sort = SORTS.find((s) => s.value === params.get("sort")) ?? SORTS[0];
  const { filters, unresolved } = readFilters(params);

  // One hour, and throwOnError: a missing collection is a 404, but a Shopify outage must render
  // error.js as a 5xx rather than 404 every live listing to shoppers and to Googlebot.
  const ask = (applied, facets) =>
    storefront(
      "getCollection",
      COLLECTION_QUERY,
      {
        handle,
        first,
        after: cursor,
        sortKey: sort.key,
        reverse: sort.reverse,
        filters: applied,
        withFacets: facets,
      },
      3600,
      { throwOnError: true },
    );

  let data = await ask(filters, withFacets || unresolved.length > 0);
  if (!data?.collection) return null;

  if (unresolved.length > 0) {
    const named = resolveNamedFilters(unresolved, data.collection.products.filters ?? []);
    if (named.length > 0) {
      // Best-effort refinement: we already hold a renderable page, so a failure on this second
      // request degrades to the unrefined grid rather than throwing the whole page away.
      data = (await ask([...filters, ...named], withFacets).catch(() => null)) ?? data;
    }
  }

  const collection = data.collection;
  const page = collection.products;
  const facets = await withFullPriceTrack(
    (page.filters ?? []).map(cleanFacet).filter(Boolean),
    withFacets && filters,
    async (unpriced) =>
      (
        await storefront(
          "getCollection",
          COLLECTION_QUERY,
          { handle, first: 1, after: null, sortKey: sort.key, reverse: sort.reverse, filters: unpriced, withFacets: true },
          3600,
        )
      )?.collection?.products?.filters,
  );

  return {
    handle,
    title: collection.title,
    description: collection.description ?? "",
    descriptionHtml: safeHtml(collection.descriptionHtml),
    image: collection.image ?? null,
    seo: collection.seo ?? null,
    sort: sort.value,
    products: await attachRatings(mapProducts(page.nodes)),
    facets,
    pageInfo: page.pageInfo,
    totalCount: totalFrom(page.filters),
  };
}

/**
 * Full search for /search -- the collection page's data, for a search term instead of a handle.
 *
 * Same URL params (readFilters), same facets (cleanFacet), same page size and product shape, so
 * /search renders through CollectionPage itself: sidebar, mobile filter sheet, chips, price
 * slider, counts and scroll-to-load are the collection page's own, not a second copy.
 *
 * It replaced predictiveSearch on /search (2026-10-19): that is capped at 10 per type, and asking
 * it for 20 failed the whole call, so every search said "Nothing matched".
 *
 * Every page MUST use the same `first`: Shopify's search cursors are tied to the page size they
 * came from -- measured, a cursor from a first:5 page returns NOTHING when asked for first:24.
 * /search and /api/search both take PAGE_SIZE, which is what keeps them in step.
 *
 * ponytail: the readable `?look=marble` params the menu uses are not resolved here (that costs a
 * facets round trip, see resolveNamedFilters). Search URLs only ever carry the filter ids the
 * sidebar writes.
 */
export async function getSearch({ query, search = "", cursor = null, withFacets = true }) {
  const q = String(query || "").trim();
  if (q.length < 2) return null;
  const params = new URLSearchParams(search);
  const sort = SEARCH_SORTS.find((s) => s.value === params.get("sort")) ?? SEARCH_SORTS[0];
  const { filters } = readFilters(params);

  // 5 minutes: a shopper searching for this morning's new product should find it today.
  const data = await storefront(
    "getSearch",
    SEARCH_QUERY,
    {
      q,
      first: PAGE_SIZE,
      after: cursor,
      sortKey: sort.key,
      reverse: sort.reverse,
      filters,
      withFacets,
    },
    300,
  );
  const found = data?.search;
  if (!found) return null;

  const facets = await withFullPriceTrack(
    (found.productFilters ?? []).map(cleanFacet).filter(Boolean),
    withFacets && filters,
    async (unpriced) =>
      (
        await storefront(
          "getSearch",
          SEARCH_QUERY,
          { q, first: 1, after: null, sortKey: sort.key, reverse: sort.reverse, filters: unpriced, withFacets: true },
          300,
        )
      )?.search?.productFilters,
  );

  return {
    sort: sort.value,
    products: await attachRatings(mapProducts(found.nodes.filter((n) => n?.handle))),
    facets,
    pageInfo: found.pageInfo ?? { hasNextPage: false, endCursor: null },
    // search() reports its own total, filters applied -- no need to add up facet counts.
    totalCount: found.totalCount ?? null,
  };
}

/**
 * Shopify's search() silently returns NOTHING for more than 9 OR'd terms (measured 2026-12-09:
 * 9 codes → 9 products, 10 → 0). Photo search asks in batches of 8.
 */
const OR_LIMIT = 8;

/**
 * Raw productFilters from several searches over DISJOINT sets of products → one list, as if a
 * single search had covered them all. Disjoint is what makes adding the counts exact. Price range
 * facets widen to the lowest min and the highest max. Pure; exported for the test.
 */
export function mergeProductFilters(lists) {
  const byId = new Map();
  for (const list of lists) {
    for (const f of list ?? []) {
      const into = byId.get(f.id);
      if (!into) {
        byId.set(f.id, { ...f, values: f.values.map((v) => ({ ...v })) });
        continue;
      }
      if (f.type === "PRICE_RANGE") {
        const a = safeParse(into.values[0]?.input)?.price ?? {};
        const b = safeParse(f.values[0]?.input)?.price ?? {};
        const price = { min: Math.min(a.min ?? Infinity, b.min ?? Infinity), max: Math.max(a.max ?? 0, b.max ?? 0) };
        into.values = [{ ...into.values[0], input: JSON.stringify({ price }) }];
        continue;
      }
      for (const v of f.values) {
        const same = into.values.find((x) => x.id === v.id);
        if (same) same.count += v.count;
        else into.values.push({ ...v });
      }
    }
  }
  return [...byId.values()];
}

/**
 * Search by photo's results: the given product codes (best match first), with the shopper's
 * filters and sort, and the filter sidebar Shopify computes over just those products -- so photo
 * results get the same filters, counts and sort as a typed search. See /search's PhotoResults.
 *
 * At most 24 codes, so it is always one page. "Best match" keeps the photo's order; the price
 * sorts are re-applied after the batches are merged, on the same pack price Shopify sorts by.
 */
export async function getPhotoSearch({ codes, search = "" }) {
  const list = [...new Set(codes)].slice(0, PAGE_SIZE);
  if (!list.length) return null;
  const params = new URLSearchParams(search);
  const sort = SEARCH_SORTS.find((s) => s.value === params.get("sort")) ?? SEARCH_SORTS[0];
  const { filters } = readFilters(params);

  const batches = [];
  for (let i = 0; i < list.length; i += OR_LIMIT) batches.push(list.slice(i, i + OR_LIMIT));
  const run = (withFilters, first) =>
    Promise.all(
      batches.map((batch) =>
        storefront(
          "getPhotoSearch",
          SEARCH_QUERY,
          {
            q: batch.join(" OR "),
            first,
            after: null,
            sortKey: "RELEVANCE",
            reverse: false,
            filters: withFilters,
            withFacets: true,
          },
          300,
        ),
      ),
    );

  const results = await run(filters, PAGE_SIZE);
  if (results.every((r) => !r?.search)) return null;

  const facets = await withFullPriceTrack(
    mergeProductFilters(results.map((r) => r?.search?.productFilters)).map(cleanFacet).filter(Boolean),
    filters,
    async (unpriced) => mergeProductFilters((await run(unpriced, 1)).map((r) => r?.search?.productFilters)),
  );

  // Only the products asked for: search matches loosely, and a code inside another product's
  // description must not slip in.
  const rank = new Map(list.map((c, i) => [c, i]));
  let products = mapProducts(
    results.flatMap((r) => r?.search?.nodes ?? []).filter((n) => n?.handle && rank.has(codeOf(n.handle))),
  );
  const pack = (p) => p.packPrice || p.price || 0;
  products =
    sort.value === "relevance"
      ? products.sort((a, b) => rank.get(codeOf(a.handle)) - rank.get(codeOf(b.handle)))
      : products.sort((a, b) => (sort.reverse ? pack(b) - pack(a) : pack(a) - pack(b)));

  return {
    sort: sort.value,
    products: await attachRatings(products),
    facets,
    pageInfo: { hasNextPage: false, endCursor: null },
    totalCount: products.length,
  };
}

const SEARCH_QUERY = `
  query Search(
    $q: String!
    $first: Int!
    $after: String
    $sortKey: SearchSortKeys!
    $reverse: Boolean!
    $filters: [ProductFilter!]
    $withFacets: Boolean!
  ) {
    search(
      query: $q
      first: $first
      after: $after
      sortKey: $sortKey
      reverse: $reverse
      types: [PRODUCT]
      productFilters: $filters
      unavailableProducts: LAST
    ) {
      totalCount
      productFilters @include(if: $withFacets) {
        id
        label
        type
        values { id label count input }
      }
      pageInfo { hasNextPage endCursor }
      nodes {
        ... on Product {
          ${PRODUCT_FIELDS}
        }
      }
    }
  }
`;

/**
 * Drops facets that cannot filter anything -- a group whose every value would return the same set
 * the shopper is already looking at is a row of checkboxes that does nothing.
 */
export function cleanFacet(facet) {
  if (facet.type === "PRICE_RANGE") {
    const bounds = safeParse(facet.values[0]?.input)?.price ?? {};
    if (!(bounds.max > 0)) return null;
    return { id: facet.id, label: facet.label, type: facet.type, min: bounds.min ?? 0, max: bounds.max };
  }

  const values = facet.values.filter((v) => v.count > 0);
  if (values.length < 2) return null;

  // "Thickness (mm)" -> group "Thickness", values "1.0 mm". The unit belongs on the value: it is
  // what the shopper reads in the list AND in the applied chip, where a bare "1.0" says nothing
  // (user, 2026-11-29). `label` stays Shopify's exact string -- it is the URL value and what
  // filterInput sends back -- so only `display` changes.
  const unit = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(facet.label);
  const colour = /colou?r/i.test(facet.label);

  return {
    id: facet.id,
    label: unit ? unit[1] : facet.label,
    type: facet.type,
    kind: colour ? "colour" : "list",
    values: values.map((v) => ({
      id: v.id,
      label: v.label,
      display: unit ? `${v.label} ${unit[2]}` : v.label,
      count: v.count,
      ...(colour && { swatch: swatchFor(v.label) }),
    })),
  };
}

/**
 * A CSS background for a colour-family name. These are FAMILIES (the colour_family metafield), not
 * exact shades, so each is a representative mid-tone, not any one product's colour. A name not
 * listed gets null and the UI draws a neutral dot with the name beside it -- a wrong colour is
 * worse than no colour.
 */
const SWATCHES = {
  beige: "#d8c3a0",
  black: "#1c1b19",
  blue: "#3f6aa8",
  brown: "#7a5134",
  cream: "#efe6d2",
  gold: "linear-gradient(135deg, #f3d77a, #b8902f)",
  green: "#4f8a5b",
  grey: "#9b9893",
  gray: "#9b9893",
  ivory: "#f4efe3",
  multicolour: "conic-gradient(#c94b3b, #e8c547, #4f8a5b, #3f6aa8, #7d5aa6, #c94b3b)",
  multicolor: "conic-gradient(#c94b3b, #e8c547, #4f8a5b, #3f6aa8, #7d5aa6, #c94b3b)",
  orange: "#e07a2e",
  pink: "#e6a2b4",
  purple: "#7d5aa6",
  red: "#b8322a",
  silver: "linear-gradient(135deg, #f1f1f1, #a7a7a7)",
  white: "#ffffff",
  yellow: "#e8c547",
};

export function swatchFor(name) {
  return SWATCHES[String(name).toLowerCase().replace(/[^a-z]/g, "")] ?? null;
}

/**
 * How many products match the current filters.
 *
 * Shopify's Storefront API exposes no count on a filtered connection, so this reads the one place
 * the number already exists: the availability facet's own value counts, which Shopify computes
 * with every OTHER filter applied.
 *
 * ponytail: returns null if a merchant has turned that facet off in Search & Discovery, and the UI
 * falls back to "24+". The alternative is paging the whole collection to count it.
 */
function totalFrom(facets) {
  const availability = (facets ?? []).find((f) => f.id === "filter.v.availability");
  if (!availability) return null;
  return availability.values.reduce((sum, v) => sum + v.count, 0);
}

function safeParse(json) {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Every collection handle, for generateStaticParams. */
export async function getCollectionHandles() {
  const data = await storefront(
    "getCollectionHandles",
    `{ collections(first: 250) { nodes { handle } } }`,
    {},
  );
  return (data?.collections?.nodes ?? []).map((c) => c.handle);
}
