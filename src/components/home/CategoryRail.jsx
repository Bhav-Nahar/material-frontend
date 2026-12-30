import Image from "next/image";
import PromoLink from "@/components/common/PromoLink";
import { CATEGORIES } from "@/data/catalog";
import { promoClickName } from "@/lib/gtm";
import { getTypes } from "./ShopByType";

// Labels for an 84px tile: one short word each, so no name wraps to three lines.
const SHORT = { "Fluted, Linen & Fabric": "Fluted", "Solid Colour": "Solid colour", "Digital Print": "Digital print", "Metal Panels": "Metal panels" };

/**
 * Mobile content rail above the hero — the jewelry build's MobileCategorySlider, in Material's
 * system:
 * square 1:1 swatches at 2px radius (§06/§11) instead of the jewelry build's circles, and the
 * scrollbar hidden via our no-scrollbar utility rather than the jewelry build's commented-out style
 * block.
 *
 * ponytail: plain CSS overflow scroll, no carousel library. Add snap/arrows only if asked.
 */
export default async function CategoryRail() {
  // Laminates only at launch (user, 2026-12-02): "All laminates" first, then every type, with the
  // same live studio photo Shop by type picks -- not the old Tiles / Laminates / Wallpaper trio.
  const all = CATEGORIES.find((c) => c.handle === "laminates");
  const types = (await getTypes()).filter((t) => t.count > 0 && t.image);
  const items = [
    ...(all ? [{ title: "All laminates", name: "All laminates", handle: all.handle, href: `/collections/${all.handle}`, image: all.image }] : []),
    // `name` is the full title: the click is reported as the Shop by type card is, not shortened.
    ...types.map((t) => ({ title: SHORT[t.title] ?? t.title, name: t.title, handle: t.handle, href: t.href, image: t.image, zoom: t.zoom })),
  ];
  if (items.length === 0) return null;

  return (
    <nav aria-label="Shop by category" className="block border-b border-line py-3 lg:hidden">
      {/* container-main, not a flat px-4: every other section uses the brand's fluid gutter
          (clamp(1rem, 3vw, 2.5rem)), so a fixed 16px here left the rail 7px outboard of the
          header and the sections below it at tablet widths. The negative inset lets the row
          scroll edge to edge while the first swatch still lines up with the gutter. */}
      {/* NO touch-pan-x (user, 2026-12-02: the page "would not scroll" with a thumb on this row).
          touch-action: pan-x tells the browser a finger here may ONLY pan sideways, so a vertical
          swipe that starts on the rail scrolls nothing. Default touch-action lets the browser pick
          the axis from the gesture. overflow-y-clip keeps the row from being a vertical scroll
          port at all. Same recipe on every sideways row -- see ProductRail. */}
      <ul className="container-main flex gap-3 overflow-x-auto overflow-y-clip no-scrollbar">
        {items.map((category) => (
          <li key={category.handle} className="w-[76px] shrink-0">
            <PromoLink
              creativeName={promoClickName("topCategory", category.name)}
              href={category.href}
              prefetch={false}
              className="flex flex-col gap-2 active:opacity-70"
            >
              <span className="media-bed relative block aspect-swatch overflow-hidden rounded-sm">
                <Image
                  src={category.image}
                  alt=""
                  fill
                  sizes="76px"
                  className={category.zoom ? "origin-[44%_50%] scale-[2.8] object-cover" : "object-cover"}
                />
              </span>
              <span className="text-center text-xs leading-tight text-ink">
                {category.title}
              </span>
            </PromoLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
