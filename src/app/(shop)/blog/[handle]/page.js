import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, Clock } from "lucide-react";

import ArticleCard, { articleDate } from "@/components/blog/ArticleCard";
import {
  ArticleToc,
  ReadingProgress,
  ShareButton,
} from "@/components/blog/ArticleNav";
import WhatsappIcon from "@/components/common/WhatsappIcon";
import { WHATSAPP_NUMBER } from "@/data/footer";
import { prepareArticle } from "@/lib/article";
import { getArticle, getArticles } from "@/lib/blog";
import { buildWhatsappLink } from "@/lib/whatsapp";
import WhatsappMessage from "@/components/common/WhatsappMessage";

/**
 * One guide (redesigned 2026-12-06: "just a better ui/ux").
 *
 *   header    breadcrumb, "Guide · N min read", the title set large, the Shopify excerpt as the
 *             standfirst, date and Share.
 *   cover     the full width of the page's measure, so it opens on a picture, not a wall of type.
 *   body      a sticky "On this page" rail on desktop (the section being read is highlighted, with a
 *             progress track) beside a 68ch column; on a phone the same list folds into one box
 *             above the text. Headings get ids, tables scroll sideways -- see lib/article.js.
 *   after     "Still deciding?": samples and WhatsApp, the two ways a reader becomes a buyer; then
 *             more guides.
 *
 * The words and markup still come from Shopify's editor; `article-prose` (globals.css) styles them
 * by element because there are no classes in that HTML to hook.
 */
export const revalidate = 600;

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://texturehouse.in";

/* ONE centred measure for header, cover, body and the blocks after it, so their edges line up and
   the page sits in the middle of a wide screen. It used to be a left-anchored three-column grid
   whose empty third column left a band of nothing down the right (user, 2026-12-06). 1040 =
   the 220px contents rail + a 64px gap + a ~720px reading column (~75 characters at 17px). */
const WRAP = "mx-auto w-full max-w-[1040px]";

export async function generateStaticParams() {
  const articles = await getArticles(50);
  return articles.map((a) => ({ handle: a.handle }));
}

export async function generateMetadata({ params }) {
  const { handle } = await params;
  const article = await getArticle(handle);
  if (!article) return { title: "Guide not found" };

  const description =
    article.seo?.description || article.excerpt?.slice(0, 155);
  return {
    title: article.seo?.title || `${article.title} | Texture House`,
    description,
    alternates: { canonical: `/blog/${handle}` },
    openGraph: {
      type: "article",
      title: article.title,
      description,
      publishedTime: article.publishedAt,
      images: article.image
        ? [{ url: article.image.url, alt: article.image.altText ?? "" }]
        : undefined,
    },
  };
}

export default async function ArticlePage({ params }) {
  const { handle } = await params;
  const [article, all] = await Promise.all([
    getArticle(handle),
    getArticles(4),
  ]);

  if (!article) notFound();

  const { html, toc, minutes } = prepareArticle(article.contentHtml);
  const more = all.filter((a) => a.handle !== handle).slice(0, 3);
  // One message for both WhatsApp buttons on this page: the article's own and the floating one.
  const whatsappLines = [`Hi Texture House, I was reading "${article.title}" and have a question.`];
  const whatsapp = WHATSAPP_NUMBER ? buildWhatsappLink(WHATSAPP_NUMBER, whatsappLines) : null;

  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.title,
      description: article.excerpt ?? undefined,
      image: article.image?.url,
      datePublished: article.publishedAt,
      mainEntityOfPage: `${SITE}/blog/${handle}`,
      author: article.author
        ? { "@type": "Person", name: article.author }
        : { "@type": "Organization", name: "Texture House" },
      publisher: {
        "@type": "Organization",
        name: "Texture House",
        logo: `${SITE}/brand/th-logo-1080.png`,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Guides",
          item: `${SITE}/blog`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: article.title,
          item: `${SITE}/blog/${handle}`,
        },
      ],
    },
  ];

  return (
    <main className="pb-20 lg:pb-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }}
      />
      <ReadingProgress articleId="article-body" />
      <WhatsappMessage lines={whatsappLines} />

      {/* ---------- header ---------- */}
      <header className="container-main pt-6 lg:pt-12">
        <div className={WRAP}>
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5 text-xs text-meta">
              <li>
                <Link href="/" className="hover:text-ink">
                  Home
                </Link>
              </li>
              <ChevronRight size={12} aria-hidden className="shrink-0" />
              <li>
                <Link href="/blog" className="hover:text-ink">
                  Guides
                </Link>
              </li>
              <ChevronRight size={12} aria-hidden className="shrink-0" />
              <li aria-current="page" className="min-w-0 truncate text-subtle">
                {article.title}
              </li>
            </ol>
          </nav>

          <div className="mt-8 lg:mt-12">
            <p className="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.16em] text-action-ink">
              Guide
              <span aria-hidden className="h-px w-6 bg-line-strong" />
              <span className="flex items-center gap-1.5 font-normal normal-case tracking-normal text-subtle">
                <Clock size={13} strokeWidth={1.75} aria-hidden />
                {minutes} min read
              </span>
            </p>
            <h1 className="mt-4 max-w-[20ch] font-display text-[clamp(2rem,5vw,3.75rem)] leading-[1.04] tracking-[-0.035em] text-ink">
              {article.title}
            </h1>
            {article.excerpt && (
              <p className="mt-5 max-w-[62ch] text-base leading-relaxed text-subtle lg:text-lg">
                {article.excerpt}
              </p>
            )}
            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
              <p className="text-xs text-meta">
                By <span className="text-ink">{article.author ?? "Texture House"}</span>
                {article.publishedAt && (
                  <>
                    {" · "}
                    <time dateTime={article.publishedAt} className="num">
                      {articleDate(article.publishedAt)}
                    </time>
                  </>
                )}
              </p>
              <ShareButton title={article.title} />
            </div>
          </div>
        </div>
      </header>

      {/* ---------- cover ---------- */}
      {article.image && (
        <div className="container-main mt-8 lg:mt-12">
          <div
            className={`${WRAP} media-bed overflow-hidden rounded-[var(--brand-radius)] border border-line`}
          >
            {/* At the image's OWN shape, never cropped to a fixed frame: a cover can be a diagram
                (this guide's is a cutting layout with its title along the top), and a 16:9 crop cut
                that title off. */}
            <Image
              src={article.image.url}
              alt={article.image.altText ?? ""}
              width={article.image.width ?? 1600}
              height={article.image.height ?? 1000}
              sizes="(min-width: 1100px) 1040px, 100vw"
              className="h-auto w-full"
              preload
            />
          </div>
        </div>
      )}

      {/* ---------- body ---------- */}
      <div className="container-main mt-10 lg:mt-16">
        <div
          className={`${WRAP} grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16`}
        >
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <ArticleToc toc={toc} articleId="article-body" variant="rail" />
            <ArticleToc toc={toc} articleId="article-body" variant="inline" />
            {whatsapp && (
              <a
                data-promo="guideSidebarWhatsapp"
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 hidden items-center gap-2.5 rounded-[var(--brand-radius)] border border-line bg-surface px-4 py-3 text-[13px] leading-snug text-ink transition-colors hover:border-ink lg:flex"
              >
                <WhatsappIcon className="size-[18px] shrink-0 text-[#25D366]" />
                <span>
                  Question about this guide?
                  <span className="block text-meta">Ask us on WhatsApp</span>
                </span>
              </a>
            )}
          </aside>

          {/* Markup we did not author. Shopify sanitises it server-side and only staff with admin
            access can write it -- the same trust boundary as the policy pages. */}
          <article
            id="article-body"
            className="article-prose min-w-0 max-w-[720px]"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </div>

      {/* ---------- still deciding ---------- */}
      <section
        aria-labelledby="next-step"
        className="container-main mt-16 lg:mt-24"
      >
        <div className="mx-auto flex max-w-[1040px] flex-col gap-6 rounded-[var(--brand-radius)] bg-ink px-6 py-8 text-white lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-12 lg:py-12">
          <div>
            <h2
              id="next-step"
              className="font-display text-2xl tracking-[-0.03em] text-white lg:text-4xl"
            >
              Still deciding?
            </h2>
            <p className="mt-3 max-w-[48ch] text-sm leading-relaxed text-white/65 lg:text-base">
              See it before you choose it. Order a ₹99 sample, refunded against
              your order, or tell us about the room and we&apos;ll help you
              pick.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
            <Link
              href="/collections/laminates"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[var(--brand-radius)] bg-action px-6 text-sm font-medium text-on-action transition-colors hover:bg-action/90"
            >
              Browse laminates
              <ArrowRight size={16} strokeWidth={1.75} />
            </Link>
            {whatsapp && (
              <a
                data-promo="guideEndWhatsapp"
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[var(--brand-radius)] bg-[#25D366] px-6 text-sm font-medium text-white transition-opacity hover:opacity-90"
              >
                <WhatsappIcon className="size-[18px]" />
                Ask on WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      {/* ---------- more guides ---------- */}
      {more.length > 0 && (
        <section
          aria-labelledby="more-guides"
          className="container-main mt-16 lg:mt-24"
        >
          <div className={WRAP}>
            <div className="flex items-end justify-between gap-4">
              <h2 id="more-guides" className="text-xl text-ink lg:text-3xl">
                More guides
              </h2>
              <Link
                href="/blog"
                className="text-sm text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
              >
                All guides
              </Link>
            </div>
            <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:mt-8 lg:gap-6">
              {more.map((a) => (
                <li key={a.handle}>
                  <ArticleCard article={a} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </main>
  );
}
