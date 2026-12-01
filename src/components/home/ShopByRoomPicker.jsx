"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bath, CookingPot, DoorClosed, Tv } from "lucide-react";

const ROOM_ICONS = { kitchen: CookingPot, wardrobe: DoorClosed, "tv-unit": Tv, bathroom: Bath };

const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * Room chips over a row of room shots. The chips are TEXT (with an icon), not photos: the shots
 * below are the only imagery in the section, so the control reads as a control and the rooms own
 * the eye.
 *
 * Phone: the row scrolls sideways, cards ~70% wide so the next one peeks in. Desktop: the first four
 * in a grid. Every room's picks are already in the payload, so switching costs no request.
 */
export default function ShopByRoomPicker({ rooms }) {
  const [activeSlug, setActiveSlug] = useState(rooms[0].slug);
  const active = rooms.find((r) => r.slug === activeSlug) ?? rooms[0];

  return (
    <div>
      <ul className="flex justify-start gap-2 overflow-x-auto overflow-y-clip no-scrollbar sm:justify-center">
        {rooms.map((room) => {
          const isActive = room.slug === active.slug;
          const Icon = ROOM_ICONS[room.slug];
          return (
            <li key={room.slug} className="shrink-0">
              <button
                type="button"
                onClick={() => setActiveSlug(room.slug)}
                aria-pressed={isActive}
                className={`flex cursor-pointer items-center gap-2 rounded-sm border px-3.5 py-2 text-sm whitespace-nowrap transition-colors ${
                  isActive ? "border-ink bg-ink font-medium text-paper" : "border-line text-ink hover:border-ink"
                }`}
              >
                {Icon && <Icon size={16} strokeWidth={1.5} aria-hidden />}
                {room.label}
              </button>
            </li>
          );
        })}
      </ul>

      {/* key: a new room starts its row from the first card, not wherever the last one was left. */}
      <ul
        key={active.slug}
        aria-label={`Laminates in a ${active.label.toLowerCase()}`}
        className="mt-5 flex snap-x snap-proximity gap-3 overflow-x-auto overflow-y-clip no-scrollbar animate-in fade-in duration-300 lg:mt-7 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible"
      >
        {active.picks.map((pick, i) => (
          <li key={pick.handle} className={`w-[72%] shrink-0 snap-start sm:w-[45%] lg:w-auto ${i >= 4 ? "lg:hidden" : ""}`}>
            <Link href={`/products/${pick.handle}`} prefetch={false} className="group block">
              <span className="relative block aspect-[4/3] overflow-hidden rounded-sm bg-line">
                <Image
                  src={pick.image}
                  alt={`${pick.title} in a ${active.label.toLowerCase()}`}
                  fill
                  sizes="(min-width: 1024px) 25vw, 72vw"
                  className="object-cover transition-transform duration-700 ease-entrance group-hover:scale-[1.03]"
                />
              </span>
              {pick.type && (
                <span className="mt-2.5 block text-[11px] tracking-wide text-subtle uppercase">{pick.type}</span>
              )}
              <span className="mt-0.5 block truncate text-sm text-ink underline-offset-4 group-hover:underline">
                {pick.title}
              </span>
              {pick.price > 0 && (
                <span className="num mt-0.5 block text-sm text-subtle">
                  {rupees(pick.price)}
                  {pick.unit ? `/${pick.unit}` : ""}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-5 text-center lg:mt-7">
        <Link
          href="/collections/laminates"
          prefetch={false}
          className="text-sm font-medium text-action-ink underline decoration-line-strong underline-offset-4 hover:decoration-current"
        >
          Shop all laminates
        </Link>
      </div>
    </div>
  );
}
