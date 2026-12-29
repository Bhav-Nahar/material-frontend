import Link from "next/link";
import { notFound } from "next/navigation";

import { getProduct, getRelated, variantPath, wholeRows } from "@/lib/product";
import { getReviews } from "@/lib/reviews";
import { getOffers, offersForProduct } from "@/lib/offers";
import ProductCard from "@/components/product/ProductCard";
import ProductReviews from "@/components/product/ProductReviews";
import RecentlyViewed from "@/components/product/RecentlyViewed";
import HomeFaqs from "@/components/home/HomeFaqs";
import OurWork from "@/components/home/OurWork";
import ShopByType from "@/components/home/ShopByType";
import WhyMaterial from "@/components/home/WhyMaterial";
import ProductPage from "./ProductPage";

/**
 * The product page (PDP).
 *
 * Renders on the server. ONE Shopify request for the product, one for the rail beneath it, both
 * cached for the page's revalidate window. The browser fetches nothing on load.
 *
 * The jewelry build's equivalent ships a 3,824-line client component that, per view, calls its
 * backend for variant pricing, Shopify again for reviews, a third service for coupons, and a fourth
 * for store stock -- before the shopper has touched anything.
 */
export const revalidate = 86400;

/**
 * Pre-render the 50 best sellers at build time. Without this every PDP view is a function
 * invocation; with it the pages people actually visit are ISR-cached HTML served off the CDN.
 * Handles outside this list still render on demand (dynamicParams defaults to true) and are
 * cached from their first hit.
 */
export async function generateStaticParams() {
  const { storefront } = await import("@/lib/products");
  const data = await storefront(
    "topProductHandles",
    `query TopProducts { products(first: 50, sortKey: BEST_SELLING) { nodes { handle } } }`,
  );
  return (data?.products?.nodes || []).map(({ handle }) => ({ handle }));
}

export async function generateMetadata({ params }) {
  const { handle } = await params;
  const product = await getProduct(handle);
  if (!product) return {};

  const description = product.seo?.description || product.description.slice(0, 160);
  const cheapest = product.variants.reduce(
    (low, v) => (v.price < low.price ? v : low),
    product.variants[0],
  );

  return {
    title: product.seo?.title || `${product.title} | Texture House`,
    description,
    alternates: { canonical: `/products/${handle}` },
    openGraph: {
      title: product.seo?.title || product.title,
      description,
      images: product.media[0] ? [product.media[0].url] : [],
      type: "website",
    },
    // Shopify prices in paise-free decimals; Google wants the pack price, which is what is charged.
    other: cheapest ? { "product:price:amount": String(cheapest.price) } : undefined,
  };
}

export default async function Page({ params }) {
  const { handle } = await params;
  const product = await getProduct(handle);
  if (!product) notFound();

  // All three go out together rather than one waiting on another. getReviews and getOffers never
  // throw (see lib/reviews.js, lib/offers.js), so a Promise.all here cannot take the page down.
  // Offers are read here, on the server, so they arrive in the HTML: no client fetch, no jump.
  const [related, reviews, allOffers] = await Promise.all([
    getRelated(product.collection?.handle, product.handle),
    getReviews(product.id),
    getOffers(),
  ]);
  const offers = offersForProduct(allOffers, product);

  return (
    <>
      {/* Product and BreadcrumbList, from the same data the page renders -- not a second,
          hand-maintained copy. That build keeps its schema in lib/seo.js, where the offer price
          is read off a field the PDP no longer uses. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema(product, reviews)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema(product)) }}
      />

      <div className="container-main">
        {/* Tighter on a phone: 12px of air above and below an 11px caption is most of a line of
            text spent on a row nobody came for, and it pushes the photograph down the fold. The
            desktop value stands -- there the crumb sits in a wide, calm header band. */}
        <nav aria-label="Breadcrumb" className="flex items-center py-1.5 text-[11px] text-subtle lg:py-3">
          <Link href="/" className="shrink-0 underline-offset-4 hover:underline">
            Home
          </Link>
          {product.collection && (
            <>
              <span className="shrink-0 px-1.5 text-meta">/</span>
              <Link
                href={`/collections/${product.collection.handle}`}
                className="shrink-0 underline-offset-4 hover:underline"
              >
                {product.collection.title}
              </Link>
            </>
          )}
          <span className="shrink-0 px-1.5 text-meta">/</span>
          {/* Truncated on ONE line, as Material Depot's is -- these titles run past twenty words.
              `truncate`, not `line-clamp-1`: line-clamp sets display:-webkit-box, which would override
              the block layout truncation needs. The fx-max-everything fixture is what showed it.

              A FLEX ROW rather than the inline run this used to be, with the crumbs pinned by
              `shrink-0` and only the title allowed to give: a `max-w-[55vw]` title was still an
              inline box that could not fit beside "Home / Tiles /" on a 390px phone, so it wrapped
              anyway and the crumb stood 47px tall -- two lines of chrome above the photograph. As a
              flex item the title takes whatever width is left and truncates into it, at any screen
              size, so no max width has to be guessed. `min-w-0` is what lets it shrink past its own
              text: a flex item's `min-width: auto` would otherwise refuse. */}
          <span className="min-w-0 truncate text-ink">{product.title}</span>
        </nav>
      </div>

      <ProductPage product={product} reviews={reviews} offers={offers} />

      {/* FLUSH against the detail panels above it -- no margin. The panels end without a bottom rule
          (see last:border-b-0 in ProductDetails) and this strip carries its own border-t, so the two
          meet on ONE hairline and the strip reads as the list's closing edge. It follows the panels in
          normal flow, so opening one simply pushes the strip down; nothing here is pinned or measured. */}
      <WhyMaterial />

      {/* BEFORE the rails, after the promises strip. Reviews are the last thing read while the buy
          decision is still open -- once a shopper is into "more from this range" they have stopped
          evaluating THIS tile and started browsing, so a reviews block below the rails is only
          found by the people who no longer need it.

          It goes UNDER the strip rather than above it because the strip's border-y is what closes
          the detail panels above it (see the note on last:border-b-0 in ProductDetails); anything
          inserted between the two leaves that list ending on nothing. */}
      <ProductReviews summary={reviews} product={product} />

      {/* A GRID, NOT A RAIL (user, 2026-09-05). This was a Swiper like the other three, and the
          argument against it is the shopper's own gesture: they arrive here scrolling DOWN, and a
          horizontal rail asks them to change axis to see anything past the second card. Everything
          off the right edge is behind a gesture nobody makes, on the one block whose job is to give
          a page that did not convert somewhere else to go. Stacked rows are read by the scroll that
          is already happening.

          grid-products is the same 2/3/4-column track the collection and search results use, so a
          shopper who lands here from either sees the same shelf laid out the same way -- and it is
          already written, which is why there is no new layout here.

          FOUR COLUMNS on desktop and up to SIXTEEN cards -- four full rows (user, 2026-09-05).
          Explicit tracks rather than grid-products, which is 3-up at lg and would have to change
          under the collection and search grids too to get a fourth column here.

          The count is trimmed to whole rows by wholeRows: a shelf ending in three cards under a row
          of four leaves a card-and-a-half of blank paper at the very bottom of the page. It never
          trims to nothing -- a collection of three still shows its three, see the note there.

          `list` still says "rail:related" on purpose -- it is an analytics series with history
          behind it, and renaming it to match the markup would split the funnel in two. */}
      {related.length > 0 && (
        <section className="container-main mt-6 lg:mt-10">
          <h2 className="font-display text-lg tracking-[-0.02em] lg:text-xl">
            More from {product.collection?.title ?? product.category}
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 lg:gap-x-6">
            {wholeRows(related, 4, 16).map((p, i) => (
              <ProductCard key={p.handle} product={p} list="rail:related" index={i} />
            ))}
          </div>
        </section>
      )}

      {/* Real installs, after the alternatives: how laminate looks once it is in a room. The same
          block as the homepage, and absent until a project is published. */}
      <OurWork className="mt-6 lg:mt-10" />

      {/* The customer's own research trail -- for tiles, the shelf they actually come back to.
          Renders nothing on a first visit. */}
      <RecentlyViewed product={product} />

      {/* EXPLORE OUR RANGE.
          This is what makes the page not end in a wall. The rail above it is conditional and today
          it renders NOTHING -- `tiles` holds exactly one product, so `getRelated` excludes the one
          being viewed and returns an empty array -- and recently-viewed is empty on a first visit.
          So the PDP's entire below-the-fold was: promises strip, then the footer.

          The honest fix is NAVIGATION, not invented products: the same category block the homepage
          runs, under a heading that suits a product page. It cannot be empty (the categories are
          static) and it cannot lie (nothing here claims a product exists). When the catalogue grows,
          the rail above starts filling and this becomes the second way out rather than the only one. */}
      <div className="mt-6 lg:mt-10">
        <ShopByType title="Explore our range" />
      </div>

      {/* The questions a tile buyer asks before paying -- quantities, freight, breakage, returns.
          The SAME list as the homepage: they are the same questions, and a second hand-maintained
          copy would be the one that goes stale. Zero JavaScript (<details>), so a long PDP pays
          nothing for it. */}
      <div className="mt-6 lg:mt-10">
        <HomeFaqs />
      </div>

      {/* NOTE: HelpMeChoose is deliberately NOT here, though it is on the homepage.
          ProductHelp (inside ProductPage, under the specs) now does this job better on a product
          page: it asks about THIS tile and prints the phone number, where the band asks the generic
          "tell us about your space" question that suits someone still browsing. Between the sample
          row, the buy bar's icon, the FAQ's ask-us link and ProductHelp there were already four ways
          to start the same WhatsApp conversation; a fifth is not a funnel, it is noise. */}

      {/* End-of-page clearance. Taller on a phone than a desktop because the pinned buy bar is only
          there below lg, and this is what stops it covering the last section -- the job ProductPage's
          own pb-24 used to do from the middle of the page. */}
      <div className="h-28 lg:h-24" />
    </>
  );
}

/* ---------------------------------------------------------------------- schema */

function productSchema(product, reviews) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description,
    image: product.media.map((m) => m.url),
    sku: product.variants[0]?.sku ?? undefined,
    brand: product.vendor ? { "@type": "Brand", name: product.vendor } : undefined,
    category: product.category ?? undefined,
    // The stars in Google's result, from the SAME summary the page prints -- not a second count
    // maintained here. Omitted entirely when there are none: an aggregateRating with a zero count
    // is a structured-data error, and Google treats an invented one as spam.
    aggregateRating:
      reviews?.count > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: reviews.average,
            reviewCount: reviews.count,
            bestRating: 5,
            worstRating: 1,
          }
        : undefined,
    // One offer per variant, priced by the PACK -- that is what Shopify charges. Publishing the
    // per-sq-ft rate here would put a price in Google that no checkout will ever match.
    offers: product.variants.map((v) => ({
      "@type": "Offer",
      sku: v.sku ?? undefined,
      name: v.title,
      price: v.price,
      priceCurrency: "INR",
      availability: v.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/BackOrder",
      // Each offer's own ?variant= link: Google Merchant Center lists every variant as a separate
      // product and matches its feed link to the offer with the same url.
      url: `${site}${variantPath(product, v)}`,
    })),
  };
}

function breadcrumbSchema(product) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const trail = [
    { name: "Home", url: `${site}/` },
    product.collection && {
      name: product.collection.title,
      url: `${site}/collections/${product.collection.handle}`,
    },
    { name: product.title, url: `${site}/products/${product.handle}` },
  ].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
