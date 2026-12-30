import { LAMINATE_TYPES, typeHref } from "@/data/catalog";
import { PRODUCT_FIELDS, mapProducts, storefront } from "@/lib/products";
import ShopByTypeGrid from "./ShopByTypeGrid";

/**
 * Shop by type: one card per laminate type -- photo, name, one line of fact -- going straight to
 * its collection. Kept plain on purpose (user, 2026-12-01/02: an interactive "explorer" with
 * finish chips, swatches and specs was too much, worst on a phone). Finishes, sizes and designs
 * are the collection page's job, one tap away.
 *
 * The fact line is read live from Shopify in ONE request (each collection an alias): the count is
 * the availability facet summed (the Storefront API has no productsCount); "from" is the cheapest
 * sheet's per-sq-ft figure. Sheet sizes differ (8x4, 10x4), so a bigger sheet can be slightly
 * cheaper per sq ft -- close enough for "from", and the price of a real product.
 */
const statsQuery = (handles, typeFilters) => {
  const where = (h) => (typeFilters[h] ? `, filters: [${typeFilters[h]}]` : "");
  return `
  query ShopByType {
    ${handles
      .map(
        (h, i) => `t${i}: collection(handle: "${h}") {
      image { url }
      cheapest: products(first: 1, sortKey: PRICE${where(h)}) {
        filters { id values { count } }
        nodes { ${PRODUCT_FIELDS} }
      }
      top: products(first: 9, sortKey: BEST_SELLING${where(h)}) {
        nodes { featuredImage { url altText } }
      }
    }`
      )
      .join("\n")}
  }
`;
};

/** Exported for TradeDesk's material board: same studio-shot choice, and the identical request is
 * deduped by Next's fetch cache, so it costs nothing extra. */
export async function getTypes() {
  const handlesOf = (t) => t.links?.map(([, h]) => h) ?? [t.handle];
  const handles = [...new Set(LAMINATE_TYPES.flatMap(handlesOf))];
  const typeFilters = Object.fromEntries(LAMINATE_TYPES.map((t) => [t.handle, t.filter]));
  const data = await storefront("ShopByType", statsQuery(handles, typeFilters), {});

  const byHandle = Object.fromEntries(
    handles.map((h, i) => {
      const c = data?.[`t${i}`];
      const count =
        (c?.cheapest?.filters ?? [])
          .find((f) => f.id === "filter.v.availability")
          ?.values.reduce((n, v) => n + v.count, 0) ?? 0;
      return [
        h,
        {
          image: c?.image?.url ?? null,
          count,
          cheapest: mapProducts(c?.cheapest?.nodes ?? [])[0] ?? null,
          top: (c?.top?.nodes ?? []).map((p) => p.featuredImage).filter((img) => img?.url),
        },
      ];
    })
  );

  return LAMINATE_TYPES.map((type) => {
    const covered = handlesOf(type).map((h) => byHandle[h]).filter(Boolean);
    const from = covered
      .map((s) => s.cheapest)
      .filter((p) => p?.price > 0)
      .sort((a, b) => a.price - b.price)[0];

    // Photo, in order of preference:
    //  1. the collection's own image in Shopify -- upload one and it wins, no code change;
    //  2. the type's `photo` shot, by default a STUDIO shot (the sheet against a wall). "In hand" shots carry a caption baked into the
    //     image that a crop cuts in half, and mixing the two makes the grid look uneven. The alt
    //     text says which is which ("... – studio shot" / "... – in hand");
    //  3. any photo. Skips each type's top 4 when it can: the Top selling shelf just above shows
    //     exactly those, and the same photo twice on one screen reads as a mistake.
    const top = covered.flatMap((s) => s.top);
    const pool = top.length > 4 ? top.slice(4) : top;
    const wanted = (img) => (type.photo ?? /studio shot/i).test(img.altText ?? "");
    const shot = pool.find(wanted) ?? top.find(wanted) ?? pool[0];
    const own = covered.find((s) => s.image)?.image;
    const image = own ?? shot?.url ?? type.image ?? null;

    return {
      title: type.title,
      handle: type.handle,
      href: typeHref(type),
      count: covered.reduce((n, s) => n + s.count, 0),
      from: from ? { price: from.price, unit: from.unit } : null,
      image,
      // Small tiles crop in on the sheet, which only makes sense on a studio shot.
      zoom: !own && /studio shot/i.test(shot?.altText ?? ""),
    };
  });
}

const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function factLine(t) {
  if (t.count === 0) return "Coming soon";
  const price = t.from ? ` · from ${rupees(t.from.price)}${t.from.unit ? `/${t.from.unit}` : ""}` : "";
  return `${t.count} ${t.count === 1 ? "design" : "designs"}${price}`;
}

export default async function ShopByType({ title = "Shop by type" }) {
  const types = await getTypes();
  if (types.length === 0) return null;

  return (
    <section aria-labelledby="shop-by-type" className="container-main">
      {/* Centred, heading over a one-line subtitle -- lucirajewelry.com's arrangement. */}
      <div className="mb-5 text-center lg:mb-8">
        {/* A prop because the PDP mounts this as "Explore our range". */}
        <h2 id="shop-by-type" className="text-xl lg:text-3xl">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-subtle">Solid colour, acrylic, leather, louvers and more</p>
      </div>

      <ShopByTypeGrid types={types.map((t) => ({ ...t, meta: factLine(t), metaShort: factLine({ ...t, from: null }) }))} />
    </section>
  );
}
