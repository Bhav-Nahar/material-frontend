"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Pagination } from "swiper/modules";
import { promoClickName, pushPromoClick } from "@/lib/gtm";
import "swiper/css";
import "swiper/css/pagination";

/**
 * Shop by type's cards, laid out the way lucirajewelry.com lays out its "Shop Diamond Jewellery
 * Online" block (user, 2026-12-02):
 *   desktop -- a 4-column grid, every card visible;
 *   phone   -- a swiper whose every PAGE is a 2x2 grid, dots underneath. Four to a page keeps the
 *              cards big enough to read the surface, and two pages is the whole range.
 * The card is theirs too: full-bleed photo, a dark fade at the foot, the name in white bottom-left,
 * a round arrow bottom-right. Radius stays ours (rounded-sm, §06).
 */
const PER_PAGE = 4;

export default function ShopByTypeGrid({ types }) {
  const pages = [];
  for (let i = 0; i < types.length; i += PER_PAGE) pages.push(types.slice(i, i + PER_PAGE));

  return (
    <>
      <ul className="hidden grid-cols-4 gap-4 lg:grid xl:gap-5">
        {types.map((t, i) => (
          <li key={t.handle}>
            <TypeCard type={t} sizes="25vw" priority={i < 4} />
          </li>
        ))}
      </ul>

      <div className="lg:hidden">
        <Swiper
          modules={[Pagination]}
          slidesPerView={1}
          spaceBetween={12}
          pagination={{ el: ".shop-by-type-dots", clickable: true }}
        >
          {pages.map((page, p) => (
            <SwiperSlide key={p}>
              <ul className="grid grid-cols-2 gap-3">
                {page.map((t) => (
                  <li key={t.handle}>
                    <TypeCard type={t} sizes="50vw" />
                  </li>
                ))}
              </ul>
            </SwiperSlide>
          ))}
        </Swiper>
        {/* Dots below the cards, not on them -- over a photo they compete with the labels. */}
        <div className="shop-by-type-dots mt-4 flex justify-center gap-1.5 [&_.swiper-pagination-bullet]:m-0! [&_.swiper-pagination-bullet]:h-1.5 [&_.swiper-pagination-bullet]:w-1.5 [&_.swiper-pagination-bullet]:rounded-full [&_.swiper-pagination-bullet]:bg-line-strong [&_.swiper-pagination-bullet]:opacity-100 [&_.swiper-pagination-bullet]:transition-all [&_.swiper-pagination-bullet-active]:w-5 [&_.swiper-pagination-bullet-active]:bg-ink" />
      </div>
    </>
  );
}

function TypeCard({ type, sizes, priority = false }) {
  return (
    <Link
      href={`/collections/${type.handle}`}
      prefetch={false}
      onClick={() => pushPromoClick(promoClickName("shopByType", type.title))}
      className="group relative block aspect-[313/362] overflow-hidden rounded-sm bg-line"
    >
      {type.image && (
        <Image
          src={type.image}
          alt=""
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover transition-transform duration-700 ease-entrance group-hover:scale-[1.04]"
        />
      )}
      {/* The fade is what lets white type sit on a pale studio shot. Bottom third only, so the
          surface itself stays unshaded. */}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 lg:p-4">
        <span className="min-w-0">
          <span className="block text-sm font-medium leading-tight text-white lg:text-lg">{type.title}</span>
          {/* Phone cards are ~170px wide: the price would wrap to a second line, so they get the count
              alone. */}
          <span className="num mt-0.5 block text-[11px] text-white/75 lg:hidden">{type.metaShort}</span>
          <span className="num mt-0.5 hidden text-xs text-white/75 lg:block">{type.meta}</span>
        </span>
        {/* OUR control-on-a-photo, not Lucira's outlined circle: the same frosted square as the
            product card's gallery arrows and the hero's (ProductCard CONTROL) -- 2px radius,
            white at 60% over a blur, charcoal 1.5 stroke. Hover firms the plate to solid and
            nudges the arrow, the way the page's other "go" arrows move. */}
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-surface/60 text-ink backdrop-blur-md transition-colors duration-300 group-hover:bg-surface lg:h-9 lg:w-9">
          <ArrowRight
            aria-hidden
            size={16}
            strokeWidth={1.5}
            className="transition-transform duration-300 ease-entrance group-hover:translate-x-0.5"
          />
        </span>
      </span>
    </Link>
  );
}
