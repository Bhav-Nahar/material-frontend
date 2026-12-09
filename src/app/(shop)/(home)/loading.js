import { ProductCardSkeleton, Skeleton } from "@/components/ui/skeleton";

/**
 * The homepage's own skeleton, drawn from the page as it renders (measured 2026-12-09), so the real
 * page lands on top of it instead of reflowing. Before this the homepage fell through to (shop)'s
 * generic "heading and paragraphs" fallback, which looked like an article, not a shop.
 *
 * It lives in the (home) route group so it covers ONLY "/": a loading.js beside (shop)/layout.js
 * would also become the fallback for account, login and every content page.
 *
 * Only the first two screens are drawn -- the category rail (phone), the banner, the promise strip,
 * the best-seller shelf and the dark help band. Everything below is off-screen while this shows,
 * and drawing it would only be guessing at sections that render conditionally anyway.
 *
 * Same wrappers, widths and gaps as the real components:
 *   CategoryRail       w-[76px] tiles, py-3, phone only
 *   HeroBanner         aspect-hero-mobile / lg:aspect-hero, full bleed
 *   WhyMaterial        three cells, divide-x, py-5 / lg:py-6
 *   CategoryProducts   heading + "Shop all", tab row on a hairline, ProductRail's card widths
 *   HelpMeChoose       bg-ink band, py-10 / lg:py-14
 */
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-6 pb-10 lg:gap-10 lg:pb-14">
      <div>
        {/* CategoryRail */}
        <div className="border-b border-line py-3 lg:hidden">
          <div className="container-main flex gap-3 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="w-[76px] shrink-0">
                <Skeleton className="aspect-swatch w-full rounded-sm" />
                <Skeleton className="mx-auto mt-2 h-2.5 w-12 opacity-60" />
              </div>
            ))}
          </div>
        </div>

        {/* HeroBanner */}
        <Skeleton className="aspect-hero-mobile w-full opacity-70 lg:aspect-hero" />

        {/* WhyMaterial */}
        <div className="border-y border-line bg-surface">
          <div className="container-main grid grid-cols-3 divide-x divide-line">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col items-center gap-2.5 px-2 py-5 lg:flex-row lg:justify-center lg:gap-3 lg:py-6"
              >
                <Skeleton className="size-[22px] rounded-full" />
                <Skeleton className="h-3 w-16 opacity-60 lg:w-40" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CategoryProducts */}
      <section className="container-main">
        <div className="mb-5 flex items-baseline justify-between gap-4 lg:mb-6">
          <Skeleton className="h-7 w-48 lg:h-8 lg:w-60" />
          <Skeleton className="h-3 w-14 opacity-60" />
        </div>
        <div className="mb-6 flex gap-6 overflow-hidden border-b border-line pb-3 lg:mb-8 lg:gap-8">
          {["w-6", "w-20", "w-14", "w-16", "w-16", "w-10"].map((w, i) => (
            <Skeleton key={i} className={`my-[3px] h-3.5 shrink-0 ${w} ${i ? "opacity-60" : ""}`} />
          ))}
        </div>
        {/* ProductRail's track: 2.15 cards on a phone, 3 at md, 4 at xl. */}
        <div className="flex gap-3 overflow-hidden md:gap-4 xl:gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="w-[calc((100%-13.8px)/2.15)] shrink-0 md:w-[calc((100%-32px)/3)] xl:w-[calc((100%-72px)/4)]"
            >
              <ProductCardSkeleton />
            </div>
          ))}
        </div>
        <div className="mt-7 flex items-center justify-between gap-6">
          <Skeleton className="h-px w-full max-w-30 lg:max-w-50" />
          <div className="flex gap-3">
            <Skeleton className="size-10 rounded-sm opacity-60" />
            <Skeleton className="size-10 rounded-sm opacity-60" />
          </div>
        </div>
      </section>

      {/* HelpMeChoose: the dark band, so the page's one block of ink is already there. */}
      <div className="bg-ink">
        <div className="container-main flex flex-col items-start gap-6 py-10 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:py-14">
          <div className="w-full max-w-xl">
            <div className="h-7 w-3/4 bg-paper/15 lg:h-9" />
            <div className="mt-3 h-4 w-full bg-paper/10" />
          </div>
          <div className="h-12 w-52 shrink-0 rounded-sm bg-paper/15" />
        </div>
      </div>
    </div>
  );
}
