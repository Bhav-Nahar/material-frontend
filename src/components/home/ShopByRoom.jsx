import { PRODUCT_FIELDS, mapProducts, storefront } from "@/lib/products";
import ShopByRoomPicker from "./ShopByRoomPicker";

/**
 * Shop by room -- laminates, shown IN the room (user, 2026-12-02).
 *
 * WHY NOT THE APPLICATION FILTER. custom.application looked like the obvious source, but every
 * laminate carries every value (all 653 are Kitchen AND Bedroom AND Bathroom AND ...), so a "Kitchen"
 * filter returns the whole catalogue and every room would show the same row. Measured 2026-12-02.
 *
 * WHAT IS TRUE PER ROOM is the photography: most laminates come with rendered room shots, and the
 * alt text names the room ("... – kitchen", "... – wardrobe", "... – tv unit", "... – bathroom").
 * So a room here is "rooms finished in our laminates", each card that room in ONE real laminate,
 * linking to that laminate. Nothing is curated by hand, and a room with no shots drops out.
 *
 * ONE request (see SOURCES), cached a day like the rest of the page.
 */
const ROOMS = [
  { slug: "kitchen", label: "Kitchen", match: /kitchen$/i },
  { slug: "wardrobe", label: "Wardrobe", match: /wardrobe$/i },
  { slug: "tv-unit", label: "TV unit", match: /tv unit$/i },
  { slug: "bathroom", label: "Bathroom", match: /bathroom$/i },
];

// Six per room: a phone swipes through them, a desktop shows the first four in a row.
const PER_ROOM = 6;

// One aliased request, one alias per type collection -- NOT the laminates collection's best
// sellers: with no sales history yet that order is catalogue order, and its first 250 hold only
// acrylic and ASA room shots, so every room came out as the same two kinds. Per collection, the kind
// is also known for certain rather than guessed from a title.
const SOURCES = [
  ["acrylic-laminate", "Acrylic"],
  ["asa-laminates", "ASA"],
  ["polymer-laminates", "Polymer"],
  ["solid-colour-laminates", "Solid colour"],
];

const QUERY = `
  query ShopByRoom {
    ${SOURCES.map(
      ([handle], i) => `s${i}: collection(handle: "${handle}") {
      products(first: 24, sortKey: BEST_SELLING) {
        nodes {
          ${PRODUCT_FIELDS}
          roomShots: images(first: 12) { nodes { url altText } }
        }
      }
    }`
    ).join("\n")}
  }
`;

/** The title without its code and size tail: "Deep Steel Blue AL0099 8 ft x 4 ft ..." -> "Deep Steel Blue". */
const shortName = (title) => (title ?? "").split(/\s+[A-Z]{1,4}\d{2,}/)[0].trim() || title;

async function getRooms() {
  const data = await storefront("ShopByRoom", QUERY, {});
  const sources = SOURCES.map(([, kind], i) => {
    const nodes = data?.[`s${i}`]?.products?.nodes ?? [];
    const cards = mapProducts(nodes);
    return nodes.map((node, j) => ({ node, card: cards[j], kind }));
  });

  return ROOMS.map((room) => {
    // One queue per kind, dealt round-robin, so a row mixes acrylic, ASA, polymer and solid colour.
    const queues = sources.map((items) =>
      items
        .map(({ node, card, kind }) => {
          const shot = node.roomShots?.nodes?.find((img) => room.match.test((img.altText ?? "").trim()));
          return shot ? { ...card, kind, roomImage: shot.url } : null;
        })
        .filter(Boolean)
    );
    const picks = [];
    while (picks.length < PER_ROOM && queues.some((q) => q.length)) {
      for (const q of queues) if (q.length && picks.length < PER_ROOM) picks.push(q.shift());
    }

    return {
      slug: room.slug,
      label: room.label,
      picks: picks.map((p) => ({
        handle: p.handle,
        title: shortName(p.title),
        type: p.kind,
        price: p.price,
        unit: p.unit,
        image: p.roomImage,
      })),
    };
  }).filter((room) => room.picks.length > 0);
}

export default async function ShopByRoom() {
  const rooms = await getRooms();
  if (rooms.length === 0) return null;

  return (
    <section aria-labelledby="shop-by-room" className="container-main">
      {/* Centred over a subtitle, matching Shop by type -- the two are the page's two ways in. */}
      <div className="mb-5 text-center lg:mb-8">
        <h2 id="shop-by-room" className="text-xl lg:text-3xl">
          Shop by room
        </h2>
        <p className="mt-1.5 text-sm text-subtle">See a laminate in the room before you pick it</p>
      </div>

      <ShopByRoomPicker rooms={rooms} />
    </section>
  );
}
