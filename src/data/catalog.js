/**
 * Material's category imagery and menu content, in one place.
 *
 * The jewelry build scatters this across four files as hardcoded Shopify URLs pointing at its own
 * store (files/1/0739/8516/3482/...). Centralising it means there is exactly one place to check
 * that nothing references another brand's assets.
 */

const CDN = "https://cdn.shopify.com/s/files/1/0783/9472/0342/files";

/** Live categories. Keep in step with src/data/menu-data.json (npm run menu). */
// Laminates only for now (tiles and wallpaper are not sold yet). Add a line here when they are.
export const CATEGORIES = [
  { title: "Laminates", handle: "laminates", image: `${CDN}/Laminates.jpg` },
];

/**
 * Photos for the looks/patterns shown in the Shop by category sheet, keyed by the menu label.
 *
 * Nothing else in the project carries facet imagery -- menu-data.json has no icon or image
 * metafields on these items, and there are no products yet to borrow a featured image from. Upload
 * one photo per look and add it here; anything missing falls back to the parent category photo, so
 * a half-filled map renders rather than breaking.
 */
export const LOOK_IMAGES = {
  // Marble: `${CDN}/look-marble.png`,
  // Cement: `${CDN}/look-cement.png`,
  // "Wood-look": `${CDN}/look-wood.png`,
  // Terrazzo: `${CDN}/look-terrazzo.png`,
  // Zellige: `${CDN}/look-zellige.png`,
  // Woodgrain: `${CDN}/look-woodgrain.png`,
  // "Solid colour": `${CDN}/look-solid.png`,
  // Fluted: `${CDN}/look-fluted.png`,
  // "Stone-look": `${CDN}/look-stone.png`,
  // "Plain and textured": `${CDN}/pattern-plain.png`,
  // Floral: `${CDN}/pattern-floral.png`,
  // Geometric: `${CDN}/pattern-geometric.png`,
  // Mural: `${CDN}/pattern-mural.png`,
};

/**
 * The laminate range, in display order -- the ONE list the Shop by type grid, the search popup's
 * category row and the Top selling shelf's tabs all read, so they cannot disagree.
 *
 * `image` is a fallback only: Shop by type prefers the collection's own image in Shopify, then its
 * best seller's photo, then this. The fallbacks are each collection's first product photo as of
 * 2026-12-01 (no collection carries an image yet). Upload a collection image in Shopify and it
 * wins with no code change.
 *
 * `blurb` is merchandising copy, drafted from the product data -- edit freely. A type with
 * `links` covers several thin collections in one card (11, 11 and 6 products at launch).
 *
 * `photo` says which shot stands for the type, matched on alt text; the default is the studio shot.
 * `filter` makes a type out of part of a collection: Storefront ProductFilter syntax for its count,
 * price and photo, with `query` as the same filter on the collection page's URL.
 */
export const LAMINATE_TYPES = [
  {
    title: "Solid Colour", handle: "solid-colour-laminates",
    blurb: "Flat, even colour in matte and gloss",
    image: `${CDN}/studio_77e826f1-3b64-414f-94a0-6ba01eec5e67.jpg?v=1793381217`,
  },
  {
    title: "Acrylic", handle: "acrylic-laminate",
    blurb: "Deep, glassy shine for shutters and wardrobes",
    image: `${CDN}/studio_bd66b31a-a463-48d9-bb19-bbf25152c1e8.jpg?v=1795672883`,
  },
  {
    title: "Polymer", handle: "polymer-laminates",
    blurb: "Wood-grain and veneer textures",
    image: `${CDN}/in-hand_1bfd807b-bf88-464f-8bb1-edf093402b60.jpg?v=1795119714`,
  },
  {
    title: "Leather", handle: "leather-laminates",
    blurb: "Embossed leather grain, soft matte feel",
    image: `${CDN}/hand_25956900-287c-4c81-bcaf-53077d3365ee.jpg?v=1793651077`,
  },
  {
    title: "ASA", handle: "asa-laminates",
    blurb: "Matt, metallic and textured surfaces",
    image: `${CDN}/hand_04b44d82-567e-4e07-918c-97d5693afb39.jpg?v=1794913354`,
  },
  {
    title: "Digital Print", handle: "digital-laminates",
    blurb: "Printed art and pattern designs",
    image: `${CDN}/studio_87b16317-b04f-4105-9fbf-32ef9e86ebfb.jpg?v=1795771774`,
  },
  {
    title: "Fluted, Linen & Fabric", handle: "fluted-laminates",
    blurb: "Small-batch textured finishes",
    image: `${CDN}/studio_8491babb-49d4-476b-aef7-248666c4fcef.jpg?v=1796321502`,
    links: [
      ["Fluted", "fluted-laminates"],
      ["Linen", "linen-laminates"],
      ["Fabric", "fabric-laminates"],
    ],
  },
  {
    // No studio shots: a louver's "main photo" is the surface itself, edge to edge.
    title: "Louvers", handle: "louvers",
    blurb: "Ribbed wood-look wall panels, 12 mm",
    image: `${CDN}/TR_6568_-_Golden_Teak.png?v=1798523914`,
    photo: /main photo/i,
  },
  {
    // The panels collection holds the louvers too. 8X2 is the metal panels' sheet size and no louver
    // has one, so this is the metal panels alone. Drop both filters if they get their own collection.
    title: "Metal Panels", handle: "panels",
    blurb: "Decorative metal wall panels, 2 mm",
    image: `${CDN}/studio_a324220c-7265-440b-a6df-05029b6a5006.jpg?v=1796321878`,
    query: "filter.v.option.size=8X2",
    filter: '{ variantOption: { name: "size", value: "8X2" } }',
  },
];

export const typeHref = (t) => `/collections/${t.handle}${t.query ? `?${t.query}` : ""}`;

/** The search popup's and empty cart's category tiles: every type. Nine fills their three-across
 * grid, so each type needs an `image` above. */
export const SEARCH_CATEGORIES = LAMINATE_TYPES.map((t) => ({
  title: t.title,
  href: typeHref(t),
  image: t.image,
}));

/** Keyed by UPPERCASE label, matching how the mobile menu looks these up. */
export const CATEGORY_IMAGES = Object.fromEntries(
  CATEGORIES.map((c) => [c.title.toUpperCase(), c.image]),
);

/**
 * Popular searches. Each carries its own destination and thumbnail, so the image matches the term
 * -- rotating through categories positionally put a laminate photo next to "marble-look tiles".
 *
 * §18 voice: specific, no filler. Terms are the ones a customer actually types.
 */
export const POPULAR_SEARCHES = [
  { term: "Matte laminates", href: "/collections/laminates?filter.v.m.custom.finish=Matte&filter.v.m.custom.finish=Matt", type: "Solid Colour" },
  { term: "Wood-look laminates", href: "/collections/laminates?filter.v.m.custom.finish=Synchro+Wooden", type: "Polymer" },
  { term: "High gloss acrylic", href: "/collections/acrylic-laminate", type: "Acrylic" },
  { term: "Leather finish laminates", href: "/collections/leather-laminates", type: "Leather" },
  { term: "Fluted laminates", href: "/collections/fluted-laminates", type: "ASA" },
  { term: "Wood-look louvers", href: "/collections/louvers", type: "Louvers" },
].map(({ type, ...p }) => ({ ...p, image: SEARCH_CATEGORIES.find((c) => c.title === type)?.image }));
