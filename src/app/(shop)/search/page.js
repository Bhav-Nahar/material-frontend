import Link from "next/link";
import { BookOpen, FileText, SearchX } from "lucide-react";

import CollectionPage from "../collections/[handle]/CollectionPage";
import PhotoQuery from "@/components/search/PhotoQuery";
import SearchHelp from "@/components/search/SearchHelp";
import VisualSearchButton from "@/components/search/VisualSearchButton";
import { getPhotoSearch, getSearch, toSearch } from "@/lib/collection";
import { predictiveSearch } from "@/lib/products";
import { SEARCH_SORTS } from "@/lib/sorts";

/** Photo results sort by the match by default; the price sorts stay. */
const PHOTO_SORTS = SEARCH_SORTS.map((s) => (s.value === "relevance" ? { ...s, label: "Best match" } : s));

/**
 * Full search results — the page Enter and "View All Results" land on.
 *
 * Rendered BY CollectionPage (2026-10-19), so search has the collection page's filters, sort,
 * chips, mobile Filter/Sort bar, counts and scroll-to-load rather than a thinner copy of them.
 * getSearch is Shopify's full search() -- every match, not predictive search's 10 -- reading the
 * same filter params from the URL; `q` rides along with them.
 *
 * Collections and guides still come from predictiveSearch: there are only ever a few, and it is
 * the call that returns them. Collections sit above the grid (a shopper typing "marble" most wants
 * the marble shelf); guides below it.
 */

export const revalidate = 300;

/**
 * Under this many results the "can't find it?" nudge goes ABOVE the grid -- a short list is the
 * likeliest to be not-quite-it. At or over it, it waits inside the grid after the fourth row.
 */
const FEW_RESULTS = 8;

export async function generateMetadata({ searchParams }) {
  const { q = "", photo } = await searchParams;
  return {
    title: photo ? "Search by photo — Texture House" : q ? `Search: ${q} — Texture House` : "Search — Texture House",
    // Search results are for the searcher, not the index.
    robots: { index: false },
  };
}

export default async function SearchPage({ searchParams }) {
  const params = await searchParams;
  if (params.photo) return <PhotoResults params={params} />;

  const query = String([].concat(params.q ?? "")[0]).trim();
  const search = toSearch(params);

  const [found, result] =
    query.length >= 2
      ? await Promise.all([predictiveSearch(query, 10), getSearch({ query, search })])
      : [null, null];

  const collections = found?.collections ?? [];
  const content = [
    ...(found?.articles ?? []).map((a) => ({ ...a, href: `/blog/${a.handle}`, kind: "Guide" })),
    ...(found?.pages ?? []).map((p) => ({ ...p, href: `/pages/${p.handle}`, kind: "Page" })),
  ];
  // Filters applied and nothing left is CollectionPage's own empty state ("Clear all filters").
  // No products for the TERM itself is this page's: suggest somewhere to go instead.
  const filtered = [...new URLSearchParams(search).keys()].some((k) => k !== "q");
  const nothing = !result || (result.products.length === 0 && !filtered);

  // Which nudge, by how the search went. Zero here means filters emptied a term that DID match --
  // CollectionPage's "Clear all filters" state, with the inline card underneath it.
  const total = result?.totalCount ?? result?.products.length ?? 0;
  const help = total > 0 && total < FEW_RESULTS ? "banner" : "inline";

  if (!query || (nothing && collections.length === 0 && content.length === 0)) {
    return <Empty query={query} />;
  }

  return (
    <>
      {nothing ? (
        <div className="container-main mt-6 lg:mt-8">
          <h1 className="font-display text-xl tracking-[-0.02em] text-ink lg:text-2xl">
            Results for <span className="text-action-ink">&ldquo;{query}&rdquo;</span>
          </h1>
          <CollectionLinks collections={collections} />
          <SearchHelp query={query} size="empty" className="mt-6" />
        </div>
      ) : (
        <CollectionPage
          key={query}
          title={`“${query}”`}
          crumb="Search"
          sort={result.sort}
          sorts={SEARCH_SORTS}
          products={result.products}
          facets={result.facets}
          pageInfo={result.pageInfo}
          totalCount={result.totalCount}
          apiPath="/api/search"
          list="search"
          intro={<CollectionLinks collections={collections} />}
          banner={help === "banner" && <SearchHelp query={query} size="banner" />}
          inlineHelp={help === "inline" && <SearchHelp query={query} size="inline" className="my-2" />}
        />
      )}

      {content.length > 0 && (
        <section className="container-main mt-10 pb-16">
          <h2 className="text-sm font-medium text-ink">Guides &amp; pages</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {content.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex items-center gap-2 text-sm text-subtle underline-offset-4 hover:text-ink hover:underline"
                >
                  {item.kind === "Guide" ? (
                    <BookOpen size={14} strokeWidth={1.6} className="shrink-0 text-meta" />
                  ) : (
                    <FileText size={14} strokeWidth={1.6} className="shrink-0 text-meta" />
                  )}
                  {item.title}
                  <span className="text-xs text-meta">{item.kind}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/**
 * Search by photo's results, through the SAME CollectionPage as a typed search: filters, counts,
 * sort, chips, the mobile Filter/Sort bar and the WhatsApp nudge all come with it.
 *
 * The matches are ranked in the browser (see VisualSearchDialog) and arrive as product codes,
 * best first: ?photo=ll0060,ll0016,… getPhotoSearch asks Shopify for exactly those products with
 * the shopper's filters, so Shopify still computes the facets and counts, over just these matches.
 */
async function PhotoResults({ params }) {
  const codes = String([].concat(params.photo)[0])
    .split(",")
    .filter((c) => /^[a-z]{1,4}\d{3,5}$/.test(c))
    .slice(0, 24);
  const photo = codes.join(",");
  const search = toSearch(params);
  const result = await getPhotoSearch({ codes, search });

  if (!result) {
    return (
      <main className="container-main mt-6 pb-16 lg:mt-8">
        <h1 className="font-display text-xl tracking-[-0.02em] text-ink lg:text-2xl">Search by photo</h1>
        <p className="mt-3 text-sm text-subtle">
          We couldn&rsquo;t load the matches.{" "}
          <VisualSearchButton label="Try another photo" className="text-action-ink underline underline-offset-4" />
        </p>
      </main>
    );
  }

  const { products } = result;
  const help = products.length > 0 && products.length < FEW_RESULTS ? "banner" : "inline";

  return (
    <CollectionPage
      key={photo}
      title={<PhotoTitle />}
      crumb="Search by photo"
      sort={result.sort}
      sorts={PHOTO_SORTS}
      products={products}
      facets={result.facets}
      pageInfo={result.pageInfo}
      totalCount={result.totalCount}
      apiPath="/api/search"
      list="search:photo"
      intro={<PhotoIntro />}
      banner={help === "banner" && <SearchHelp photo={photo} size="banner" />}
      inlineHelp={help === "inline" && <SearchHelp photo={photo} size="inline" className="my-2" />}
    />
  );
}

/* Passed to CollectionPage (a client component) as single component elements: raw multi-child
   markup in a server-to-client prop arrives as an unkeyed list and React warns about keys. */
function PhotoTitle() {
  return (
    <span className="inline-flex items-center gap-3">
      <PhotoQuery />
      Closest matches
    </span>
  );
}

function PhotoIntro() {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-xs text-subtle">
      Matched to your photo, best first ·
      <VisualSearchButton label="Try another photo" className="text-action-ink underline underline-offset-4" />
    </p>
  );
}

function CollectionLinks({ collections }) {
  if (collections.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-2">
      {collections.map((c) => (
        <li key={c.handle}>
          <Link
            href={`/collections/${c.handle}`}
            className="block border border-line-strong bg-surface px-4 py-2 text-sm text-ink transition-colors hover:border-ink"
          >
            {c.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A dead end after typing is where a search session becomes a bounce -- always offer a way on. */
function Empty({ query }) {
  return (
    <main className="container-main mt-6 pb-16 lg:mt-8 lg:pb-24">
      <h1 className="font-display text-xl tracking-[-0.02em] text-ink lg:text-2xl">
        {query ? (
          <>
            Results for <span className="text-action-ink">&ldquo;{query}&rdquo;</span>
          </>
        ) : (
          "Search"
        )}
      </h1>
      {query && <SearchHelp query={query} size="empty" className="mt-6" />}
      {/* With a term, the charcoal card above already says "we couldn't find it" -- this block is
          only the way on: a tip and the main categories. */}
      <div
        className={`flex flex-col items-center text-center ${query ? "mt-8 py-4" : "mt-12 py-8"}`}
      >
        {!query && (
          <SearchX size={26} strokeWidth={1.25} className="text-line-strong" aria-hidden="true" />
        )}
        <p className={`text-sm text-subtle ${query ? "" : "mt-4"}`}>
          {query
            ? "Or try a material, a room, or a finish — or browse:"
            : "Type in the search box above to look across products, collections and guides."}
        </p>
        <ul className="mt-6 flex flex-wrap justify-center gap-2">
          {[
            { label: "All laminates", href: "/collections/laminates" },
            { label: "Solid colour", href: "/collections/solid-colour-laminates" },
            { label: "Acrylic", href: "/collections/acrylic-laminate" },
            { label: "Leather", href: "/collections/leather-laminates" },
            { label: "Fluted", href: "/collections/fluted-laminates" },
          ].map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                className="block border border-line-strong bg-surface px-4 py-2 text-sm text-ink transition-colors hover:border-ink"
              >
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
