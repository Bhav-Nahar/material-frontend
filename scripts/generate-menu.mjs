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
const CDN = 'https://cdn.shopify.com/s/files/1/0778/7636/3401/files';

// Laminates only, for launch (user, 2026-12-01): tiles, wallpaper, stone, wood and hardware are
// out of the nav until they are stocked -- the tiles/wallpaper blocks are in git history.
//
// "All laminates" is the one mega menu; every type after it is a plain link to its own Shopify
// collection, so the bar itself reads as the range. Finish/colour/thickness/size links are facets
// on /collections/laminates using the filters configured in Search & Discovery. A TAG filter is
// not configured there -- Shopify silently ignores it and returns everything -- so nothing here
// filters by tag.
//
// Counts as of 2026-12-01: laminates 653; solid colour 120, acrylic 121, polymer 156, leather 67,
// ASA 134, digital 39, fluted 11, linen 11, fabric 6, panels 0 (being stocked).
const FINISH = 'filter.v.m.custom.finish';
const COLOUR = 'filter.p.m.custom.colour_family';
const CATEGORIES = [
  {
    title: 'All Laminates', handle: 'laminates',
    image: `${CDN}/Laminates.png?v=1786039520`,
    groups: {
      'Shop by type': [
        ['Solid colour','/collections/solid-colour-laminates'],
        ['Acrylic','/collections/acrylic-laminate'],
        ['Polymer','/collections/polymer-laminates'],
        ['Leather','/collections/leather-laminates'],
        ['ASA','/collections/asa-laminates'],
        ['Digital print','/collections/digital-laminates'],
        ['Fluted','/collections/fluted-laminates'],
        ['Linen','/collections/linen-laminates'],
        ['Fabric','/collections/fabric-laminates'],
      ],
      // The finish metafield holds both "Matt" (44) and "Matte" (204), and "Gloss" beside
      // "High Gloss" -- repeating the param ORs the values, so one link covers the spelling split.
      'Shop by finish': [
        ['Matte',`${FINISH}=Matte&${FINISH}=Matt`],
        ['Gloss',`${FINISH}=Gloss`],
        ['High gloss',`${FINISH}=High+Gloss&${FINISH}=Mirror+Tuff+Gloss`],
        ['Suede & soft touch',`${FINISH}=Suede&${FINISH}=Soft+Matt&${FINISH}=Velvet+Matt&${FINISH}=Silky`],
        ['Textured',`${FINISH}=Texture&${FINISH}=Textured+Matte&${FINISH}=Textured+Wood&${FINISH}=Textured+Stone`],
        ['Woodgrain',`${FINISH}=Synchro+Wooden`],
        ['Metallic',`${FINISH}=Metallic&${FINISH}=Metallic+Matt&${FINISH}=Metallic+Gloss`],
      ],
      'Shop by colour': [
        ['Grey',`${COLOUR}=Grey`], ['Brown',`${COLOUR}=Brown`], ['Beige',`${COLOUR}=Beige`],
        ['Green',`${COLOUR}=Green`], ['White',`${COLOUR}=White`], ['Black',`${COLOUR}=Black`],
        ['Blue',`${COLOUR}=Blue`], ['Gold',`${COLOUR}=Gold`],
      ],
      // Thickness is a variant metafield (thickness_mm); counts 2026-12-02: 1 mm 449, 1.2 mm 16,
      // 1.5 mm 121, 1.8 mm 67.
      'Shop by thickness': [
        ['1 mm','filter.v.m.custom.thickness_mm=1.0'],
        ['1.2 mm','filter.v.m.custom.thickness_mm=1.2'],
        ['1.5 mm','filter.v.m.custom.thickness_mm=1.5'],
        ['1.8 mm','filter.v.m.custom.thickness_mm=1.8'],
      ],
      'Shop by size': [
        ['8 × 4 ft','filter.v.option.size=8X4'],
        ['10 × 4 ft','filter.v.option.size=10X4'],
      ],
    },
  },
  { title: 'Solid Colour', handle: 'solid-colour-laminates', groups: {} },
  { title: 'Acrylic', handle: 'acrylic-laminate', groups: {} },
  { title: 'Polymer', handle: 'polymer-laminates', groups: {} },
  { title: 'Leather', handle: 'leather-laminates', groups: {} },
  { title: 'ASA', handle: 'asa-laminates', groups: {} },
  { title: 'Digital Print', handle: 'digital-laminates', groups: {} },
  // Empty on 2026-12-01; products are being added (user). Shows an empty listing until then.
  { title: 'Panels', handle: 'panels', groups: {} },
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
    const m = key.match(/^filter\.(p|v)\.m\.([^.]+)\.(.+)$/);
    if (!m) return null; // size/option links: no picture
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

async function picture(handle, filters = [], { preferCollectionImage = true, word = null } = {}) {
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
      const studio = /studio/i.test(img.altText ?? '');
      const score =
        (wordRe ? (PRINT.test(p.title) ? -8 : wordRe.test(p.title) ? 8 : 0) : 0) +
        (PLAIN.test(p.title) && !PATTERNED.test(p.title) ? 4 : 0) +
        (studio ? 2 : 0) -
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

const items = [];
for (const c of CATEGORIES) {
  // The bar's own icon (used by the phone menu's first screen): the category's image if it has
  // one, else a studio shot from its collection.
  const own = c.image ? { url: c.image, zoom: false } : await picture(c.handle);
  if (own && c.image) used.add(clean(c.image));

  const groups = [];
  for (const [group, links] of Object.entries(c.groups)) {
    const leaves = [];
    for (const [label, q] of links) {
      const path = q.startsWith('/');
      const url = path ? `${ORIGIN}${q}` : `${ORIGIN}/collections/${c.handle}?${q}`;
      let pic = null;
      if (path) pic = await picture(q.replace('/collections/', ''), [], { preferCollectionImage: false });
      else {
        const filters = toFilters(q);
        // Colour links pass their word, so "Blue" prefers a product NAMED blue.
        if (filters && group === 'Shop by colour') {
          // A colour swatch comes from the SOLID COLOUR collection first: those are flat colours
          // by definition, where an acrylic named "Light Blue Grey" can be a pale marble print
          // that says nothing in its title. The whole range is the fallback for a colour solid
          // colour does not carry.
          pic =
            (await picture('solid-colour-laminates', filters, { preferCollectionImage: false, word: label })) ??
            (await picture(c.handle, filters, { preferCollectionImage: false, word: label }));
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
      metafields: { nodes: [] },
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
