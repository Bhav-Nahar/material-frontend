"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Share2 } from "lucide-react";

/**
 * The article page's three small interactive pieces, in one client file so the page itself stays a
 * server component:
 *
 *   ReadingProgress  a 2px orange line across the very top of the screen, how far through you are.
 *   ArticleToc       "On this page": the guide's sections, the one you are reading highlighted.
 *                    `variant="rail"` is the sticky desktop column; `variant="inline"` is the
 *                    collapsed box a phone gets above the text.
 *   ShareButton      the phone's own share sheet where there is one, copy-link everywhere else.
 *
 * Scroll position is read once per frame from one listener -- no per-heading observers to keep in
 * sync with headings that came from Shopify.
 */

const NO_IDS = [];
const READ_LINE = 140; // px from the top: a heading above this line is the section being read

function useScrollState(ids, articleId) {
  const [state, setState] = useState({ active: ids[0] ?? null, progress: 0 });

  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      let active = ids[0] ?? null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= READ_LINE) active = id;
      }
      let progress = 0;
      const article = document.getElementById(articleId);
      if (article) {
        const r = article.getBoundingClientRect();
        const total = r.height - window.innerHeight * 0.6;
        progress = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
      }
      setState((s) => (s.active === active && Math.abs(s.progress - progress) < 0.002 ? s : { active, progress }));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [ids, articleId]);

  return state;
}

export function ReadingProgress({ articleId }) {
  const { progress } = useScrollState(NO_IDS, articleId);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[110] h-0.5">
      <div className="h-full origin-left bg-action" style={{ transform: `scaleX(${progress})` }} />
    </div>
  );
}

export function ArticleToc({ toc, articleId, variant = "rail" }) {
  // Memoised: a new array each render would re-subscribe the scroll listener every frame.
  const ids = useMemo(() => toc.map((t) => t.id), [toc]);
  const { active, progress } = useScrollState(ids, articleId);
  const [open, setOpen] = useState(false);

  if (toc.length < 2) return null;

  const list = (
    <ol className="space-y-0.5">
      {toc.map((t, i) => {
        const on = t.id === active;
        return (
          <li key={t.id}>
            <a
              href={`#${t.id}`}
              onClick={() => setOpen(false)}
              aria-current={on ? "location" : undefined}
              className={`group flex gap-3 rounded-sm py-1.5 pr-2 text-[13px] leading-snug transition-colors ${
                on ? "text-ink" : "text-meta hover:text-ink"
              }`}
            >
              <span className={`num w-5 shrink-0 font-mono text-[11px] ${on ? "text-action-ink" : "text-meta"}`}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className={on ? "font-medium" : undefined}>{t.text}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );

  if (variant === "inline") {
    return (
      <div className="rounded-[var(--brand-radius)] border border-line bg-surface lg:hidden">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
        >
          <span className="text-xs font-medium uppercase tracking-[0.14em] text-ink">
            On this page <span className="ml-1 font-normal normal-case tracking-normal text-meta">· {toc.length} sections</span>
          </span>
          <ChevronDown
            size={18}
            strokeWidth={1.5}
            className={`shrink-0 text-subtle transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
        {open && <div className="border-t border-line px-4 py-3">{list}</div>}
      </div>
    );
  }

  return (
    <nav aria-label="On this page" className="hidden lg:block">
      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink">On this page</p>
      <div className="relative mt-4 pl-4">
        {/* The track: how far through the guide, alongside the list. */}
        <span aria-hidden className="absolute inset-y-0 left-0 w-px bg-line" />
        <span
          aria-hidden
          className="absolute left-0 top-0 w-px origin-top bg-action"
          style={{ height: "100%", transform: `scaleY(${progress})` }}
        />
        {list}
      </div>
    </nav>
  );
}

export function ShareButton({ title }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = window.location.href.split("#")[0];
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Dismissed, or not allowed here -- fall through to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard permission: nothing useful to do.
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong px-4 text-xs font-medium text-ink transition-colors hover:border-ink"
    >
      {copied ? <Check size={14} strokeWidth={2} /> : <Share2 size={14} strokeWidth={1.75} />}
      {copied ? "Link copied" : "Share"}
      <span className="sr-only" aria-live="polite">
        {copied ? "Link copied to clipboard" : ""}
      </span>
    </button>
  );
}

