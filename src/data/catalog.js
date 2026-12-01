/**
 * Material's category imagery and menu content, in one place.
 *
 * The jewelry build scatters this across four files as hardcoded Shopify URLs pointing at its own
 * store (files/1/0739/8516/3482/...). Centralising it means there is exactly one place to check
 * that nothing references another brand's assets.
 */

const CDN = "https://cdn.shopify.com/s/files/1/0778/7636/3401/files";

/** Live categories. Keep in step with src/data/menu-data.json (npm run menu). */
export const CATEGORIES = [
  { title: "Tiles", handle: "tiles", image: `${CDN}/tiles.png?v=1786039457` },
  { title: "Laminates", handle: "laminates", image: `${CDN}/Laminates.png?v=1786039520` },
  { title: "Wallpaper", handle: "wallpaper", image: `${CDN}/wallpaper.png?v=1786039458` },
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
 * What to show under each room in Shop by room -- Material Depot's "Start With a room" pattern,
 * where picking a room swaps the row beneath it.
 *
 * THIS IS MERCHANDISING, and it is the one thing on this page that cannot be derived. The menu says
 * which rooms exist and which facets exist, but nothing links them: "bathroom" and "anti-skid" are
 * both real, and only a human knows they belong together. Depot curates the same mapping in their
 * CMS. Edit freely -- it is meant to be argued with.
 *
 * Every href is composed of facet parameters that ALREADY EXIST in the menu (see menu-data.json),
 * so nothing here invents a filter the collection page will not understand. Labels describe the
 * filter honestly rather than dressing it up.
 *
 * Keyed by the room slug in the menu's own ?room= values. A room with no picks is dropped from the
 * section rather than rendered as an empty shelf.
 */
export const ROOM_PICKS = {
  bathroom: [
    { label: "Anti-skid floor tiles", href: "/collections/tiles?room=bathroom&slip=r11" },
    { label: "Marble-look tiles", href: "/collections/tiles?room=bathroom&look=marble" },
    { label: "Zellige wall tiles", href: "/collections/tiles?room=bathroom&look=zellige" },
    { label: "300 × 600 wall tiles", href: "/collections/tiles?room=bathroom&size=300x600" },
    { label: "Matte finish", href: "/collections/tiles?room=bathroom&finish=matte" },
  ],
  kitchen: [
    { label: "Backsplash tiles", href: "/collections/tiles?room=kitchen&size=300x600" },
    { label: "Anti-skid floor tiles", href: "/collections/tiles?room=kitchen&slip=r11" },
    { label: "Kitchen shutters", href: "/collections/laminates?use=kitchen" },
    { label: "Woodgrain laminates", href: "/collections/laminates?use=kitchen&look=woodgrain" },
    { label: "Cement-look tiles", href: "/collections/tiles?room=kitchen&look=cement" },
  ],
  living: [
    { label: "1200 × 600 floor tiles", href: "/collections/tiles?room=living&size=1200x600" },
    { label: "Marble-look tiles", href: "/collections/tiles?room=living&look=marble" },
    { label: "Textured wallpaper", href: "/collections/wallpaper?room=living&pattern=plain" },
    { label: "Geometric wallpaper", href: "/collections/wallpaper?room=living&pattern=geometric" },
    { label: "Fluted wall panelling", href: "/collections/laminates?use=wall&look=fluted" },
  ],
  bedroom: [
    { label: "Floral wallpaper", href: "/collections/wallpaper?room=bedroom&pattern=floral" },
    { label: "Textured wallpaper", href: "/collections/wallpaper?room=bedroom&pattern=plain" },
    { label: "Mural wallpaper", href: "/collections/wallpaper?room=bedroom&pattern=mural" },
    { label: "Wardrobe laminates", href: "/collections/laminates?use=wardrobe" },
    { label: "Woodgrain laminates", href: "/collections/laminates?use=wardrobe&look=woodgrain" },
  ],
  kids: [
    { label: "Mural wallpaper", href: "/collections/wallpaper?room=kids&pattern=mural" },
    { label: "Geometric wallpaper", href: "/collections/wallpaper?room=kids&pattern=geometric" },
    { label: "Solid colour laminates", href: "/collections/laminates?look=solid" },
    { label: "Wardrobe laminates", href: "/collections/laminates?use=wardrobe" },
  ],
  balcony: [
    { label: "Anti-skid tiles", href: "/collections/tiles?room=balcony&slip=r11" },
    { label: "Cement-look tiles", href: "/collections/tiles?room=balcony&look=cement" },
    { label: "Terrazzo tiles", href: "/collections/tiles?room=balcony&look=terrazzo" },
    { label: "Textured finish", href: "/collections/tiles?room=balcony&finish=textured" },
  ],
  outdoor: [
    { label: "Anti-skid tiles", href: "/collections/tiles?room=outdoor&slip=r11" },
    { label: "800 × 800 pavers", href: "/collections/tiles?room=outdoor&size=800x800" },
    { label: "Cement-look tiles", href: "/collections/tiles?room=outdoor&look=cement" },
    { label: "Textured finish", href: "/collections/tiles?room=outdoor&finish=textured" },
  ],
};

/** Search overlay tiles, shown before a query is typed. */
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
    links: [
      ["Fluted", "fluted-laminates"],
      ["Linen", "linen-laminates"],
      ["Fabric", "fabric-laminates"],
    ],
  },
  {
    title: "Panels", handle: "panels",
    blurb: "Decorative wall panels",
  },
];

/** The search popup's category row: the six main types (they all have a photo to show). */
export const SEARCH_CATEGORIES = LAMINATE_TYPES.slice(0, 6).map((t) => ({
  title: t.title,
  href: `/collections/${t.handle}`,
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
].map(({ type, ...p }) => ({ ...p, image: SEARCH_CATEGORIES.find((c) => c.title === type)?.image }));
