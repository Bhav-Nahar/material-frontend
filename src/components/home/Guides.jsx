import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import ArticleCard, { GUIDE_FALLBACK_COVER, articleDate } from "@/components/blog/ArticleCard";
import { getArticles } from "@/lib/blog";

/**
 * The newest guides, on the homepage.
 *
 * ONE GUIDE gets a featured card -- picture and title side by side, the summary and a "Read the
 * guide" link -- because one small card alone in a four-across row reads as a shelf nobody filled
 * (user, 2026-12-06). From two guides up it is the same card and grid as /blog, so the strip stays a
 * window onto that page rather than a second design of it.
 *
 * Renders NOTHING until something is published -- like every other block on this page that reads
 * from Shopify, an empty source is an absent section, not an empty one.
 *
 * Cached for a day with the rest of the homepage (see getArticles), so a newly published guide
 * appears here within a day, or at the next deploy.
 */
export default async function Guides({ limit = 4 }) {
  const articles = await getArticles(limit, 86400);
  if (articles.length === 0) return null;

  return (
    <section aria-labelledby="home-guides" className="container-main">
      <div className="mb-6 flex items-end justify-between lg:mb-8">
        <h2 id="home-guides" className="text-xl lg:text-2xl">
          Guides
        </h2>
        <Link
          href="/blog"
          prefetch={false}
          className="text-sm text-meta underline-offset-4 hover:text-ink hover:underline"
        >
          See all
        </Link>
      </div>

      {articles.length === 1 ? (
        <FeaturedGuide article={articles[0]} />
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {articles.map((article) => (
            <li key={article.handle}>
              <ArticleCard article={article} oneLineTitle />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FeaturedGuide({ article }) {
  return (
    <Link
      href={`/blog/${article.handle}`}
      prefetch={false}
      className="group grid overflow-hidden rounded-[var(--brand-radius)] border border-line bg-surface md:grid-cols-[1.1fr_1fr]"
    >
      {/* The cover if Shopify has one; otherwise a real laminate texture (GUIDE_FALLBACK_COVER) with
          a small label -- not the title again, which sits right beside it. */}
      <div className={`relative aspect-[16/10] overflow-hidden md:aspect-auto md:min-h-[320px] ${article.image ? "bg-paper" : "bg-ink"}`}>
        <Image
          src={article.image?.url ?? GUIDE_FALLBACK_COVER}
          alt={article.image?.altText ?? ""}
          fill
          sizes="(min-width: 768px) 55vw, 100vw"
          // A real cover is shown whole (contain) on the cream ground -- covers can be diagrams,
          // and a crop cuts their labels off. The texture fallback fills the box (cover).
          className={`${article.image ? "object-contain p-3 lg:p-5" : "object-cover"} transition-transform duration-700 ease-out group-hover:scale-[1.03]`}
        />
        {!article.image && (
          <span className="absolute left-5 top-5 rounded-full bg-ink/70 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-white backdrop-blur-sm lg:left-8 lg:top-8">
            Texture House guide
          </span>
        )}
      </div>

      <div className="flex flex-col justify-center gap-4 p-6 lg:p-10">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-action-ink">
          Guide
          {(article.author || article.publishedAt) && (
            <span className="num ml-2 font-normal normal-case tracking-normal text-meta">
              {[article.author && `By ${article.author}`, article.publishedAt && articleDate(article.publishedAt)]
                .filter(Boolean)
                .map((part) => `· ${part}`)
                .join(" ")}
            </span>
          )}
        </p>
        <h3 className="font-display text-xl leading-tight tracking-[-0.025em] text-ink lg:text-3xl">
          {article.title}
        </h3>
        {article.excerpt && (
          <p className="line-clamp-3 text-sm leading-relaxed text-subtle lg:text-base">
            {article.excerpt}
          </p>
        )}
        <span className="mt-1 inline-flex items-center gap-2 text-sm font-medium text-ink">
          Read the guide
          <ArrowRight
            size={16}
            strokeWidth={1.75}
            className="transition-transform group-hover:translate-x-1"
          />
        </span>
      </div>
    </Link>
  );
}
