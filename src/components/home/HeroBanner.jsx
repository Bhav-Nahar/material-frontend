"use client";

import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Pagination, Autoplay } from "swiper/modules";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useId, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";
import { gtmPromotion, pushPromoClick, pushPromoView } from "@/lib/gtm";

import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

/** One slide's markup, shared by the single-banner and carousel paths so they cannot drift. */
function SlideBody({ slide, index }) {
  return (
    <Link
      prefetch={false}
      href={slide.url || "/"}
      className="block w-full"
      onClick={() => pushPromoClick(gtmPromotion(slide, index))}
    >
      <div className="relative w-full">
        {/* Desktop Image */}
        <div className="media-bed relative hidden aspect-hero w-full lg:block">
          <Image
            loader={shopifyLoader}
            src={slide.desktopImage}
            alt={slide.alt || slide.name || "Hero Banner"}
            fill
            priority={index === 0}
            loading={index === 0 ? "eager" : "lazy"}
            className="object-cover object-center"
            sizes="100vw"
            draggable={false}
          />
        </div>

        {/* Mobile Image */}
        <div className="media-bed relative block aspect-hero-mobile w-full lg:hidden">
          <Image
            loader={shopifyLoader}
            src={slide.mobileImage || slide.desktopImage}
            alt={slide.alt || slide.name || "Hero Banner Mobile"}
            fill
            priority={index === 0}
            loading={index === 0 ? "eager" : "lazy"}
            className="object-cover object-center"
            sizes="100vw"
            draggable={false}
          />
        </div>

        {/* Text Overlay for Image Slides */}
        {(slide.title || slide.subtitle) && (
          <div className="absolute inset-0 flex flex-col items-center justify-end pb-12 md:pb-24 bg-black/5 z-10">
            <div className="text-center text-white px-4">
              {slide.title && (
                <h2 className="text-3xl md:text-5xl font-semibold uppercase tracking-[0.1em] mb-4 drop-shadow-2xl">
                  {slide.title}
                </h2>
              )}
              {slide.subtitle && (
                <p className="text-[10px] md:text-xs font-bold uppercase tracking-[0.3em] underline underline-offset-[12px] decoration-white/60 hover:decoration-white transition-all drop-shadow-xl cursor-pointer">
                  {slide.subtitle}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </Link>
  );
}

export default function HeroBanner({ slides = [] }) {
  const id = useId().replace(/:/g, "");
  const paginationElClass = `pagination-${id}`;

  /**
   * promoView (GA4 view_promotion): the first banner as the page loads, then each further slide
   * the first time the carousel shows it. Once per slide per page view -- a 5-second autoplay
   * looping for a minute is not twelve views of the same campaign.
   */
  const seenRef = useRef(new Set());
  const viewSlide = useCallback(
    (index) => {
      const slide = slides?.[index];
      if (!slide || seenRef.current.has(index)) return;
      seenRef.current.add(index);
      pushPromoView([gtmPromotion(slide, index)]);
    },
    [slides],
  );
  // A video banner replaces the carousel and shows only itself, wherever it sits in the list.
  const firstShown = Math.max(0, (slides ?? []).findIndex((slide) => slide.type === "video"));
  useEffect(() => viewSlide(firstShown), [viewSlide, firstShown]);

  // Desktop 123/44 = 2.7955 (CaratLane, measured live). Mobile 1:1 square.
  const bannerHeightClasses = "w-full";

  if (!slides || slides.length === 0) return null;

  // Check if there is any video in the data
  const videoSlide = slides.find(slide => slide.type === 'video');

  // If a video is present, show ONLY the first video and remove Swiper
  if (videoSlide) {
    return (
      <div className="w-full bg-white">
        <div className={`relative w-full overflow-hidden ${bannerHeightClasses}`}>
          <Link 
            prefetch={false} 
            href={videoSlide.url || '/'}
            className="block w-full"
            onClick={() => pushPromoClick(gtmPromotion(videoSlide, firstShown))}
          >
            <div className="relative w-full">
              {/* Desktop Video */}
              <video
                src={videoSlide.desktopImage}
                autoPlay
                loop
                muted
                playsInline
                className="hidden lg:block w-full h-auto object-cover object-center"
              />
              {/* Mobile Video */}
              <video
                src={videoSlide.mobileImage || videoSlide.desktopImage}
                autoPlay
                loop
                muted
                playsInline
                className="block lg:hidden w-full h-auto object-cover object-center"
              />

              {/* Text Overlay */}
              {(videoSlide.title || videoSlide.subtitle) && (
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-12 md:pb-12 bg-black/5">
                  <div className="text-center text-white px-4">
                    {videoSlide.title && (
                      <h2 className="text-3xl md:text-5xl font-semibold uppercase tracking-[1px] mb-4 drop-shadow-2xl">
                        {videoSlide.title}
                      </h2>
                    )}
                    {videoSlide.subtitle && (
                      <p className="text-[10px] md:text-xs font-bold uppercase tracking-[0.3em] underline underline-offset-[12px] decoration-white/60 hover:decoration-white transition-all drop-shadow-xl cursor-pointer">
                        {videoSlide.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Link>
        </div>
      </div>
    );
  }

  // ONE slide needs no carousel: Swiper with loop+autoplay on a single slide logs warnings, runs
  // timers for nothing, and draws two arrows that do nothing and one lone pagination dot.
  if (slides.length === 1) {
    const slide = slides[0];
    return (
      <div className="w-full bg-white">
        <div className={`relative w-full overflow-hidden ${bannerHeightClasses}`}>
          <SlideBody slide={slide} index={0} />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-white">
      <div
        className={`relative w-full overflow-hidden group ${bannerHeightClasses}`}
      >
        <Swiper
          modules={[Navigation, Pagination, Autoplay]}
          slidesPerView={1}
          loop={true}
          autoHeight={true}
          autoplay={{
            delay: 5000,
            disableOnInteraction: false,
            // WCAG 2.2.2: auto-advancing content needs a way to hold still.
            pauseOnMouseEnter: true,
          }}
          navigation={{
            nextEl: ".hero-next",
            prevEl: ".hero-prev",
          }}
          pagination={{
            el: `.${paginationElClass}`,
            clickable: true,
          }}
          className="w-full"
          onSlideChange={(swiper) => viewSlide(swiper.realIndex)}
        >
          {slides.map((slide, index) => (
            <SwiperSlide key={slide.id || index}>
              <SlideBody slide={slide} index={index} />
            </SwiperSlide>
          ))}
        </Swiper>

        {/* Navigation Buttons */}
        {/* Charcoal, like the card controls: these sit on a photograph, and a white plate over a
            pale banner is barely an edge. Controls on the page itself stay white. */}
        <button aria-label="Previous slide" className="hero-prev absolute left-4 top-1/2 -translate-y-1/2 z-20 hidden md:flex w-12 h-12 rounded-sm bg-surface/60 backdrop-blur-md items-center justify-center text-ink hover:bg-surface transition-colors duration-300">
          <ChevronLeft size={24} />
        </button>

        <button aria-label="Next slide" className="hero-next absolute right-4 top-1/2 -translate-y-1/2 z-20 hidden md:flex w-12 h-12 rounded-sm bg-surface/60 backdrop-blur-md items-center justify-center text-ink hover:bg-surface transition-colors duration-300">
          <ChevronRight size={24} />
        </button>

        {/* Pagination */}
        <div className="absolute bottom-4 left-0 right-0 z-20 md:bottom-8 flex justify-center">
          <div
            className={`${paginationElClass} flex items-center justify-center gap-2`}
          />
        </div>
      </div>
    </div>
  );
}
