import AboutRaking from "@/components/about/AboutRaking";
import { LAMINATE_TYPES } from "@/data/catalog";
import { getCollectionProducts } from "@/lib/products";

/**
 * About Texture House.
 *
 * A static segment, so it beats /pages/[handle] for this one URL the same way /pages/faqs does --
 * nothing had to be excluded from the Shopify-driven route.
 *
 * Written here rather than in Shopify because the page IS the animation: the story is told by a
 * laminate sheet in a dark room, lit by a torch the visitor holds (AboutRaking, RakingLight). The copy says only what
 * the merchant has said (2026-12-06): it started from a love of interior design, and the point is
 * to make good surfaces accessible to everyone. No founder photo, no numbers, no invented history --
 * add them when they are real, not before.
 *
 * THE IMAGES ARE REAL LAMINATES, picked per job rather than "first photo of each product":
 *   - A MIX OF TYPES, two from each laminate type, interleaved. The first twelve of "laminates" were
 *     all leather, so the fan and the strip read as one brown product twelve times.
 *   - `swatch` is the STUDIO shot (studio_*.jpg): the sheet standing against a plain wall, centred.
 *     AboutStory crops into its middle so a chip shows the surface itself, not a grey wall with a
 *     panel in it -- which is what the uncropped featured image looked like at chip size.
 *   - `room` is the ROOM shot (room_*.jpg), the laminate fitted in an interior, for the shelf strip.
 *   - The hand shots are skipped on purpose: they carry a caption baked into the photo.
 */
export const revalidate = 86400;

export const metadata = {
  title: "About us | Texture House",
  description:
    "Texture House started from a love of interior design and one belief: beautiful surfaces should be within reach of every home. Laminates, delivered across Mumbai.",
  alternates: { canonical: "/pages/about" },
};

const PER_TYPE = 2;

/**
 * "Light Blue Grey SL0131 8 ft x 4 ft Solid Colour Laminate, 1 mm Thickness, Suitable For ..." ->
 * "Light Blue Grey SL0131", and "Espresso Brown PL0156 Veneer Wood Finish ..." -> "Espresso Brown
 * PL0156". Shopify titles carry size, thickness and uses for search; on this page a
 * name sits under a swatch, where the colour and the code are the whole point.
 */
function shortTitle(title = "") {
  // Up to and including the product code (SL0131, ASA133, PL0156) when there is one...
  const code = title.match(/^(.*?\b[A-Z]{2,3}\d{3,4}\b)/);
  if (code) return code[1].trim();
  // ...otherwise up to the first size or comma.
  const short = title.split(/,|\s\d+(?:\.\d+)?\s?(?:ft|mm)\b/i)[0].trim();
  return short || title;
}

async function getTextures() {
  const lists = await Promise.all(
    LAMINATE_TYPES.slice(0, 6).map((t) => getCollectionProducts(t.handle, PER_TYPE * 2).catch(() => [])),
  );

  // Interleave the types -- one of each, then the next of each -- so neighbours always differ.
  const seen = new Set();
  const out = [];
  for (let i = 0; i < PER_TYPE * 2; i++) {
    for (const [k, list] of lists.entries()) {
      const p = list[i];
      if (!p || seen.has(p.handle)) continue;
      const images = p.images ?? [];
      const swatch = images.find((u) => /\/studio_/.test(u));
      if (!swatch) continue;
      seen.add(p.handle);
      out.push({
        handle: p.handle,
        title: shortTitle(p.title),
        // Which laminate type it came from, for the type rows and the library labels.
        type: LAMINATE_TYPES[k].title,
        typeHandle: LAMINATE_TYPES[k].handle,
        swatch,
        room: images.find((u) => /\/room_/.test(u)) ?? null,
      });
    }
  }
  return out.slice(0, 12);
}

export default async function AboutPage() {
  return <AboutRaking textures={await getTextures()} />;
}
