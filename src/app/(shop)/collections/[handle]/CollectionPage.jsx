"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, LayoutGrid, ListFilter, SlidersHorizontal, X } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import RecentlyViewedStrip from "@/components/product/RecentlyViewedStrip";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { OPEN_MOBILE_MENU } from "@/lib/events";
import { promoClickName, pushPromoClick } from "@/lib/gtm";
import {
  MAX_RESTORE_PAGES,
  plpUrlKey,
  readPlpState,
  readRememberedProduct,
  restoreListingScroll,
  savePlpState,
  scrollToSaved,
} from "@/lib/plpScroll";
import { SORTS } from "@/lib/sorts";
import { cleanRange, priceChipLabel, priceStep, pricedPer } from "@/lib/priceFilter";

/**
 * The collection page's interactive shell.
 *
 * Every facet and the sort live in the URL. Changing one is `router.push`, which re-runs the
 * server component -- so there is no client-side filter state to keep in step with the server, no
 * second "apply the filters we just fetched" round trip, and a filtered page is a link you can
 * send someone.
 *
 * DESKTOP is the arrangement the brief settled on and is unchanged: sticky sidebar of facets on
 * the left, count and a sort <select> above the grid.
 *
 * MOBILE follows CaratLane, measured on their live rings page at 390px: a full-width bar pinned to
 * the bottom of the grid with three equal segments -- CATEGORIES | SORT | FILTER -- rather than the
 * jewelry build's floating two-button pill. Categories is the one that is genuinely missing from
 * the jewelry build: on a phone the mega menu is three taps away, so the sheet that lets a shopper
 * jump to another category (or into a facet of this one) is doing navigation work the sidebar does
 * on desktop.
 *
 * ALSO THE SEARCH PAGE (2026-10-19). /search passes no handle, its own `sorts` (search can only
 * sort by relevance and price), `apiPath="/api/search"` for scroll-to-load, a `list` name for
 * analytics, and `intro` for the collection links above the grid. The search term rides in the URL
 * as `q`, so every filter link, the next-page fetch and "Clear all" carry it like any other param.
 *
 * `banner` sits above the grid and `inlineHelp` inside it, after the fourth row (or at the end of a
 * shorter listing, and under the empty state when filters leave nothing). Search passes its
 * "can't find it?" nudge through one or the other -- see SearchHelp.
 *
 * `about` sits under the whole listing: the collection's written copy, below the products so it
 * never pushes them down.
 */
export default function CollectionPage({
  handle,
  title,
  sort,
  products,
  facets,
  pageInfo,
  totalCount,
  priorityCards = 4,
  sorts = SORTS,
  apiPath = "/api/collection",
  list = `collection:${handle}`,
  crumb = title,
  intro = null,
  banner = null,
  inlineHelp = null,
  about = null,
}) {
  // The mobile Filter/Sort bar is pinned to the bottom; the floating contact stack rides above it.
  useEffect(() => {
    document.body.dataset.bottomBar = "";
    return () => {
      delete document.body.dataset.bottomBar;
    };
  }, []);

  const DEFAULT_SORT = sorts[0].value;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const [sheet, setSheet] = useState(null); // "sort" | "filter" | null
  const [openFacets, setOpenFacets] = useState(() => facets.slice(0, 3).map((f) => f.id));
  const [mobileFacet, setMobileFacet] = useState(facets[0]?.id ?? null);

  /* ---------------------------------------------------------------- URL state */

  const navigate = useCallback(
    (params) => {
      const query = params.toString();
      startTransition(() => router.push(query ? `${pathname}?${query}` : pathname, { scroll: false }));
    },
    [pathname, router],
  );

  // promoClick names: "collectionSort", "collectionFilterColourBeige" -- "search…" on /search.
  const promo = (section, choice = "") =>
    pushPromoClick(promoClickName(`${handle ? "collection" : "search"}${section}`, choice));

  const isChecked = (facetId, label) => searchParams.getAll(facetId).includes(label);

  // Repeated params, not a comma-joined string: Shopify ORs values within one facet and ANDs
  // across facets, and one key per value is what makes that mapping direct.
  const toggleValue = (facetId, label) => {
    const params = new URLSearchParams(searchParams);
    const current = params.getAll(facetId);
    // Choosing a filter counts; taking one off does not.
    if (!current.includes(label)) {
      const facet = facets.find((f) => f.id === facetId);
      const value = facet?.values.find((v) => v.label === label);
      promo("Filter", `${facet?.label ?? ""} ${value?.display ?? label}`);
    }
    const next = current.includes(label)
      ? current.filter((v) => v !== label)
      : [...current, label];
    params.delete(facetId);
    next.forEach((v) => params.append(facetId, v));
    navigate(params);
  };

  const setPrice = ([min, max], bounds) => {
    const params = new URLSearchParams(searchParams);
    // Only record an end that has actually moved -- an untouched slider must not narrow anything.
    if (min > bounds.min) params.set("price.gte", String(min));
    else params.delete("price.gte");
    if (max < bounds.max) params.set("price.lte", String(max));
    else params.delete("price.lte");
    if ((min > bounds.min || max < bounds.max) && params.toString() !== searchParams.toString()) {
      promo("Filter", "Price");
    }
    navigate(params);
  };

  const setSort = (value) => {
    if (value !== sort) promo("Sort", sorts.find((o) => o.value === value)?.label ?? value);
    const params = new URLSearchParams(searchParams);
    if (value === DEFAULT_SORT) params.delete("sort");
    else params.set("sort", value);
    navigate(params);
  };

  // Filters and sort go; the search term (or the photo's matches), on /search, stays -- clearing
  // filters is not a new search.
  const clearAll = () => {
    const keep = new URLSearchParams();
    for (const k of ["q", "photo"]) if (searchParams.get(k)) keep.set(k, searchParams.get(k));
    navigate(keep);
  };

  // Every applied facet, as chips. Read off the URL rather than tracked separately, so a shopper
  // who lands on a filtered link sees the same chips as one who clicked their way there.
  const applied = [];
  for (const facet of facets) {
    if (facet.type === "PRICE_RANGE") continue;
    for (const value of facet.values) {
      if (isChecked(facet.id, value.label)) {
        applied.push({
          facetId: facet.id,
          label: value.label,
          display: value.display ?? value.label,
          swatch: facet.kind === "colour" ? (value.swatch ?? null) : undefined,
          group: facet.label,
        });
      }
    }
  }
  const priceMin = Number(searchParams.get("price.gte")) || null;
  const priceMax = Number(searchParams.get("price.lte")) || null;
  const priceApplied = priceMin != null || priceMax != null;
  // Which price the slider filters -- see priceFilter.js. Read off the first page: the unit is a
  // property of the collection, not of how far down someone has scrolled.
  const per = pricedPer(products);
  const facetName = (facet) =>
    facet.type === "PRICE_RANGE" && per ? `${facet.label} per ${per}` : facet.label;
  const appliedCount = applied.length + (priceApplied ? 1 : 0);

  /* -------------------------------------------------------- scroll to load more */

  const [loaded, setLoaded] = useState([]);
  const [page, setPage] = useState(pageInfo);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinel = useRef(null);
  const grid = useRef(null);
  const busy = useRef(false);
  // How many pages scrolling has appended, saved on the way out so the way back can replay them.
  const pagesLoaded = useRef(0);

  // Set when the grid was put back from storage; the scroll waits for those cards to commit.
  const pendingScroll = useRef(null);

  // A new server render is a new first page: drop whatever scrolling had appended. Only when the
  // server data actually CHANGED -- on mount (and StrictMode's re-run) there is nothing to drop,
  // and resetting would wipe the grid the restore below just put back.
  const served = useRef({ products, pageInfo });
  useEffect(() => {
    if (served.current.products === products && served.current.pageInfo === pageInfo) return;
    served.current = { products, pageInfo };
    setLoaded([]);
    setPage(pageInfo);
    pagesLoaded.current = 0;
  }, [products, pageInfo]);

  const loadMore = useCallback(async () => {
    if (busy.current || !page?.hasNextPage) return;
    busy.current = true;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams(searchParams);
      if (handle) params.set("handle", handle);
      params.set("cursor", page.endCursor);
      const res = await fetch(`${apiPath}?${params}`);
      const next = await res.json();
      if (next.products?.length) {
        setLoaded((prev) => [...prev, ...next.products]);
        pagesLoaded.current += 1;
      }
      setPage(next.pageInfo ?? { hasNextPage: false, endCursor: null });
    } catch {
      // Leave `page` as it is: the sentinel stays observed, so scrolling past it tries again.
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [apiPath, handle, page, searchParams]);

  /* -------------------------------------------------------------- coming back here */

  /**
   * Replay the pages that were on screen when this page was left, then put the opened card back
   * under the shopper's eyes. Runs once per mount and does nothing at all on a first visit.
   *
   * Declared ABOVE the observer effect on purpose: effects run in order, so `busy` is already
   * claimed by the time the observer is attached. Without that the observer fetches from the same
   * cursor this loop is walking and the grid ends up holding every replayed page twice.
   *
   * The pages go in with ONE setState so the grid grows in a single layout pass -- appending them
   * one at a time jolts the viewport once per page while the shopper is trying to read it.
   *
   * FAST PATH, the normal one: the cards themselves were saved on the way out, so put them straight
   * back. A layout effect, so the grid is restored and scrolled BEFORE the first paint -- the
   * shopper's first frame is their card, with no top-of-list frame, no fetch wait and no jump.
   * The replay below is only the fallback for when storage could not hold them.
   * ponytail: saved cards can be up to 30 min stale (TTL in lib/plpScroll); prices re-check on PDP.
   */
  useLayoutEffect(() => {
    const url = plpUrlKey();
    const saved = readPlpState(url);
    if (!saved) return;

    const openedProduct = readRememberedProduct(url);
    const target = { url, productHandle: openedProduct, scrollY: saved.scrollY ?? 0 };
    if (Array.isArray(saved.products)) {
      if (saved.products.length) {
        setLoaded(saved.products);
        setPage(saved.page ?? { hasNextPage: false, endCursor: null });
        pagesLoaded.current = saved.pages ?? 0;
        pendingScroll.current = target;
      } else {
        scrollToSaved(target);
      }
      return;
    }

    const wanted = Math.min(saved.pages ?? 0, MAX_RESTORE_PAGES);
    const replaying = wanted > 0 && pageInfo?.hasNextPage;
    if (replaying) busy.current = true;

    let cancelled = false;
    (async () => {
      const extra = [];
      let next = pageInfo;
      let pages = 0;
      try {
        for (let i = 0; i < wanted && next?.hasNextPage && !cancelled; i++) {
          const params = new URLSearchParams(searchParams);
          if (handle) params.set("handle", handle);
          params.set("cursor", next.endCursor);
          const res = await fetch(`${apiPath}?${params}`);
          const data = await res.json();
          if (cancelled) return;
          next = data.pageInfo ?? { hasNextPage: false, endCursor: null };
          if (!data.products?.length) break;
          extra.push(...data.products);
          pages += 1;
          // Their card is here -- there is nothing to gain from paying for the pages past it.
          if (openedProduct && extra.some((p) => p.handle === openedProduct)) break;
        }
      } catch {
        // Restore is a nicety. Whatever arrived is still worth showing, and scrolling to the card
        // below simply misses and lands at the top of the grid instead.
      }
      if (cancelled) return;
      if (extra.length) {
        setLoaded(extra);
        setPage(next);
        pagesLoaded.current = pages;
      }
      busy.current = false;
      restoreListingScroll({
        url,
        productHandle: openedProduct,
        scrollY: saved.scrollY ?? 0,
        gridEl: grid.current,
      });
    })();

    return () => {
      cancelled = true;
      busy.current = false;
    };
    // Once per mount: the collection, its filters and its first cursor are all fixed for this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The restored cards are committed now; scroll to theirs before the browser paints.
  useLayoutEffect(() => {
    const target = pendingScroll.current;
    // On mount this runs in the same pass that QUEUED the restore; wait for the cards to land.
    if (!target || !loaded.length) return;
    pendingScroll.current = null;
    if (!scrollToSaved(target)) restoreListingScroll({ ...target, gridEl: grid.current });
  }, [loaded]);

  /**
   * Save on the way out.
   *
   * `pagehide` rather than `unload` alone: it fires when the page goes into the back/forward cache
   * too, which is what iOS Safari uses for a swipe-back -- the case this whole thing exists for, and
   * the one where the component is never unmounted and no cleanup would ever run.
   *
   * On CLICK (capture), not in an unmount cleanup. Every in-app way off this page is a click, and
   * at click time scrollY and the grid are still the shopper's. A cleanup runs after the next page
   * has already reset the scroll to 0 -- and in dev, StrictMode's mount-unmount-mount fires it
   * mid-restore, overwriting the saved grid with an empty one.
   */
  useEffect(() => {
    const url = plpUrlKey();
    const save = () =>
      savePlpState(url, {
        scrollY: window.scrollY,
        pages: pagesLoaded.current,
        products: loaded,
        page,
      });
    document.addEventListener("click", save, true);
    window.addEventListener("pagehide", save);
    window.addEventListener("beforeunload", save);
    return () => {
      document.removeEventListener("click", save, true);
      window.removeEventListener("pagehide", save);
      window.removeEventListener("beforeunload", save);
    };
  }, [pathname, searchParams, loaded, page]);

  /**
   * ONE sentinel, ONE ref.
   *
   * The jewelry build binds `loadMoreRef` to two different nodes -- a product 15 from the end AND
   * the div below the grid -- so which one the observer ends up watching depends on React's commit
   * order. On the live site it watches neither: the rings PLP loads 25 of 976 products and never
   * paginates however far you scroll.
   */
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !page?.hasNextPage) return;

    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && loadMore(),
      { rootMargin: "800px" }, // start fetching a screen early, so the grid does not visibly stall
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [page, loadMore]);

  /* ---------------------------------------------------------------- rendering */

  const all = [...products, ...loaded];

  // Recently viewed sits after the SECOND FULL ROW at whatever width this is -- grid-products is
  // 2 / 3 / 4 columns, so a fixed index would leave a half-row above the block on some screen.
  // A short listing gets it at the end. (useMediaQuery is false on the server; the block itself
  // renders only after mount, so the server and the first client pass agree on no block.)
  const wide = useMediaQuery("(min-width: 1800px)");
  const desktop = useMediaQuery("(min-width: 1024px)");
  const cols = wide ? 4 : desktop ? 3 : 2;
  const recentAt = Math.min(cols * 2, all.length);
  // Two rows below the recently-viewed strip, so the two blocks never sit back to back. Like the
  // strip, it renders only after mount: its index depends on the column count, which the server
  // cannot know, so a server-placed card would land in a different slot than the client's.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const helpAt = mounted ? Math.min(cols * 4, all.length) : -1;
  const count =
    totalCount != null ? totalCount : page?.hasNextPage ? `${all.length}+` : all.length;

  return (
    // Bottom padding clears the pinned mobile bar, so the last row of products is never half
    // hidden behind it. Nothing is pinned on desktop, hence the smaller value there.
    <div className="pb-28 lg:pb-16">
      <div className="container-main">
        {/* Same tightening as the PDP crumb -- see the note there. */}
        <nav aria-label="Breadcrumb" className="py-1.5 text-[11px] text-subtle lg:py-3">
          <Link href="/" className="underline-offset-4 hover:underline">
            Home
          </Link>
          <span className="px-1.5 text-meta">/</span>
          <span className="text-ink">{crumb}</span>
        </nav>

        <div className="flex items-baseline gap-3 border-b border-line pb-4">
          <h1 className="font-display text-2xl tracking-[-0.02em] lg:text-3xl">{title}</h1>
          <span className="num text-xs text-subtle">
            {count} {count === 1 ? "product" : "products"}
          </span>
        </div>
        {intro}
      </div>

      <div className="container-main mt-6 flex gap-10">
        {/* ============================== DESKTOP SIDEBAR ============================== */}
        <aside className="hidden w-60 shrink-0 lg:block xl:w-68">
          <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pr-2">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-sm font-medium text-ink">Filters</h2>
              {appliedCount > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="cursor-pointer text-[11px] uppercase tracking-wide text-subtle hover:text-ink"
                >
                  Clear all
                </button>
              )}
            </div>

            {facets.length === 0 && (
              <p className="py-4 text-xs text-subtle">No filters here yet.</p>
            )}

            {facets.map((facet) => {
              const open = openFacets.includes(facet.id);
              return (
                <div key={facet.id} className="border-b border-line">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFacets((prev) =>
                        open ? prev.filter((id) => id !== facet.id) : [...prev, facet.id],
                      )
                    }
                    className="flex w-full cursor-pointer items-center justify-between py-4 text-left text-sm text-ink"
                  >
                    {facetName(facet)}
                    <ChevronDown
                      size={15}
                      strokeWidth={1.5}
                      className={`text-subtle transition-transform ${open ? "rotate-180" : ""}`}
                    />
                  </button>
                  {open && (
                    <div className="pb-4">
                      {facet.type === "PRICE_RANGE" ? (
                        <PriceFacet
                          facet={facet}
                          min={priceMin}
                          max={priceMax}
                          per={per}
                          onCommit={setPrice}
                        />
                      ) : facet.kind === "colour" ? (
                        <ColourGrid
                          values={facet.values}
                          isChecked={(label) => isChecked(facet.id, label)}
                          onToggle={(label) => toggleValue(facet.id, label)}
                        />
                      ) : (
                        <ul className="space-y-2.5">
                          {facet.values.map((value) => (
                            <li key={value.id}>
                              <Checkbox
                                checked={isChecked(facet.id, value.label)}
                                onChange={() => toggleValue(facet.id, value.label)}
                                label={value.display ?? value.label}
                                count={value.count}
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* ================================= PRODUCTS ================================= */}
        <section className="min-w-0 flex-1">
          <div className="hidden items-center justify-between border-b border-line pb-3 lg:flex">
            <span className="num text-xs text-subtle">
              Showing {all.length} of {count}
            </span>
            <label className="flex items-center gap-2 text-xs text-subtle">
              Sort by
              <span className="relative flex items-center">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="cursor-pointer appearance-none bg-transparent pr-5 text-sm text-ink focus:outline-none"
                >
                  {sorts.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  strokeWidth={1.5}
                  className="pointer-events-none absolute right-0 text-ink"
                />
              </span>
            </label>
          </div>

          {appliedCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 py-3">
              {applied.map((chip) => (
                <Chip
                  key={`${chip.facetId}-${chip.label}`}
                  onRemove={() => toggleValue(chip.facetId, chip.label)}
                >
                  {chip.swatch !== undefined && <Dot swatch={chip.swatch} size="h-3 w-3" />}
                  {chip.display}
                </Chip>
              ))}
              {priceApplied && (
                <Chip
                  onRemove={() => {
                    const params = new URLSearchParams(searchParams);
                    params.delete("price.gte");
                    params.delete("price.lte");
                    navigate(params);
                  }}
                >
                  <span className="num">{priceChipLabel(priceMin, priceMax, per)}</span>
                </Chip>
              )}
              <button
                type="button"
                onClick={clearAll}
                className="cursor-pointer text-xs text-action-ink underline underline-offset-4"
              >
                Clear all
              </button>
            </div>
          )}

          {banner && all.length > 0 && <div className="mb-6">{banner}</div>}

          {all.length === 0 ? (
            <>
              <div className="border border-line bg-surface px-6 py-16 text-center">
                <p className="text-sm text-ink">Nothing matches these filters.</p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="mt-3 cursor-pointer text-sm text-action-ink underline underline-offset-4"
                >
                  Clear all filters
                </button>
              </div>
              {inlineHelp && <div className="mt-6">{inlineHelp}</div>}
            </>
          ) : (
            <div
              ref={grid}
              className={`grid-products gap-x-4 gap-y-8 transition-opacity lg:gap-x-6 ${
                pending ? "opacity-50" : ""
              }`}
            >
              {all.map((product, i) => (
                <Fragment key={`${product.handle}-${i}`}>
                  {i === recentAt && <RecentlyViewedStrip className="my-2" />}
                  {i === helpAt && i > 0 && inlineHelp}
                  <ProductCard product={product} priority={i < priorityCards} list={list} index={i} />
                </Fragment>
              ))}
              {recentAt === all.length && <RecentlyViewedStrip className="my-2" />}
              {helpAt === all.length && inlineHelp}
            </div>
          )}

          {/* The observed node. Tall enough to cross the viewport at any scroll speed. */}
          <div ref={sentinel} className="flex h-20 items-center justify-center">
            {loadingMore && <span className="text-xs text-subtle">Loading more…</span>}
            {!page?.hasNextPage && all.length > 0 && (
              <span className="text-[11px] uppercase tracking-wide text-meta">
                That is everything
              </span>
            )}
          </div>
        </section>
      </div>

      {about && <div className="container-main mt-6 lg:mt-10">{about}</div>}

      {/* ============================== MOBILE ACTION BAR ==============================
          Pinned to the viewport for the whole page, as CaratLane's is -- it is the only way to
          reach sort and filter once the shopper is fifty products deep, so it must not scroll
          away with the grid. The page's own bottom padding keeps the last row clear of it. */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-stretch bg-ink text-white lg:hidden">
        {/* Categories opens the header's menu rather than a second copy of it -- same list, one
            place to maintain, and the shopper gets the full navigation they already know. */}
        <BarButton
          icon={LayoutGrid}
          label="Categories"
          onClick={() => {
            promo("Categories");
            window.dispatchEvent(new Event(OPEN_MOBILE_MENU));
          }}
        />
        <BarButton
          icon={ListFilter}
          label="Sort"
          onClick={() => {
            promo("Sort");
            setSheet("sort");
          }}
        />
        <BarButton
          icon={SlidersHorizontal}
          label="Filter"
          badge={appliedCount}
          onClick={() => {
            promo("Filter");
            setSheet("filter");
          }}
        />
      </div>

      {/* ================================ MOBILE SHEETS ================================ */}

      <BottomSheet open={sheet === "sort"} onClose={() => setSheet(null)} title="Sort by">
        <ul>
          {sorts.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                onClick={() => {
                  setSort(option.value);
                  setSheet(null);
                }}
                className={`flex w-full cursor-pointer items-center justify-between py-3.5 text-left text-sm ${
                  sort === option.value ? "text-action-ink" : "text-ink"
                }`}
              >
                {option.label}
                {sort === option.value && <Check size={16} strokeWidth={1.75} />}
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>

      {/* Group rail on the left, that group's values on the right -- CaratLane's arrangement, and
          theirs. It is what keeps ten facets reachable without a page of scrolling. */}
      <BottomSheet
        open={sheet === "filter"}
        onClose={() => setSheet(null)}
        title="Filters"
        full
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={clearAll}
              className="cursor-pointer border border-line-strong py-3 text-xs uppercase tracking-wide text-ink"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="cursor-pointer bg-action py-3 text-xs uppercase tracking-wide text-on-action"
            >
              Show {count} {count === 1 ? "result" : "results"}
            </button>
          </div>
        }
      >
        {facets.length === 0 ? (
          <p className="py-6 text-sm text-subtle">No filters here yet.</p>
        ) : (
          <div className="-mx-5 flex h-full">
            <ul className="w-2/5 shrink-0 overflow-y-auto border-r border-line bg-paper">
              {facets.map((facet) => {
                const active = mobileFacet === facet.id;
                const chosen =
                  facet.type === "PRICE_RANGE"
                    ? Number(priceApplied)
                    : facet.values.filter((v) => isChecked(facet.id, v.label)).length;
                return (
                  <li key={facet.id}>
                    <button
                      type="button"
                      onClick={() => setMobileFacet(facet.id)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-1 px-5 py-3.5 text-left text-sm ${
                        active
                          ? "border-l-2 border-action bg-surface pl-[18px] text-ink"
                          : "text-subtle"
                      }`}
                    >
                      {facetName(facet)}
                      {chosen > 0 && (
                        <span className="num flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] text-white">
                          {chosen}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="flex-1 overflow-y-auto px-5 py-2">
              {facets
                .filter((facet) => facet.id === mobileFacet)
                .map((facet) =>
                  facet.type === "PRICE_RANGE" ? (
                    <div key={facet.id} className="py-4">
                      <PriceFacet
                        facet={facet}
                        min={priceMin}
                        max={priceMax}
                        per={per}
                        onCommit={setPrice}
                      />
                    </div>
                  ) : facet.kind === "colour" ? (
                    <div key={facet.id} className="py-3">
                      <ColourGrid
                        values={facet.values}
                        columns={3}
                        isChecked={(label) => isChecked(facet.id, label)}
                        onToggle={(label) => toggleValue(facet.id, label)}
                      />
                    </div>
                  ) : (
                    <ul key={facet.id} className="space-y-1">
                      {facet.values.map((value) => (
                        <li key={value.id} className="py-2">
                          <Checkbox
                            checked={isChecked(facet.id, value.label)}
                            onChange={() => toggleValue(facet.id, value.label)}
                            label={value.display ?? value.label}
                            count={value.count}
                          />
                        </li>
                      ))}
                    </ul>
                  ),
                )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

/* -------------------------------------------------------------------------- pieces */

function BarButton({ icon: Icon, label, badge = 0, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-1 cursor-pointer items-center justify-center gap-2 border-l border-white/15 py-3.5 text-xs uppercase tracking-wide first:border-l-0"
    >
      <Icon size={15} strokeWidth={1.5} />
      {label}
      {badge > 0 && (
        <span className="num flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-[10px] text-on-action">
          {badge}
        </span>
      )}
    </button>
  );
}

function Checkbox({ checked, onChange, label, count }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      {/* peer/peer-focus-visible: the real input is sr-only, so without this the painted box
          shows nothing when the checkbox is focused from the keyboard. */}
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border peer-focus-visible:ring-2 peer-focus-visible:ring-action ${
          checked ? "border-action bg-action" : "border-line-strong bg-surface"
        }`}
      >
        {checked && <Check size={11} strokeWidth={3} className="text-on-action" />}
      </span>
      <span className={checked ? "text-ink" : "text-subtle"}>{label}</span>
      <span className="num ml-auto text-[11px] text-meta">{count}</span>
    </label>
  );
}

/**
 * Colour as swatches: a dot per family, name and count under it. Colour is the one facet people
 * pick by eye -- reading "Beige / Brown / Grey" down a list of twenty words is slower than seeing
 * them. Same toggle and same URL params as the checkbox list; only the drawing differs.
 */
function ColourGrid({ values, isChecked, onToggle, columns = 4 }) {
  return (
    <ul className={`grid gap-x-1 gap-y-3 ${columns === 3 ? "grid-cols-3" : "grid-cols-4"}`}>
      {values.map((value) => {
        const on = isChecked(value.label);
        return (
          <li key={value.id}>
            <button
              type="button"
              onClick={() => onToggle(value.label)}
              aria-pressed={on}
              aria-label={`${value.label}, ${value.count} products`}
              className="group flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-sm py-1 text-center focus-visible:outline-2 focus-visible:outline-action"
            >
              <span
                className={`relative grid place-items-center rounded-full ring-offset-2 ring-offset-background transition-shadow ${
                  on ? "ring-2 ring-ink" : "group-hover:ring-1 group-hover:ring-line-strong"
                }`}
              >
                <Dot swatch={value.swatch} size="h-7 w-7" />
                {on && (
                  <Check
                    size={13}
                    strokeWidth={3}
                    className={`absolute ${isLight(value.swatch) ? "text-ink" : "text-white"}`}
                  />
                )}
              </span>
              <span
                className={`text-[11px] leading-tight ${on ? "font-medium text-ink" : "text-subtle"}`}
              >
                {value.label}
              </span>
              <span className="num -mt-1 text-[10px] text-meta">{value.count}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A colour dot. Unknown colours (swatch null) get a hatched neutral rather than a guessed hue. */
function Dot({ swatch, size }) {
  return (
    <span
      aria-hidden
      className={`block shrink-0 rounded-full border border-black/10 ${size}`}
      style={{
        background: swatch ?? "repeating-linear-gradient(45deg, #e6e1d9 0 3px, #faf8f5 3px 6px)",
      }}
    />
  );
}

/** Whether a check mark on this swatch needs dark ink rather than white. */
function isLight(swatch) {
  if (!swatch || !swatch.startsWith("#")) return true;
  const n = parseInt(swatch.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 160;
}

function Chip({ children, onRemove }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="flex cursor-pointer items-center gap-1.5 border border-line-strong bg-surface px-2.5 py-1 text-xs text-ink"
    >
      {children}
      <X size={12} strokeWidth={1.75} className="text-subtle" />
    </button>
  );
}

/** useSyncExternalStore's subscribe for a value that never changes after mount. */
function noop() {
  return () => {};
}

/**
 * Price: a slider for a rough range, and two boxes for an exact one -- on a ₹0–₹14,000 track one
 * pixel is ~₹60, so "under ₹3,000" was not reachable by drag alone.
 *
 * Both commit, never stream: the slider on release, the boxes on Enter or leaving the field. Every
 * change is a navigation, and pushing one per pixel of thumb travel would queue a request per frame.
 *
 * `per` names the price this filters ("sheet") when the cards show ₹/sq ft instead -- see
 * priceFilter.js for why it cannot simply filter per sq ft.
 */
function PriceFacet({ facet, min, max, per, onCommit }) {
  const bounds = { min: Math.floor(facet.min), max: Math.ceil(facet.max) };
  const [range, setRange] = useState([min ?? bounds.min, max ?? bounds.max]);
  const [typed, setTyped] = useState(null);

  useEffect(() => {
    setRange([min ?? bounds.min, max ?? bounds.max]);
    setTyped(null);
  }, [min, max, bounds.min, bounds.max]);

  // While a box is being typed in, it shows the raw text; otherwise the slider's value.
  const shown = typed ?? range.map(String);

  const commitTyped = () => {
    if (!typed) return;
    const [lo, hi] = cleanRange(typed[0], typed[1], bounds);
    setTyped(null);
    const next = [lo ?? bounds.min, hi ?? bounds.max];
    if (next[0] === range[0] && next[1] === range[1]) return;
    setRange(next);
    onCommit(next, bounds);
  };

  const box = (i, label) => (
    <label className="flex flex-1 items-center gap-1 rounded-sm border border-line bg-surface px-2.5 py-2 focus-within:border-ink">
      <span className="text-xs text-subtle">₹</span>
      <input
        type="text"
        inputMode="numeric"
        aria-label={`${label} price${per ? ` per ${per}` : ""}`}
        value={shown[i]}
        onChange={(e) => {
          const next = [...shown];
          next[i] = e.target.value.replace(/[^\d]/g, "");
          setTyped(next);
        }}
        onBlur={commitTyped}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="num w-full min-w-0 bg-transparent text-sm text-ink outline-none"
      />
    </label>
  );

  return (
    <div className="space-y-4 px-1">
      <Slider
        min={bounds.min}
        max={bounds.max}
        step={priceStep(bounds.min, bounds.max)}
        value={range}
        onValueChange={(next) => {
          setTyped(null);
          setRange(next);
        }}
        onValueCommit={(next) => onCommit(next, bounds)}
      />
      <div className="flex items-center gap-2">
        {box(0, "Minimum")}
        <span className="text-xs text-subtle">to</span>
        {box(1, "Maximum")}
      </div>
      {per && (
        <p className="text-[11px] leading-snug text-subtle">
          Price of one {per}. Product cards show the price per sq ft.
        </p>
      )}
    </div>
  );
}

/** One bottom sheet, three uses. radix is already carried for the mobile menu and category sheet. */
function BottomSheet({ open, onClose, title, children, footer, full = false }) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        showCloseButton={false}
        className={`gap-0 p-0 ${full ? "h-[85dvh]" : "max-h-[80dvh]"}`}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <SheetTitle className="font-display text-base tracking-[-0.02em]">{title}</SheetTitle>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 cursor-pointer p-1 text-subtle hover:text-ink"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">{children}</div>

        {footer && (
          <div className="border-t border-line px-5 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            {footer}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
