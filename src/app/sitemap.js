import { storefront } from '@/lib/products';
import { BLOG_HANDLE } from '@/lib/blog';
import { getProjects } from '@/lib/projects';

/**
 * The list of URLs we are asking to be indexed.
 *
 * ONE Storefront request for the whole catalogue, not four. Products, collections, policy pages and
 * guides are all reachable from the same GraphQL root, so asking for them separately would cost
 * four round trips to build one file. `updatedAt` comes back on the same nodes, which is the point
 * of reading them from Shopify at all -- a sitemap with no lastmod tells a crawler nothing it
 * couldn't guess, and a lastmod invented at build time ("now") is a lie that trains crawlers to
 * ignore the field.
 *
 * WHAT IS DELIBERATELY ABSENT: /account/*, /checkout/*, /login and /api/*. They are behind a login,
 * personal, or not pages at all -- and robots.js disallows the same set. Listing a URL in the
 * sitemap while disallowing it in robots.txt is the single most common way to earn a Search Console
 * warning, so those two files have to agree; if you add a private route, edit both.
 *
 * WHY NO priority/changeFrequency. Google has said since 2023 that it ignores both. They exist in
 * the protocol, cost a line each to invent, and would be maintained forever for no reader.
 *
 * PRODUCTS ARE PAGED. The store has ~840 and one Storefront page is 250, so the first request
 * carries everything else plus the first 250 products, and a cursor loop fetches the rest. (It used
 * to stop at 250 -- two thirds of the catalogue was missing from the sitemap.)
 *
 * IMAGES: each product lists up to 5 of its photos (an image sitemap), which is how Google Images
 * finds laminate swatches rather than waiting to stumble on them.
 *
 * LEFT OUT: collections with no products (tiles, wallpaper, stone and Shopify's own `frontpage`
 * render an empty grid -- thin pages Google marks "Crawled, not indexed"), and Shopify pages that
 * a static route already covers (`faqs`), which would otherwise be listed twice.
 */

const PRODUCT_FIELDS = `
  pageInfo { hasNextPage endCursor }
  nodes { handle updatedAt images(first: 5) { nodes { url } } }
`;

const SITEMAP_QUERY = `
  query Sitemap($blog: String!) {
    # No query: filter -- "published_status" is an Admin-API-only field; the Storefront API already
    # returns only what is published to this channel.
    products(first: 250) { ${PRODUCT_FIELDS} }
    collections(first: 250) {
      nodes { handle updatedAt products(first: 1) { nodes { id } } }
    }
    pages(first: 50) {
      nodes { handle updatedAt }
    }
    blog(handle: $blog) {
      articles(first: 100, sortKey: PUBLISHED_AT, reverse: true) {
        nodes { handle publishedAt }
      }
    }
  }
`;

const MORE_PRODUCTS_QUERY = `
  query SitemapProducts($after: String!) {
    products(first: 250, after: $after) { ${PRODUCT_FIELDS} }
  }
`;

/** Hard stop for the cursor loop: 40 x 250 = 10,000 products, far under the 50,000-URL limit. */
const MAX_PRODUCT_PAGES = 40;

/**
 * An hour. The sitemap is rebuilt from Shopify on request, so this is only how long a copy is
 * served before the next rebuild -- a product added in Shopify reaches the sitemap within an hour
 * or two (stale-while-revalidate: the first fetch after expiry still gets the old copy). The pages
 * it lists are safe to point at that soon: product and collection pages render on demand for any
 * published handle. Cost: ~5 Storefront requests an hour (one per 250 products).
 *
 * Written out as a literal below in `export const revalidate` as well as being held here: Next
 * parses segment config exports STATICALLY, so `export const revalidate = REVALIDATE` fails the
 * build with "Invalid segment configuration export" even though the value is a constant. The two
 * have to be kept the same by hand; there is no way to reference one from the other.
 */
const REVALIDATE = 3600;
export const revalidate = 3600;

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

/**
 * Routes that exist in the file tree rather than in Shopify. Hand-listed because there are five of
 * them and Next gives no API to enumerate its own static routes -- a directory walk would be more
 * code than the list it replaces, and would happily index /login.
 *
 * /pages/faqs is here and NOT covered by the pages(first: 50) block: it is its own route file that
 * reads a Shopify page and reshapes it into an FAQ, so Shopify's own handle for it would 404.
 */
const STATIC_ROUTES = ['/', '/pages/faqs', '/pages/about', '/pages/careers'];

/** Shopify's built-in homepage collection: not a page anyone browses. */
const HIDDEN_COLLECTIONS = new Set(['frontpage']);

/** Shopify timestamps are ISO strings; Next wants something Date-shaped, and tolerates a bad one badly. */
function lastModified(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : new Date();
}

function entries(nodes, prefix, stamp = 'updatedAt') {
  return (
    (nodes ?? [])
      // fx-* are the test fixtures scripts/create-test-product.mjs seeds. They are live on the
      // channel (so the Storefront API returns them) but must not be handed to Google.
      // ponytail: unpublish them from the Online Store channel and this filter can go.
      .filter((node) => !node.handle.startsWith('fx-'))
      .map((node) => {
        const images = (node.images?.nodes ?? []).map((image) => image.url).filter(Boolean);
        return {
          url: `${SITE}${prefix}/${node.handle}`,
          lastModified: lastModified(node[stamp]),
          ...(images.length ? { images } : {}),
        };
      })
  );
}

/** Every published product: the first page came with the main query, the rest by cursor. */
async function allProducts(first) {
  const nodes = [...(first?.nodes ?? [])];
  let pageInfo = first?.pageInfo;
  for (let i = 0; pageInfo?.hasNextPage && i < MAX_PRODUCT_PAGES; i++) {
    const data = await storefront('sitemap-products', MORE_PRODUCTS_QUERY, { after: pageInfo.endCursor }, REVALIDATE);
    // A failed page ends the loop: a sitemap missing some products beats a 500.
    if (!data?.products) break;
    nodes.push(...data.products.nodes);
    pageInfo = data.products.pageInfo;
  }
  return nodes;
}

export default async function sitemap() {
  const data = await storefront('sitemap', SITEMAP_QUERY, { blog: BLOG_HANDLE }, REVALIDATE);

  // storefront() returns null on any failure. A sitemap listing only the static routes is a worse
  // sitemap; one that throws is a 500 on a URL Google polls daily, which is worse still.
  const products = await allProducts(data?.products);
  const collections = (data?.collections?.nodes ?? []).filter(
    (c) => !HIDDEN_COLLECTIONS.has(c.handle) && c.products?.nodes?.length > 0,
  );
  const pages = (data?.pages?.nodes ?? []).filter((p) => !STATIC_ROUTES.includes(`/pages/${p.handle}`));
  // /blog only once something is published: with no articles the page 404s (see blog/page.js),
  // and a sitemap that sends Google to a 404 is a crawl error on every fetch.
  const articles = data?.blog?.articles?.nodes ?? [];
  const routes = articles.length ? [...STATIC_ROUTES, '/blog'] : STATIC_ROUTES;

  // The home page changes when the catalogue does, so its lastmod is the newest product's -- not
  // "now", which would tell Google it changed on every fetch.
  const projects = await getProjects();

  const newest = products.reduce((max, p) => (p.updatedAt > max ? p.updatedAt : max), '');

  return [
    ...routes.map((path) => ({
      url: `${SITE}${path}`,
      lastModified: path === '/' && newest ? lastModified(newest) : new Date(),
    })),
    ...entries(collections, '/collections'),
    ...entries(products, '/products'),
    ...entries(pages, '/pages'),
    ...entries(articles, '/blog', 'publishedAt'),
    // /our-work only once a project is live (the page is an empty "on their way" note until then).
    // Its images are the project photos, so they can show up in Google Images.
    ...(projects.length
      ? [{
          url: `${SITE}/our-work`,
          lastModified: lastModified(projects.reduce((max, p) => (p.updatedAt > max ? p.updatedAt : max), '')),
          images: projects.flatMap((p) => p.photos.map((ph) => ph.url)).slice(0, 1000),
        }]
      : []),
  ];
}
