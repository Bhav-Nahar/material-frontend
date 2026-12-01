import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import Stars from "@/components/product/Stars";
import { getStoreReviews } from "@/lib/reviews";

/**
 * What customers say -- real Judge.me reviews, shop-wide (user, 2026-12-02).
 *
 * Read on the server from the same cached request as the card stars; no Judge.me widget or script
 * reaches the browser. Each card links to the laminate it is about.
 *
 * HIDDEN UNTIL IT IS REAL. Fewer than three reviews worth showing renders nothing: one or two
 * cards under a "what customers say" heading reads as a shop nobody buys from, which is worse than
 * no section. Nothing here is ever invented or seeded.
 */
const MIN_TO_SHOW = 3;

export default async function HomeReviews() {
  const data = await getStoreReviews(8);
  if (!data || data.reviews.length < MIN_TO_SHOW) return null;

  return (
    <section aria-labelledby="home-reviews" className="container-main">
      <div className="mb-5 text-center lg:mb-8">
        <h2 id="home-reviews" className="text-xl lg:text-3xl">
          What our customers say
        </h2>
        {/* The TRUE average and count across every published review, not just the ones shown. */}
        <p className="mt-2 flex items-center justify-center gap-2 text-sm text-subtle">
          <Stars value={data.average} size={15} />
          <span className="num">
            {data.average.toFixed(1)} out of 5 · {data.count} {data.count === 1 ? "review" : "reviews"}
          </span>
        </p>
      </div>

      {/* Phone: a sideways row, the next card peeking. Desktop: three across, the rest scroll. */}
      <ul className="flex snap-x snap-proximity gap-3 overflow-x-auto overflow-y-clip no-scrollbar lg:gap-5">
        {data.reviews.map((r) => (
          <li
            key={r.id}
            className="flex w-[82%] shrink-0 snap-start flex-col rounded-sm border border-line bg-surface p-4 sm:w-[48%] lg:w-[calc((100%-2.5rem)/3)] lg:p-6"
          >
            <Stars value={r.rating} size={14} />
            {r.title && <p className="mt-3 text-sm font-medium text-ink">{r.title}</p>}
            <p className="mt-1.5 line-clamp-5 text-sm leading-relaxed text-subtle">{r.body}</p>

            <div className="mt-auto pt-4 text-xs">
              <p className="flex items-center gap-1.5 text-ink">
                <span className="font-medium">{r.name}</span>
                {r.verified && (
                  <span className="flex items-center gap-1 text-subtle">
                    <BadgeCheck aria-hidden size={13} strokeWidth={1.75} />
                    Verified purchase
                  </span>
                )}
              </p>
              {/* Shop-level reviews sit on Judge.me's placeholder product ("judgeme-shop-reviews"), which
                  is not a page here -- no link for those. */}
              {r.productHandle && r.productTitle && !r.productHandle.startsWith("judgeme") && (
                <Link
                  href={`/products/${r.productHandle}`}
                  prefetch={false}
                  className="mt-1 block truncate text-subtle underline decoration-line-strong underline-offset-4 hover:text-ink"
                >
                  {r.productTitle}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
