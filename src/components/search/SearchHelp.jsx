"use client";

import { MessageCircleQuestion, Phone } from "lucide-react";

import WhatsappIcon from "@/components/common/WhatsappIcon";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { pushToDataLayer } from "@/lib/gtm";
import { FOOTER_CONTACT, WHATSAPP_NUMBER } from "@/data/footer";

/**
 * "Can't find it? We'll find it for you" -- the search page's way to a person, never a popup
 * (user, 2026-11-30). Someone who typed a query has told us what they want; when the results are
 * not it, the alternative to this is leaving. Three sizes, chosen by how the search went:
 *
 *   empty  -- nothing matched: this IS the page, not a footnote under a "no results" line.
 *   banner -- a handful of results (the search page decides how few): one line above the grid.
 *   inline -- plenty of results: a card in the grid after the fourth row, out of the way of the
 *             first screenful but there for whoever scrolls past it without finding the thing.
 *
 * The WhatsApp message carries the search term, so the conversation opens with what they were
 * looking for instead of "Hi". "Confused?" was deliberately not the hook -- it blames the shopper;
 * this leads with what we will do. Charcoal, the same as ProductHelp on the PDP, so "talk to us"
 * looks like one thing across the site.
 */

const COPY = {
  empty: {
    title: (q) => `We couldn't find “${q}” — but we can probably get it`,
    body: "Send us a photo, a product code, or just describe it. We stock more than is listed here and will find the closest match.",
    ask: (q) => `I searched for "${q}" on your site and couldn't find it. Can you help me find it?`,
  },
  banner: {
    title: () => "Not quite what you're after?",
    body: "Describe it or send a photo — we'll find the right one.",
    ask: (q) => `I searched for "${q}" and need help finding the right one.`,
  },
  inline: {
    title: () => "Can't find the exact one?",
    body: "Send us a photo or describe it — colour, finish, room — and we'll find the closest match.",
    ask: (q) => `I searched for "${q}" and need help finding the right one.`,
  },
};

export default function SearchHelp({ query, size = "inline", className = "", photo }) {
  if (!WHATSAPP_NUMBER || !(query || photo)) return null;

  // A photo search: the message says so and links to the same matches; the photo itself is theirs
  // to attach (it never left their device).
  const copy = photo
    ? {
        title: () => "Send us your image and we'll find it",
        body: "Message us on WhatsApp and share the photo there.",
      }
    : COPY[size];
  const link = buildWhatsappLink(WHATSAPP_NUMBER, [
    "Hi Texture House,",
    photo
      ? "I'd like to send you an image of a laminate. Can you help me find it?"
      : copy.ask(query),
    `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/search?${photo ? `photo=${photo}` : `q=${encodeURIComponent(query)}`}`,
  ]);
  const track = (channel) => () =>
    pushToDataLayer({ event: "searchHelpClick", searchHelp: { query: query ?? "photo", size, channel } });

  const whatsapp = (
    <a
      data-promo={photo ? "photoSearchResultsWhatsapp" : "searchHelpWhatsapp"}
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      onClick={track("whatsapp")}
      // WhatsApp's own green: the tap leaves for their app, as on ProductHelp.
      className="flex items-center justify-center gap-2.5 rounded-sm bg-[#25D366] px-5 py-3 text-xs font-medium uppercase tracking-wide text-white transition-opacity hover:opacity-90"
    >
      <WhatsappIcon className="size-[17px]" />
      Ask on WhatsApp
    </a>
  );
  const call = (
    <a
      data-promo={photo ? "photoSearchResultsCall" : "searchHelpCall"}
      href={`tel:+${WHATSAPP_NUMBER}`}
      onClick={track("call")}
      className="flex items-center justify-center gap-2 rounded-sm border border-surface/30 px-4 py-3 text-sm text-surface transition-colors hover:border-surface"
    >
      <Phone size={14} strokeWidth={1.5} className="shrink-0 text-surface/65" />
      <span className="num">{FOOTER_CONTACT.phone}</span>
    </a>
  );

  if (size === "banner") {
    return (
      <aside
        aria-label="Help finding a product"
        className={`flex flex-col gap-3 rounded-sm bg-ink px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between lg:px-5 ${className}`}
      >
        <p className="flex items-start gap-2.5 text-sm text-surface">
          <MessageCircleQuestion size={17} strokeWidth={1.5} className="mt-0.5 shrink-0 text-surface/65" />
          <span>
            <span className="font-medium">{copy.title(query)}</span>{" "}
            <span className="text-surface/65">{copy.body}</span>
          </span>
        </p>
        <a
          data-promo={photo ? "photoSearchResultsWhatsapp" : "searchHelpWhatsapp"}
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          onClick={track("whatsapp")}
          className="flex shrink-0 items-center justify-center gap-2 rounded-sm bg-[#25D366] px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-white transition-opacity hover:opacity-90"
        >
          <WhatsappIcon className="size-4" />
          Ask us
        </a>
      </aside>
    );
  }

  const big = size === "empty";
  return (
    <aside
      aria-label="Help finding a product"
      className={`flex flex-col gap-5 rounded-sm bg-ink px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-8 ${
        big ? "py-8 lg:py-10" : "col-span-full py-6 lg:py-7"
      } ${className}`}
    >
      <div>
        <h2
          className={`font-display tracking-[-0.02em] text-surface ${big ? "text-xl lg:text-2xl" : "text-lg lg:text-xl"}`}
        >
          {copy.title(query)}
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-surface/65">{copy.body}</p>
      </div>
      <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
        {whatsapp}
        {call}
      </div>
    </aside>
  );
}
