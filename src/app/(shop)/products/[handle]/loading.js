import { Skeleton } from "@/components/ui/skeleton";

/**
 * The PDP's own skeleton, redrawn from the page as it renders now (2026-12-09) so the real page
 * lands on top of it rather than reflowing. The 2026-10-19 version predated the delivery strip,
 * the finish swatches, the offers row and the sticky gallery, and showed none of them.
 *
 *   breadcrumb   page.js renders it ABOVE ProductPage, so it is part of what this replaces
 *   gallery      desktop: the flush two-column mosaic of squares (ProductGallery);
 *                phone: one full-bleed square and the 56px thumbnail strip under it
 *   buy box      in ProductPage's order --
 *                category, a three-line title, ₹/sq ft with the pack price opposite, GST line,
 *                delivery strip, spec chips, Size, Colour, Finish swatches, the offers row of
 *                cards, Check delivery, Add to cart (desktop), the freight line
 *
 * Same grid, gaps and margins as ProductPage; `aspect-swatch` is the gallery's own ratio.
 */
export default function Loading() {
  return (
    <div className="animate-pulse pb-16">
      <div className="container-main flex items-center gap-2 py-1.5 lg:py-3">
        <Skeleton className="h-3 w-10 opacity-60" />
        <Skeleton className="h-3 w-24 opacity-60" />
        <Skeleton className="h-3 w-56 opacity-60 lg:w-[28rem]" />
      </div>

      <div className="container-main mt-2 grid grid-cols-1 items-start gap-8 lg:mt-3 lg:grid-cols-12 lg:gap-10">
        {/* ============================== GALLERY ============================== */}
        <div className="lg:col-span-7">
          {/* Butted squares, so alternate the tone or six bars read as one grey slab. */}
          <div className="hidden grid-cols-2 lg:grid">
            {["", "opacity-70", "opacity-70", "", "", "opacity-70"].map((tone, i) => (
              <Skeleton key={i} className={`aspect-swatch w-full ${tone}`} />
            ))}
          </div>
          <div className="lg:hidden">
            {/* Full bleed, with ProductGallery's own negative gutter. */}
            <div className="mx-[calc(clamp(1rem,3vw,2.5rem)*-1)]">
              <Skeleton className="aspect-swatch w-full opacity-70" />
            </div>
            <div className="mt-3 flex gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="size-14 shrink-0 rounded-sm opacity-60" />
              ))}
            </div>
          </div>
        </div>

        {/* ============================== BUY BOX ============================== */}
        <div className="lg:col-span-5">
          <Skeleton className="h-2.5 w-20 opacity-60" />
          <Skeleton className="mt-2.5 h-5 w-full lg:h-6" />
          <Skeleton className="mt-2 h-5 w-11/12 lg:h-6" />
          <Skeleton className="mt-2 h-5 w-3/5 lg:h-6" />

          {/* Price: ₹/sq ft left, pack price + discount right, GST under both. */}
          <div className="mt-4 border-b border-line pb-4">
            <div className="flex items-start justify-between">
              <Skeleton className="h-7 w-24 lg:h-8 lg:w-28" />
              <div className="flex flex-col items-end gap-1.5">
                <Skeleton className="h-3.5 w-24 opacity-75" />
                <Skeleton className="h-3 w-20 opacity-60" />
              </div>
            </div>
            <Skeleton className="mt-2 h-2.5 w-24 opacity-60" />
          </div>

          {/* Delivery strip: its own green wash, so it arrives already looking like itself. */}
          <div className="mt-4 h-10 rounded-sm bg-good-wash" />

          <div className="mt-4 flex gap-2">
            <Skeleton className="h-6 w-14 rounded-sm opacity-60" />
            <Skeleton className="h-6 w-24 rounded-sm opacity-60" />
            <Skeleton className="h-6 w-20 rounded-sm opacity-60" />
          </div>

          {/* Size and Colour: a label above one bordered option each. */}
          {[60, 52].map((h, i) => (
            <div key={i} className={i ? "mt-5" : "mt-6"}>
              <div className="flex justify-between">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-2.5 w-16 opacity-60" />
              </div>
              <div className="mt-2.5 w-1/2 rounded-sm border border-line p-3" style={{ height: h }}>
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}

          {/* Finish: two swatches. */}
          <div className="mt-5">
            <Skeleton className="h-3 w-20" />
            <div className="mt-2.5 flex gap-2">
              <Skeleton className="size-[104px] rounded-sm" />
              <Skeleton className="size-[104px] rounded-sm opacity-70" />
            </div>
          </div>

          {/* Offers: header, then the sideways row of cards (two and a peek). */}
          <div className="mt-5 border-t border-line pt-5">
            <Skeleton className="h-3 w-28" />
            <div className="mt-3 flex gap-3 overflow-hidden">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="flex h-[10.5rem] w-[15.5rem] shrink-0 flex-col rounded-sm border border-line bg-surface p-4"
                >
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="mt-2 h-3 w-32 bg-good-wash" />
                  <Skeleton className="mt-2 h-3 w-28 opacity-60" />
                  <div className="mt-auto h-10 rounded-sm border border-dashed border-line-strong" />
                </div>
              ))}
            </div>
          </div>

          {/* Check delivery, Add to cart (desktop: the phone's is the pinned bar), freight line. */}
          <div className="mt-5 border-t border-line pt-5">
            <Skeleton className="h-3 w-24" />
            <div className="mt-2 h-11 rounded-sm border border-line-strong bg-surface" />
          </div>
          <Skeleton className="mt-5 hidden h-11 w-full rounded-sm lg:block" />
          <Skeleton className="mx-auto mt-2 hidden h-2.5 w-48 opacity-60 lg:block" />
          <div className="mt-5 border-t border-line pt-4">
            <Skeleton className="h-3 w-64 opacity-60" />
          </div>
        </div>
      </div>
    </div>
  );
}
