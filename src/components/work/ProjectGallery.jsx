"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Finished installs: a tile per project, opening a lightbox with every photo, the note and the
 * laminates used (each a link to its product page -- the gallery's job is to sell the sheet).
 *
 * Two layouts from one component, so the homepage and /our-work cannot drift. Project photos are
 * shot PORTRAIT (phone, vertical), so every tile is 3:4 and nothing crops a vertical photo to a band:
 *   "home"  desktop: one large 3:4 tile beside a 2x2 of small ones (five projects); with fewer than
 *           five, a row of equal portrait cards. Phones: a swipe row of portrait cards.
 *   "page"  room filter chips over a grid of portrait tiles, every live project.
 */

/** Big tile + 2x2 needs five; the "See all projects" link carries the rest. */
const HOME_LIMIT = 5;

const caption = (p) => [p.location, p.room].filter(Boolean).join(" · ");

function TileText({ project, large = false }) {
  return (
    <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-4 pt-16 text-left text-white lg:p-5">
      <span className="min-w-0">
        {caption(project) && (
          <span className="block text-[11px] uppercase tracking-[0.14em] text-white/80">{caption(project)}</span>
        )}
        <span className={`mt-1 block font-display leading-snug tracking-[-0.01em] ${large ? "text-lg lg:text-2xl" : "text-base lg:text-lg"}`}>
          {project.title}
        </span>
      </span>
      {project.photos.length > 1 && (
        <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] backdrop-blur-sm">
          {project.photos.length} photos
        </span>
      )}
    </span>
  );
}

function Tile({ project, onOpen, className = "", sizes, large, priority = false }) {
  const cover = project.photos[0];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`View project: ${project.title}`}
      className={`group relative block w-full overflow-hidden rounded-sm bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${className}`}
    >
      <Image
        src={cover.url}
        alt={cover.alt}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
      />
      <TileText project={project} large={large} />
    </button>
  );
}

/* ── lightbox ─────────────────────────────────────────────────────────── */

function Lightbox({ project, onClose }) {
  const [index, setIndex] = useState(0);
  const closeRef = useRef(null);
  const touch = useRef(null);
  const count = project.photos.length;
  const go = useCallback((d) => setIndex((i) => (i + d + count) % count), [count]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const opener = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [go, onClose]);

  const photo = project.photos[index];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={project.title}
      className="fixed inset-0 z-[100] flex flex-col bg-black/95 lg:flex-row"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {/* Photo */}
      <div
        className="relative min-h-0 flex-1"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        <Image
          key={photo.url}
          src={photo.url}
          alt={photo.alt}
          fill
          sizes="(min-width: 1024px) calc(100vw - 380px), 100vw"
          className="object-contain"
          priority
        />

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs tabular-nums text-white/90">
              {index + 1} / {count}
            </span>
          </>
        )}

        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition hover:bg-white/25 lg:hidden"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      {/* Details */}
      <aside className="max-h-[45vh] shrink-0 overflow-y-auto bg-paper p-5 text-ink lg:max-h-none lg:w-[380px] lg:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            {caption(project) && (
              <p className="text-[11px] uppercase tracking-[0.14em] text-meta">{caption(project)}</p>
            )}
            <h3 className="mt-1.5 font-display text-xl leading-snug tracking-[-0.02em] lg:text-2xl">{project.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="hidden size-10 shrink-0 items-center justify-center rounded-full border border-line transition hover:border-ink lg:flex"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        {project.note && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-subtle">{project.note}</p>}

        {count > 1 && (
          <ul className="mt-5 flex gap-2 overflow-x-auto pb-1">
            {project.photos.map((p, i) => (
              <li key={p.url} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Photo ${i + 1}`}
                  aria-current={i === index}
                  className={`relative block size-14 overflow-hidden rounded-sm border-2 transition ${
                    i === index ? "border-ink" : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                >
                  <Image src={p.url} alt="" fill sizes="56px" className="object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {project.laminates.length > 0 && (
          <div className="mt-6 border-t border-line pt-5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-meta">Laminates used</p>
            <ul className="mt-3 space-y-2">
              {project.laminates.map((l) => (
                <li key={l.handle}>
                  <Link
                    href={`/products/${l.handle}`}
                    prefetch={false}
                    className="group flex items-center gap-3 rounded-sm border border-line bg-surface p-2 transition hover:border-ink"
                  >
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-sm bg-line">
                      {l.image && <Image src={l.image} alt="" fill sizes="48px" className="object-cover" />}
                    </span>
                    <span className="line-clamp-2 flex-1 text-sm leading-snug">{l.title}</span>
                    <span aria-hidden="true" className="pr-1 text-meta transition group-hover:translate-x-0.5 group-hover:text-ink">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

/* ── layouts ──────────────────────────────────────────────────────────── */

export default function ProjectGallery({ projects, variant = "home" }) {
  const [open, setOpen] = useState(null);
  const [room, setRoom] = useState("");
  const close = useCallback(() => setOpen(null), []);

  const rooms = useMemo(() => [...new Set(projects.map((p) => p.room).filter(Boolean))], [projects]);
  const shown = room ? projects.filter((p) => p.room === room) : projects;

  const lightbox = open && <Lightbox project={open} onClose={close} />;

  if (variant === "page") {
    return (
      <>
        {rooms.length > 1 && (
          <div className="mb-6 flex flex-wrap gap-2 lg:mb-8" role="group" aria-label="Filter by room">
            {["", ...rooms].map((r) => (
              <button
                key={r || "all"}
                type="button"
                onClick={() => setRoom(r)}
                aria-pressed={room === r}
                className={`rounded-full border px-4 py-1.5 text-sm transition ${
                  room === r ? "border-ink bg-ink text-paper" : "border-line text-ink hover:border-ink"
                }`}
              >
                {r || "All"}
              </button>
            ))}
          </div>
        )}
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 lg:gap-6 xl:grid-cols-4">
          {shown.map((p) => (
            <li key={p.handle}>
              <Tile
                project={p}
                onOpen={() => setOpen(p)}
                className="aspect-[3/4]"
                sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, 50vw"
              />
            </li>
          ))}
        </ul>
        {lightbox}
      </>
    );
  }

  const tiles = projects.slice(0, HOME_LIMIT);
  const mosaic = tiles.length === HOME_LIMIT;

  return (
    <>
      {/* Phones: one swipe row, the next card peeking in so the row reads as scrollable. */}
      <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:hidden">
        {tiles.map((p, i) => (
          <li key={p.handle} className="w-[72%] shrink-0 snap-start sm:w-[42%]">
            <Tile project={p} onOpen={() => setOpen(p)} className="aspect-[3/4]" sizes="(min-width: 640px) 42vw, 72vw" priority={i === 0} />
          </li>
        ))}
      </ul>

      {/* Desktop. Five: the first project large (2x2 cells), four small beside it -- every cell is
          3:4, so the large one is portrait too. Fewer: equal portrait cards, left to right. */}
      <ul className="hidden grid-cols-4 gap-4 lg:grid xl:gap-5">
        {tiles.map((p, i) => {
          const big = mosaic && i === 0;
          return (
            <li key={p.handle} className={big ? "col-span-2 row-span-2" : ""}>
              <Tile
                project={p}
                onOpen={() => setOpen(p)}
                className={big ? "h-full" : "aspect-[3/4]"}
                large={big}
                sizes={big ? "50vw" : "25vw"}
              />
            </li>
          );
        })}
      </ul>
      {lightbox}
    </>
  );
}
