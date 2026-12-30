/**
 * The page paths /api/revalidate may refresh: one product, collection, guide or information page at
 * a time, plus the homepage and the guides list. Never a pattern or a layout -- "/" here is the
 * homepage alone, and there is no value that refreshes the whole shop.
 *
 * No "@/" imports: plain `node --test` runs this file's test.
 */
const PAGE = /^\/(?:products|collections|blog|pages)\/[a-z0-9][a-z0-9_-]{0,254}$/;

export const canRevalidatePath = (path) =>
  typeof path === "string" && (path === "/" || path === "/blog" || PAGE.test(path));
