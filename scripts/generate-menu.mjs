#!/usr/bin/env node
/**
 * Generates src/data/menu-data.json in Shopify's menu shape, so the jewelry build's lib/menus.js
 * transform runs against it unedited.
 *
 * The jewelry build generates its equivalent by querying Shopify metafields (7,804 lines). We
 * define the tree here instead until the collections exist; swap this for the Shopify query later
 * and the consuming code does not change.
 *
 * Sub-links point at PLP facet URLs rather than one collection per permutation -- fewer Shopify
 * collections to create and keep in sync. They 404 until the PLP exists.
 *
 * Run: npm run menu
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://material.in';
const CDN = 'https://cdn.shopify.com/s/files/1/0783/9472/0342/files';

// Laminates only, for launch (user, 2026-12-01): tiles, wallpaper, stone, wood and hardware are
// out of the nav until they are stocked -- the tiles/wallpaper blocks are in git history.
//
// The bar: All Laminates, then each type as its own item. Every item has the same dropdown
// (user, 2026-12-05): Shop by finish / colour / thickness / size, scoped to THAT collection --
// "Matte" under Solid Colour opens /collections/solid-colour-laminates?filter...=Matte. All Laminates
// also keeps Shop by type. Links are facets using the filters configured in Search & Discovery. A
// TAG filter is not configured there -- Shopify silently ignores it and returns everything -- so
// nothing here filters by tag.
//
// "Whichever is available": each collection's links are checked against ITS live facet counts and
// dropped if nothing matches. So Leather shows only the finishes leather comes in, and a type made
// in one size still shows that one size.
const FINISH = 'filter.v.m.custom.finish';
const COLOUR = 'filter.p.m.custom.colour_family';
const THICKNESS = 'filter.v.m.custom.thickness_mm';
const SIZE = 'filter.v.option.size';

// The finish metafield is loose ("Matt" and "Matte", "Velvet" and "Velvet Matt"), so a menu finish
// is a GROUP of raw values -- repeating the param ORs them. Every raw value in use on 2026-12-05 is
// in exactly one group; a new raw value shows up in the script's output as "not in any group".
const FINISH_GROUPS = [
  ['Matte', ['Matte', 'Matt', 'Solid Matt']],
  ['Gloss', ['Gloss']],
  ['High gloss', ['High Gloss', 'Mirror Tuff Gloss', 'Mirror']],
  ['Soft touch', ['Suede', 'Soft Matt', 'Velvet Matt', 'Velvet', 'Silky']],
  ['Textured', ['Texture', 'Textured Matte', 'Textured decorative', 'Textured Stone', 'Textured Wood']],
  ['Woodgrain', ['Synchro Wooden', 'Veneer Wood']],
  ['Metallic', ['Metallic', 'Metallic Matt', 'Metallic Gloss']],
];
// Neutrals first (most of the range), then warm to cool. Labels are the metafield's own values.
const COLOUR_ORDER = ['White', 'Beige', 'Grey', 'Black', 'Brown', 'Gold', 'Green', 'Blue', 'Pink', 'Purple', 'Red', 'Orange', 'Yellow', 'Multicolour'];

const TYPES = [
  ['Solid colour','/collections/solid-colour-laminates'],
  ['Acrylic','/collections/acrylic-laminate'],
  ['Polymer','/collections/polymer-laminates'],
  ['Leather','/collections/leather-laminates'],
  ['ASA','/collections/asa-laminates'],
  ['Digital print','/collections/digital-laminates'],
  ['Fluted','/collections/fluted-laminates'],
  ['Linen','/collections/linen-laminates'],
  ['Fabric','/collections/fabric-laminates'],
];

// All Laminates only. The `look` metafield is not a filter in Search & Discovery (Shopify ignores it
// and returns everything), so a look is spelled with facets that are, and only where they pick out
// exactly that look (checked against the metafield 2026-12-30). Marble, stone and liners have no such
// combination: turn the Look filter on there, then link filter.p.m.custom.look=Marble.
const LOOKS = [
  ['Wood', { [FINISH]: ['Synchro Wooden', 'Veneer Wood', 'Textured Wood'] }],
  ['Textured', { [FINISH]: ['Textured decorative', 'Textured Matte'], [THICKNESS]: ['1.0', '2.0'] }],
  ['Cork', { [FINISH]: ['Textured Matte'], [THICKNESS]: ['1.2'] }],
  ['Metallic', { [FINISH]: ['Metallic', 'Metallic Matt', 'Metallic Gloss'] }],
];
// Finish groups that would list the same sheets as a look right beside them.
const FINISHES_IN_LOOKS = ['Woodgrain', 'Metallic'];

// Rupees per sheet, as the collection page's price slider reads them. Both ends are inclusive.
const PRICES = [
  ['Under ₹1,000', 'price.lte=1000'],
  ['₹1,000 – 2,000', 'price.gte=1000&price.lte=2000'],
  ['₹2,000 – 3,000', 'price.gte=2000&price.lte=3000'],
  ['₹3,000 – 5,000', 'price.gte=3000&price.lte=5000'],
  ['Above ₹5,000', 'price.gte=5000'],
];

// Metal panels have no collection of their own: 8X2 is their sheet size, and no louver has a size.
// Same link as LAMINATE_TYPES in src/data/catalog.js.
const PANEL_TYPES = [
  ['Louvers', '/collections/louvers', /main photo/i],
  ['Metal panels', `/collections/panels?${SIZE}=8X2`],
];

// Groups are filled per collection from its live facets (see shopBy below).
const CATEGORIES = [
  { title: 'All Laminates', handle: 'laminates', image: `${CDN}/Laminates.jpg`, types: TYPES, looks: LOOKS, prices: PRICES },
  { title: 'Solid Colour', handle: 'solid-colour-laminates' },
  { title: 'Acrylic', handle: 'acrylic-laminate' },
  { title: 'Polymer', handle: 'polymer-laminates' },
  { title: 'Leather', handle: 'leather-laminates' },
  { title: 'ASA', handle: 'asa-laminates' },
  { title: 'Digital Print', handle: 'digital-laminates' },
  // One item for both (user, 2026-12-30): the panels collection already holds every louver. Its
  // pictures are louvers' "main photo", the bare surface, since louvers have no studio shot.
  { title: 'Louvers & Panels', handle: 'panels', shot: /main photo/i, types: PANEL_TYPES },
];

/* ---------------------------------------------------------------- pictures (user, 2026-12-02)
 *
 * Every type and colour link gets a REAL laminate: a studio shot (the sheet against a
 * wall, alt text "... – studio shot") from the products that link would actually show -- the
 * collection for a type, the filtered laminates collection for a finish or colour. The menu then
 * crops in on the sheet (`zoom`), so a 64px tile is all surface.
 *
 * A collection's OWN image in Shopify wins over a studio shot, uncropped: upload one and it is used
 * on the next `npm run menu`. Finish, thickness and size links stay text -- see the loop below.
 *
 * Read with the Storefront token from .env.local. Without it (or offline) the menu is generated
 * exactly as before, text only, and says so.
 */
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const env = (() => {
  const file = join(ROOT, '.env.local');
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8').split('\n')
      .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
      .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, '')]; })
  );
})();

async function gql(query, variables) {
  const { SHOPIFY_STORE_DOMAIN: domain, SHOPIFY_STOREFRONT_TOKEN: token, SHOPIFY_API_VERSION: version = '2026-01' } = env;
  if (!domain || !token) return null;
  try {
    const res = await fetch(`https://${domain}/api/${version}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': token },
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json();
    return json.data ?? null;
  } catch {
    return null;
  }
}

const PICTURE_QUERY = `
  query MenuPicture($handle: String!, $filters: [ProductFilter!]) {
    collection(handle: $handle) {
      image { url }
      products(first: 60, sortKey: BEST_SELLING, filters: $filters) {
        nodes { title images(first: 10) { nodes { url altText } } }
      }
    }
  }`;

// "filter.v.m.custom.finish=Matte&filter.v.m.custom.finish=Matt" -> Storefront ProductFilter[]
function toFilters(query) {
  const filters = [];
  for (const [key, value] of new URLSearchParams(query)) {
    if (key === SIZE) { filters.push({ variantOption: { name: 'size', value } }); continue; }
    const m = key.match(/^filter\.(p|v)\.m\.([^.]+)\.(.+)$/);
    if (!m) return null; // no picture
    const field = m[1] === 'p' ? 'productMetafield' : 'variantMetafield';
    filters.push({ [field]: { namespace: m[2], key: m[3], value } });
  }
  return filters;
}

// One photo is never used twice in the menu, so neighbouring tiles cannot look identical.
const used = new Set();
const clean = (url) => url.split('?')[0];

// The colour and finish metafields are loose -- "Blue" also holds blue-ish digital prints and
// "Teal & Brown" fabrics, "Matte" is mostly digital prints. A swatch has to READ as the label, so
// candidates are ranked: the label's own word in the product name, then a plain sheet (solid
// colour / acrylic / ASA / polymer) over a printed or woven one, then a studio shot.
const PLAIN = /solid|acrylic|\basa\b|polymer/i;
const PATTERNED = /digital|fabric|fluted|linen|textured|\b&\b/i;
// A colour swatch also skips stone and wood prints: "Blue Statuario" is a white marble with a blue
// vein, which is not what someone tapping "Blue" expects to see.
const PRINT = /marble|statuario|onyx|stone|granite|wood|oak|walnut|teak|vein/i;

async function picture(handle, filters = [], { preferCollectionImage = true, word = null, shot = null } = {}) {
  const data = await gql(PICTURE_QUERY, { handle, filters });
  const c = data?.collection;
  if (!c) return null;
  if (preferCollectionImage && c.image?.url && !used.has(clean(c.image.url))) {
    used.add(clean(c.image.url));
    return { url: c.image.url, zoom: false };
  }
  const wordRe = word ? new RegExp(`\\b${word}\\b`, 'i') : null;
  const candidates = c.products.nodes.flatMap((p, rank) =>
    p.images.nodes.map((img) => {
      const studio = /studio shot/i.test(img.altText ?? ''); // not /studio/: "Studio Clay" is a colour
      const score =
        (wordRe ? (PRINT.test(p.title) ? -8 : wordRe.test(p.title) ? 8 : 0) : 0) +
        (PLAIN.test(p.title) && !PATTERNED.test(p.title) ? 4 : 0) +
        (studio ? 2 : 0) +
        (shot?.test(img.altText ?? '') ? 2 : 0) -
        rank / 1000; // ties keep best-seller order
      return { url: img.url, studio, score };
    })
  );
  const pick = candidates.filter((x) => !used.has(clean(x.url))).sort((a, b) => b.score - a.score)[0];
  if (!pick) return null;
  used.add(clean(pick.url));
  return { url: pick.url, zoom: pick.studio };
}

const asResource = (pic) =>
  pic ? { __typename: 'Collection', image: { url: pic.url }, metafields: { nodes: [] } } : null;

const leaf = (title, url, pic) => ({ title, url, resource: asResource(pic), zoom: pic?.zoom ?? false, items: [] });

// ---------------------------------------------------------------- live facets -> Shop-by groups
const FACETS_QUERY = `
  query MenuFacets($handle: String!) {
    collection(handle: $handle) { products(first: 1) { filters { id values { label count } } } }
  }`;

const q = (key, values) => values.map((v) => `${key}=${encodeURIComponent(v).replace(/%20/g, '+')}`).join('&');
const stray = new Set();

/** One collection's Shop-by groups, from its own facet counts. Offline: no groups (types only). */
async function shopBy(handle) {
  const data = await gql(FACETS_QUERY, { handle });
  const facets = Object.fromEntries(
    (data?.collection?.products?.filters ?? []).map((f) => [f.id, Object.fromEntries(f.values.map((v) => [v.label, v.count]))]),
  );
  const count = (id, label) => facets[id]?.[label] ?? 0;
  const values = (id) => Object.keys(facets[id] ?? {}).filter((v) => count(id, v) > 0);

  values(FINISH).filter((r) => !FINISH_GROUPS.some(([, g]) => g.includes(r))).forEach((r) => stray.add(r));
  const finish = FINISH_GROUPS
    .map(([label, raw]) => [label, raw.filter((r) => count(FINISH, r) > 0)])
    .filter(([, raw]) => raw.length)
    .map(([label, raw]) => [label, q(FINISH, raw)]);

  const colour = [...COLOUR_ORDER, ...values(COLOUR).filter((c) => !COLOUR_ORDER.includes(c)).sort()]
    .filter((c) => count(COLOUR, c) > 0)
    .map((c) => [c, q(COLOUR, [c])]);

  // "1.0" -> "1 mm", thinnest first.
  const thickness = values(THICKNESS)
    .sort((a, b) => Number(a) - Number(b))
    .map((t) => [`${Number(t)} mm`, q(THICKNESS, [t])]);

  // "8X4" -> "8 × 4 ft", smallest sheet first.
  const area = (v) => v.split(/x/i).reduce((x, y) => Number(x) * Number(y));
  const size = values(SIZE)
    .filter((v) => /^\d+(\.\d+)?X\d+(\.\d+)?$/i.test(v))
    .sort((a, b) => area(a) - area(b))
    .map((v) => [v.replace(/^([\d.]+)X([\d.]+)$/i, '$1 × $2 ft'), q(SIZE, [v])]);

  // The "View all" card's fact line: "120 designs · 8 × 4 ft · 1 mm". Products counted from the
  // availability facet (in stock + out of stock = every product in the collection).
  const designs = Object.values(facets['filter.v.availability'] ?? {}).reduce((a, b) => a + b, 0);
  // Louvers have no size option, so Panels (which holds them) cannot claim one size for the lot.
  const allSized = values(SIZE).reduce((n, v) => n + count(SIZE, v), 0) >= designs;
  const mmRange = thickness.length > 1 ? `${thickness[0][0].replace(' mm', '')}–${thickness.at(-1)[0]}` : thickness[0]?.[0];
  const facts = [
    designs ? `${designs} designs` : null,
    !allSized ? null : size.length === 1 ? size[0][0] : size.length > 1 ? `${size.length} sizes` : null,
    mmRange || null,
  ].filter(Boolean).join(' · ');

  const groups = Object.fromEntries(
    [['Shop by finish', finish], ['Shop by colour', colour], ['Shop by thickness', thickness], ['Shop by size', size]]
      // Even a single choice is shown (user, 2026-12-05): "Shop by size: 8 × 4 ft" under Acrylic still
      // tells a shopper the sheet size at a glance, though the link shows the same products as View all.
      .filter(([, links]) => links.length > 0),
  );
  return { groups, facts };
}

for (const c of CATEGORIES) {
  const { groups, facts } = await shopBy(c.handle);
  if (c.looks) groups['Shop by finish'] = groups['Shop by finish']?.filter(([label]) => !FINISHES_IN_LOOKS.includes(label)) ?? [];
  // Key order is column order; Navbar stacks price under look, and size under thickness.
  c.groups = {
    ...(c.types ? { 'Shop by type': c.types } : {}),
    ...(c.looks ? { 'Shop by look': c.looks.map(([label, by]) => [label, Object.entries(by).map(([k, v]) => q(k, v)).join('&')]) } : {}),
    ...(c.prices ? { 'Price per sheet': c.prices } : {}),
    ...groups,
  };
  c.facts = facts;
}
if (stray.size) console.warn(`finish values not in any group (not in the menu): ${[...stray].join(', ')}`);

// The "View all" card's photo: a ROOM LOOK of the collection's best seller (a kitchen or TV wall
// in that laminate), not a studio shot cropped to a colour block. Product galleries carry these as
// alt text "... – room look – TV unit". A collection's own Shopify image wins when it has one.
const ROOM_QUERY = `
  query MenuRoom($handle: String!) {
    collection(handle: $handle) {
      image { url }
      products(first: 30, sortKey: BEST_SELLING) { nodes { images(first: 20) { nodes { url altText width height } } } }
    }
  }`;
const ROOM_PREF = [/room look – tv unit/i, /room look – kitchen/i, /room look – wardrobe/i, /room look/i];
const usedRoom = new Set();
async function roomLook(handle) {
  const c = (await gql(ROOM_QUERY, { handle }))?.collection;
  if (!c) return null;
  if (c.image?.url) return c.image.url;
  const imgs = c.products.nodes.flatMap((p) => p.images.nodes);
  for (const re of ROOM_PREF) {
    const hit = imgs.find((i) => re.test(i.altText ?? '') && !usedRoom.has(clean(i.url)));
    if (hit) { usedRoom.add(clean(hit.url)); return hit.url; }
  }
  return null;
}

const colourSwatch = new Map();
const items = [];
for (const c of CATEGORIES) {
  // The bar's own icon (used by the phone menu's first screen): the category's image if it has
  // one, else a studio shot from its collection.
  const own = c.image ? { url: c.image, zoom: false } : await picture(c.handle, [], { shot: c.shot });
  if (own && c.image) used.add(clean(c.image));

  const groups = [];
  for (const [group, links] of Object.entries(c.groups)) {
    const leaves = [];
    for (const [label, q, shot] of links) {
      const path = q.startsWith('/');
      const url = path ? `${ORIGIN}${q}` : `${ORIGIN}/collections/${c.handle}?${q}`;
      let pic = null;
      if (path) {
        const [handle, query = ''] = q.replace('/collections/', '').split('?');
        pic = await picture(handle, toFilters(query), { preferCollectionImage: false, shot });
      }
      else {
        const filters = toFilters(q);
        if (filters && group === 'Shop by look') pic = await picture(c.handle, filters, { preferCollectionImage: false });
        // Colour links pass their word, so "Blue" prefers a product NAMED blue.
        if (filters && group === 'Shop by colour') {
          // A colour swatch comes from the SOLID COLOUR collection first: those are flat colours
          // by definition, where an acrylic named "Light Blue Grey" can be a pale marble print
          // that says nothing in its title. The whole range is the fallback for a colour solid
          // colour does not carry.
          // Solid colour first under EVERY item, types included: a swatch has to read as its label,
          // and the types' own colour tags are loose -- leather LL0071 is tagged both Gold and Blue,
          // and leather names carry no colour word to rank by. The swatch shows the colour; the
          // link still filters that type.
          // One swatch per colour, picked once and reused in every dropdown: "Blue" looks the same
          // under All Laminates and under Leather, and later dropdowns do not get the leftovers.
          if (!colourSwatch.has(label)) {
            let found = null;
            for (const h of ['solid-colour-laminates', 'laminates']) {
              found = await picture(h, filters, { preferCollectionImage: false, word: label });
              if (found) break;
            }
            colourSwatch.set(label, found);
          }
          pic = colourSwatch.get(label);
        }
        // Finish, thickness and size stay TEXT (user, 2026-12-02): the menu follows Lucira's
        // hierarchy -- one picture-led column (type), small swatches for colour, words for the rest.
      }
      leaves.push(leaf(label, url, pic));
    }
    groups.push({ title: group, url: `${ORIGIN}#`, resource: null, items: leaves });
  }

  items.push({
    title: c.title,
    url: `${ORIGIN}/collections/${c.handle}`,
    zoom: own?.zoom ?? false,
    resource: {
      __typename: 'Collection',
      handle: c.handle,
      productsCount: null,
      image: own ? { url: own.url } : null,
      // Read by lib/menus.js as the dropdown's banner: its picture and its subtitle.
      metafields: {
        nodes: [
          ...((room) => (room ? [{ namespace: 'custom', key: 'banner_image', value: room }] : []))(await roomLook(c.handle)),
          ...(c.facts ? [{ namespace: 'custom', key: 'menu_subtitle', value: c.facts }] : []),
        ],
      },
    },
    items: groups,
  });
}

const out = join(ROOT, 'src', 'data', 'menu-data.json');
writeFileSync(out, JSON.stringify({ success: true, menus: [{ handle: 'main-menu-official', items }], updatedAt: new Date(0).toISOString() }, null, 2));

const links = items.reduce((n, i) => n + i.items.reduce((m, g) => m + g.items.length, 0), 0);
const pictured = items.reduce((n, i) => n + i.items.reduce((m, g) => m + g.items.filter((l) => l.resource?.image).length, 0), 0);
console.log(`menu-data.json: ${items.length} categories, ${links} sub-links, ${pictured} with pictures`);
if (!env.SHOPIFY_STOREFRONT_TOKEN) console.log('(no SHOPIFY_STOREFRONT_TOKEN in .env.local -- menu generated without pictures)');
