"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Phone } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

import RakingLight from "@/components/about/RakingLight";
import WhatsappIcon from "@/components/common/WhatsappIcon";
import { ABOUT_CLOSER, ABOUT_HERO, BELIEFS, HERO_SURFACES, MANIFESTO } from "@/data/about";
import { FOOTER_CONTACT, WHATSAPP_NUMBER } from "@/data/footer";
import { buildWhatsappLink } from "@/lib/whatsapp";

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

/**
 * About Texture House -- "Raking light" (user, 2026-12-06: "lets be crazy with design").
 *
 * The whole page happens in a dark room, and the visitor holds the light.
 *
 *   1. Hero       a real laminate sheet, lit by a torch that follows the pointer (RakingLight). The
 *                 surfaces change on their own or on "Next surface".
 *   2. Manifesto  the founding idea, set huge, brightening word by word as you scroll.
 *   3. The range  one row of giant type per laminate type, each word FILLED with that laminate,
 *                 sliding in opposite directions as you scroll. Each row links to its collection.
 *   4. Beliefs    pinned, one belief at a time: a huge line with its key word filled with a laminate,
 *                 and under it the proof -- what we actually do about it.
 *   5. Closer     "Start with a sample" under the same torch.
 *
 * There was a sixth, a pinned sideways strip of product swatches ("Hold a light to them"). Removed
 * (user, 2026-12-06): it read as a product shelf with no clear job on a page about who we are, and
 * on a phone, with no hover, it was only a sideways scroll. The range rows already link to every
 * collection, and the closer links to the full catalogue.
 *
 * MOTION IS AN ENHANCEMENT. The markup is a complete page by itself. Only when the visitor has not
 * asked for reduced motion does the effect set data-motion="on" on the root; the
 * `group-data-[motion=on]/about` classes switch the page into its animated starting states. Lenis smooth scrolling is on only in that case too.
 *
 * Copy and image slots live in src/data/about.js.
 */

/* The middle of a studio shot, where the sheet is: the photo is the sheet standing centred against
   a plain wall, about 44% of the frame wide. Measured on several products; the crop stays well
   inside the sheet's edges (an earlier, wider one showed them) and is exactly 1:2, the hero sheet's
   shape. */
const CROP = [0.3, 0.17, 0.62, 0.81];

const sized = (url, width) => {
  if (!url || url.startsWith("/")) return url;
  try {
    const u = new URL(url);
    u.searchParams.set("width", String(width));
    return u.toString();
  } catch {
    return url;
  }
};

/** A CSS background that shows only the surface of a studio shot (see CROP). */
const surfaceBg = (url, width = 1200) => ({
  backgroundImage: `url(${sized(url, width)})`,
  backgroundSize: "310% auto",
  backgroundPosition: "46% 49%",
  backgroundRepeat: "no-repeat",
});

/** "a *b c* d" -> [{ text: "a" }, { text: "b", accent: true }, ...] */
function parseWords(text) {
  let accent = false;
  return text.split(/\s+/).map((raw) => {
    let word = raw;
    const opens = word.startsWith("*");
    if (opens) word = word.slice(1);
    const closes = word.replace(/[.,!?;:]$/, "").endsWith("*");
    word = word.replace(/\*/g, "");
    if (opens) accent = true;
    const out = { text: word, accent };
    if (closes) accent = false;
    return out;
  });
}

const pad = (n) => String(n).padStart(2, "0");

/** "Good taste isn't a *budget.*" -> [{ text: "Good taste isn't a " }, { text: "budget.", keyword: true }] */
function parseTitle(title) {
  return title
    .split(/(\*[^*]+\*)/)
    .filter(Boolean)
    .map((part) => (part.startsWith("*") ? { text: part.slice(1, -1), keyword: true } : { text: part }));
}

/* The hero opens on the surfaces with the most relief -- leather, wood grain, printed patterns --
   because a flat solid colour under the torch shows the light, not the texture. One of each type
   comes first, in this order; the rest follow. */
const HERO_ORDER = ["Leather", "Polymer", "Digital Print", "Acrylic", "ASA", "Solid Colour"];
function heroOrder(textures) {
  const seen = {};
  const rank = (type) => {
    const i = HERO_ORDER.indexOf(type);
    return i === -1 ? HERO_ORDER.length : i;
  };
  return textures
    .map((t) => ({ t, key: (seen[t.type] = (seen[t.type] ?? -1) + 1) * 100 + rank(t.type) }))
    .sort((a, b) => a.key - b.key)
    .map(({ t }) => t);
}

function subscribeHover(onChange) {
  const mq = window.matchMedia("(hover: none)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export default function AboutRaking({ textures = [] }) {
  const root = useRef(null);

  /* ---------- hero surfaces ---------- */
  const surfaces = useMemo(
    () =>
      HERO_SURFACES.length
        ? HERO_SURFACES.map((s) => ({ ...s, crop: undefined }))
        : heroOrder(textures)
            .slice(0, 6)
            .map((t) => ({
            src: sized(t.swatch, 2048),
            crop: CROP,
            label: t.title,
            href: `/products/${t.handle}`,
          })),
    [textures],
  );
  const [idx, setIdx] = useState(0);
  // A phone has no pointer to hold the torch with, so the hint says the light moves on its own.
  const touch = useSyncExternalStore(subscribeHover, () => window.matchMedia("(hover: none)").matches, () => false);

  // A new surface every 7s, restarting the clock whenever the visitor picks one themselves.
  useEffect(() => {
    if (surfaces.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(() => setIdx((i) => (i + 1) % surfaces.length), 7000);
    return () => clearTimeout(id);
  }, [idx, surfaces.length]);

  const current = surfaces[idx % (surfaces.length || 1)];

  /* ---------- derived content ---------- */
  const words = useMemo(() => parseWords(MANIFESTO), []);

  // One row per laminate type, filled with the first product of that type.
  const types = useMemo(() => {
    const seen = new Map();
    for (const t of textures) if (t.type && !seen.has(t.type)) seen.set(t.type, t);
    return [...seen.values()];
  }, [textures]);

  // One laminate per belief keyword, each from a different type. Pale ones first: a dark wood
  // inside a word on a near-black page is a word you cannot read.
  const keywordFill = useMemo(() => {
    const light = ["ASA", "Acrylic", "Digital Print", "Solid Colour", "Polymer", "Leather"];
    return [...types].sort((a, b) => light.indexOf(a.type) - light.indexOf(b.type));
  }, [types]);

  const whatsapp = WHATSAPP_NUMBER
    ? buildWhatsappLink(WHATSAPP_NUMBER, ["Hi Texture House, I'd like help choosing a laminate."])
    : null;

  /* ---------- smooth scroll ---------- */
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, []);

  /* ---------- scroll choreography ---------- */
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ motion: "(prefers-reduced-motion: no-preference)" }, (ctx) => {
        if (!ctx.conditions.motion) return;
        const el = root.current;
        el.dataset.motion = "on";
        const q = gsap.utils.selector(el);

        // Hero: the headline rises letter by letter out of a mask.
        gsap.set(q("[data-reveal]"), { opacity: 1 });
        SplitText.create(q("[data-hero-title]"), {
          type: "lines,chars",
          mask: "lines",
          autoSplit: true,
          onSplit: (self) =>
            gsap.from(self.chars, {
              yPercent: 115,
              duration: 1.3,
              ease: "expo.out",
              stagger: 0.035,
              delay: 0.2,
            }),
        });
        gsap.from(q("[data-hero-fade]"), {
          opacity: 0,
          y: 14,
          duration: 1.1,
          ease: "expo.out",
          stagger: 0.12,
          delay: 0.8,
        });
        // As the hero leaves, its type drifts up faster than the page: depth.
        gsap.to(q("[data-hero-copy]"), {
          yPercent: -30,
          opacity: 0.2,
          ease: "none",
          scrollTrigger: { trigger: q("[data-hero]")[0], start: "top top", end: "bottom top", scrub: true },
        });

        // Manifesto: each word brightens as the reading line passes it.
        gsap.fromTo(
          q("[data-word]"),
          { opacity: 0.14 },
          {
            opacity: 1,
            ease: "none",
            stagger: 0.12,
            scrollTrigger: {
              trigger: q("[data-manifesto]")[0],
              start: "top 75%",
              end: "bottom 45%",
              scrub: 0.6,
            },
          },
        );

        // The range: rows slide against each other.
        q("[data-type-row]").forEach((row, i) => {
          const dir = i % 2 ? 1 : -1;
          gsap.fromTo(
            row,
            { xPercent: dir > 0 ? -18 : 0 },
            {
              xPercent: dir > 0 ? 0 : -18,
              ease: "none",
              scrollTrigger: { trigger: row, start: "top bottom", end: "bottom top", scrub: 0.8 },
            },
          );
        });

        // Beliefs: pinned, one at a time. The outgoing headline lifts out of its mask as the next
        // rises into it, the proof below crossfades, and a bar per belief fills along the top.
        const beliefs = q("[data-belief]");
        if (beliefs.length) {
          const titles = beliefs.map((li) => li.querySelector("[data-belief-title]"));
          const feet = beliefs.map((li) => li.querySelector("[data-belief-foot]"));
          const nums = beliefs.map((li) => li.querySelector("[data-belief-num]"));
          const bars = q("[data-belief-bar]");

          gsap.set(beliefs, { autoAlpha: 0 });
          gsap.set(beliefs[0], { autoAlpha: 1 });
          gsap.set(titles.slice(1), { yPercent: 118 });
          gsap.set(feet.slice(1), { opacity: 0, y: 24 });
          gsap.set(nums.slice(1), { opacity: 0 });

          const tl = gsap.timeline({
            defaults: { ease: "power3.inOut" },
            scrollTrigger: {
              trigger: q("[data-beliefs]")[0],
              pin: q("[data-beliefs-pin]")[0],
              start: "top top",
              end: () => `+=${window.innerHeight * beliefs.length * 0.9}`,
              scrub: 0.7,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
          });

          // The first belief is already in place as the section scrolls up -- an empty panel that
          // only fills once it pins reads as broken. Its bar fills while it is read.
          tl.to(bars[0], { scaleX: 1, duration: 1, ease: "none" }, 0);

          for (let i = 1; i < beliefs.length; i++) {
            const at = i + 0.15;
            tl.to(titles[i - 1], { yPercent: -118, duration: 0.5 }, at)
              .to(feet[i - 1], { opacity: 0, y: -16, duration: 0.35 }, at)
              .to(nums[i - 1], { opacity: 0, duration: 0.3 }, at)
              .set(beliefs[i - 1], { autoAlpha: 0 }, at + 0.5)
              .set(beliefs[i], { autoAlpha: 1 }, at + 0.1)
              .to(nums[i], { opacity: 1, duration: 0.3 }, at + 0.25)
              .to(titles[i], { yPercent: 0, duration: 0.55 }, at + 0.25)
              .to(feet[i], { opacity: 1, y: 0, duration: 0.45 }, at + 0.4)
              .to(bars[i], { scaleX: 1, duration: 0.85, ease: "none" }, at);
          }
          tl.to({}, { duration: 0.35 });

          // The laminate inside each keyword drifts slowly, so the fill reads as a surface, not a
          // flat picture behind the letters.
          q("[data-keyword]").forEach((kw) => {
            gsap.fromTo(
              kw,
              // Kept inside the sheet: at this zoom, past ~52% the crop reaches the photo's wall.
              { backgroundPosition: "42% 46%" },
              { backgroundPosition: "52% 53%", duration: 9, ease: "sine.inOut", yoyo: true, repeat: -1 },
            );
          });
        }

        // Closer: the headline rises by line.
        SplitText.create(q("[data-closer-title]"), {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit: (self) =>
            gsap.from(self.lines, {
              yPercent: 110,
              duration: 1.3,
              ease: "expo.out",
              stagger: 0.1,
              scrollTrigger: { trigger: q("[data-closer]")[0], start: "top 65%", once: true },
            }),
        });

        return () => {
          delete el.dataset.motion;
        };
      });
    },
    { scope: root, dependencies: [textures.length] },
  );

  /** The torch over a swatch or the closer: CSS variables, no re-render. */
  const torch = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--tx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--ty", `${e.clientY - r.top}px`);
  };

  return (
    <main ref={root} className="group/about overflow-x-clip bg-[#0c0b0a] text-white">
      <noscript>
        <style>{`[data-reveal]{opacity:1!important}`}</style>
      </noscript>

      {/* ================= 1. Hero ================= */}
      <section
        data-hero
        aria-labelledby="about-title"
        className="relative h-[calc(100svh-157px)] min-h-[540px] overflow-hidden lg:h-[calc(100svh-157px)] lg:min-h-[500px]"
      >
        <RakingLight surfaces={surfaces} index={idx} className="absolute inset-0 h-full w-full" />

        <div className="pointer-events-none relative z-10 h-full">
          <div className="container-main flex h-full flex-col justify-between py-7 lg:py-12">
            <div data-hero-copy data-reveal className="motion-safe:opacity-0">
              <p data-hero-fade className="text-[11px] font-medium uppercase tracking-[0.24em] text-white/55">
                {ABOUT_HERO.eyebrow}
              </p>
              <h1
                id="about-title"
                data-hero-title
                className="mt-4 font-display text-[clamp(3.4rem,10.5vw,10rem)] uppercase leading-[0.86] tracking-[-0.045em] text-white lg:mt-6"
              >
                {ABOUT_HERO.title[0]}
                <br />
                {ABOUT_HERO.title[1]}
                <span className="text-action">.</span>
              </h1>
              <p
                data-hero-fade
                className="mt-7 hidden max-w-[40ch] text-base leading-relaxed text-white/60 lg:block lg:text-lg"
              >
                {ABOUT_HERO.lede}
              </p>
            </div>

            <div data-reveal className="flex items-end justify-between gap-4 pr-16 motion-safe:opacity-0 lg:pr-20">
              <p data-hero-fade className="hidden items-center gap-2.5 text-[11px] uppercase tracking-[0.18em] text-white/50 sm:flex">
                <span aria-hidden className="relative flex size-2">
                  <span className="absolute inset-0 animate-ping rounded-full bg-action/70 motion-reduce:animate-none" />
                  <span className="relative size-2 rounded-full bg-action" />
                </span>
                {touch ? ABOUT_HERO.hintTouch : ABOUT_HERO.hint}
              </p>

              {current && (
                <div data-hero-fade className="pointer-events-auto ml-auto flex min-w-0 max-w-full items-center gap-3 text-right sm:max-w-[60%]">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/40">
                      Under the light · {pad((idx % surfaces.length) + 1)}/{pad(surfaces.length)}
                    </p>
                    {current.href ? (
                      <Link
                        href={current.href}
                        prefetch={false}
                        className="mt-1 block truncate text-sm text-white underline decoration-white/25 underline-offset-4 hover:decoration-white"
                      >
                        {current.label}
                      </Link>
                    ) : (
                      <p className="mt-1 truncate text-sm text-white">{current.label}</p>
                    )}
                  </div>
                  {surfaces.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setIdx((i) => (i + 1) % surfaces.length)}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:border-white hover:bg-white hover:text-ink"
                      aria-label="Next surface"
                    >
                      <ArrowRight size={18} strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. Manifesto ================= */}
      <section aria-labelledby="manifesto-title" className="container-main py-28 lg:py-48">
        <h2
          id="manifesto-title"
          className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.24em] text-white/50"
        >
          <span aria-hidden className="h-px w-8 bg-action" />
          Why we exist
        </h2>
        <p
          data-manifesto
          className="mt-10 max-w-[24ch] font-display text-[clamp(2.1rem,5.4vw,5rem)] leading-[1.04] tracking-[-0.035em] lg:mt-14"
        >
          {words.map((w, i) => (
            <span key={i} data-word className={w.accent ? "text-action" : undefined}>
              {w.text}{" "}
            </span>
          ))}
        </p>
      </section>

      {/* ================= 3. The range, in giant textured type ================= */}
      {types.length > 0 && (
        <section aria-labelledby="range-title" className="border-y border-white/10 py-16 lg:py-24">
          <div className="container-main flex flex-wrap items-end justify-between gap-4">
            <h2 id="range-title" className="text-[11px] font-medium uppercase tracking-[0.24em] text-white/50">
              Every finish, a different feel
            </h2>
            <p className="text-sm text-white/45">Each word is set in the laminate it names.</p>
          </div>
          <ul className="mt-10 space-y-1 lg:mt-14">
            {types.map((t) => (
              <li key={t.type} className="overflow-hidden">
                <Link
                  href={`/collections/${t.typeHandle}`}
                  prefetch={false}
                  className="group block focus-visible:outline-none"
                  aria-label={`${t.type} laminates`}
                >
                  <div data-type-row aria-hidden className="flex w-max whitespace-nowrap">
                    {Array.from({ length: 4 }).map((_, k) => (
                      <span
                        key={k}
                        className="pr-[0.35em] font-display text-[clamp(3.6rem,12.5vw,12rem)] uppercase leading-[0.95] tracking-[-0.04em] text-transparent transition-[filter] duration-500 group-hover:brightness-125 group-focus-visible:brightness-125"
                        style={{
                          ...surfaceBg(t.swatch, 1600),
                          WebkitBackgroundClip: "text",
                          backgroundClip: "text",
                          WebkitTextStroke: "1px rgba(255,255,255,0.16)",
                        }}
                      >
                        {t.type}
                        <span className="text-white/25" style={{ WebkitTextStroke: 0 }}>
                          {" "}
                          ·
                        </span>
                      </span>
                    ))}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ================= 4. Beliefs: one at a time, each with its proof ================= */}
      <section data-beliefs aria-labelledby="beliefs-title" className="border-t border-white/10">
        {/* Pinned with motion on. The top padding clears the sticky header, which stays about 157px
            on a phone and collapses to about 48px on desktop once the page has scrolled. */}
        <div
          data-beliefs-pin
          className="container-main flex flex-col py-24 lg:py-32 group-data-[motion=on]/about:h-svh group-data-[motion=on]/about:pb-10 group-data-[motion=on]/about:pt-[180px] lg:group-data-[motion=on]/about:pb-14 lg:group-data-[motion=on]/about:pt-[96px]"
        >
          <div className="flex items-center justify-between gap-6">
            <h2
              id="beliefs-title"
              className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.24em] text-white/50"
            >
              <span aria-hidden className="h-px w-8 bg-action" />
              What we believe
            </h2>
            <ol aria-hidden className="hidden items-center gap-1.5 group-data-[motion=on]/about:flex">
              {BELIEFS.map((b) => (
                <li key={b.title} className="h-0.5 w-8 overflow-hidden bg-white/15 lg:w-12">
                  <span data-belief-bar className="block h-full origin-left scale-x-0 bg-action" />
                </li>
              ))}
            </ol>
          </div>

          <ol className="mt-14 space-y-28 group-data-[motion=on]/about:relative group-data-[motion=on]/about:mt-0 group-data-[motion=on]/about:flex-1 group-data-[motion=on]/about:space-y-0">
            {BELIEFS.map((b, i) => {
              const fill = keywordFill[i % (keywordFill.length || 1)];
              return (
                <li
                  key={b.title}
                  data-belief
                  className="group-data-[motion=on]/about:absolute group-data-[motion=on]/about:inset-0 group-data-[motion=on]/about:flex group-data-[motion=on]/about:flex-col group-data-[motion=on]/about:justify-center"
                >
                  <p data-belief-num className="num font-mono text-sm text-action">
                    {pad(i + 1)} <span className="text-white/30">/ {pad(BELIEFS.length)}</span>
                  </p>
                  <div className="mt-5 overflow-hidden pb-[0.08em]">
                    <h3
                      data-belief-title
                      className="max-w-[14ch] font-display text-[clamp(2.9rem,9.5vw,9.5rem)] leading-[0.9] tracking-[-0.05em] text-white"
                    >
                      {parseTitle(b.title).map((part, k) =>
                        part.keyword ? (
                          <span
                            key={k}
                            data-keyword
                            className="text-transparent"
                            style={
                              fill
                                ? {
                                    ...surfaceBg(fill.swatch, 1600),
                                    // Closer in than the shared crop: a short word is a narrow box,
                                    // and this keeps its fill well inside the sheet.
                                    backgroundSize: "420% auto",
                                    WebkitBackgroundClip: "text",
                                    backgroundClip: "text",
                                    WebkitTextStroke: "1px rgba(255,255,255,0.22)",
                                  }
                                : { color: "var(--action)" }
                            }
                          >
                            {part.text}
                          </span>
                        ) : (
                          <span key={k}>{part.text}</span>
                        ),
                      )}
                    </h3>
                  </div>

                  <div
                    data-belief-foot
                    className="mt-8 grid gap-6 border-t border-white/10 pt-6 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16 lg:pt-8"
                  >
                    <p className="max-w-[46ch] text-base leading-relaxed text-white/60 lg:text-lg">{b.body}</p>
                    <ul className="space-y-3">
                      {b.proof.map((line) =>
                        line === "{contact}" ? (
                          <li key={line} className="flex flex-wrap gap-3 pr-14 lg:pr-0">
                            <a
                              data-promo="aboutCall"
                              href={`tel:${FOOTER_CONTACT.phone.replace(/\s/g, "")}`}
                              className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 text-sm text-white transition-colors hover:border-white hover:bg-white hover:text-ink"
                            >
                              <Phone size={15} strokeWidth={1.75} />
                              {FOOTER_CONTACT.phone}
                            </a>
                            {whatsapp && (
                              <a
                                data-promo="aboutWhatsapp"
                                href={whatsapp}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 text-sm text-white transition-colors hover:border-white hover:bg-white hover:text-ink"
                              >
                                <WhatsappIcon className="size-4" />
                                WhatsApp us
                              </a>
                            )}
                          </li>
                        ) : (
                          <li key={line} className="flex items-start gap-3 text-base text-white lg:text-lg">
                            <Check size={18} strokeWidth={2} className="mt-1 shrink-0 text-action" aria-hidden />
                            {line.replace("{types}", String(types.length || ""))}
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ================= 5. Closer ================= */}
      <section
        data-closer
        aria-labelledby="closer-title"
        onPointerMove={torch}
        // On a phone the photo is tall (9:16) with the lit sheet in its lower half: the section is
        // made tall enough for the sheet to show below the buttons rather than behind them.
        className={`relative overflow-hidden border-t border-white/10 ${ABOUT_CLOSER.imageMobile ? "min-h-[100svh] md:min-h-0" : ""}`}
      >
        {/* The backdrop: a photo slot if one is set, otherwise a real laminate, under the torch. */}
        <div aria-hidden className="absolute inset-0">
          {ABOUT_CLOSER.image ? (
            <picture>
              {ABOUT_CLOSER.imageMobile && <source media="(max-width: 767px)" srcSet={ABOUT_CLOSER.imageMobile} />}
              <img src={ABOUT_CLOSER.image} alt="" className="h-full w-full object-cover" />
            </picture>
          ) : textures[0] ? (
            <div className="h-full w-full" style={surfaceBg(textures[textures.length > 2 ? 2 : 0].swatch, 2048)} />
          ) : null}
          {/* The veil. Over a real photo it is lighter and weighted left (top on a phone), where
              the type sits, so the lit sheet stays visible; over a product crop it is the torch. */}
          {ABOUT_CLOSER.image ? (
            <div className="absolute inset-0 bg-gradient-to-b from-[#0c0b0a]/90 via-[#0c0b0a]/35 to-transparent md:bg-gradient-to-r md:from-[#0c0b0a]/85 md:via-[#0c0b0a]/35 md:to-transparent" />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at var(--tx, 70%) var(--ty, 40%), rgba(12,11,10,.25) 0, rgba(12,11,10,.55) 220px, rgba(12,11,10,.93) 520px)",
              }}
            />
          )}
        </div>

        <div data-closer-body className="container-main relative py-28 lg:py-44">
          <p className="text-[11px] uppercase tracking-[0.24em] text-white/55">{ABOUT_CLOSER.place}</p>
          <h2
            id="closer-title"
            data-closer-title
            className="mt-5 font-display text-[clamp(3.2rem,11vw,10rem)] uppercase leading-[0.88] tracking-[-0.045em]"
          >
            {ABOUT_CLOSER.title[0]}
            <br />
            {ABOUT_CLOSER.title[1]}
            <span className="text-action">.</span>
          </h2>
          <p className="mt-8 max-w-[42ch] text-base leading-relaxed text-white/65 lg:text-lg">{ABOUT_CLOSER.body}</p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/collections/laminates"
              className="inline-flex h-13 items-center justify-center gap-2 rounded-[var(--brand-radius)] bg-action px-7 text-sm font-medium text-on-action transition-colors hover:bg-action/90"
            >
              Browse laminates
              <ArrowRight size={16} strokeWidth={1.75} />
            </Link>
            {whatsapp && (
              <a
                data-promo="aboutEndWhatsapp"
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-13 items-center justify-center gap-2 rounded-[var(--brand-radius)] border border-white/30 px-7 text-sm font-medium text-white transition-colors hover:border-white hover:bg-white/5"
              >
                <WhatsappIcon className="size-[18px]" />
                Ask us on WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
