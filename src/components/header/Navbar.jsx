"use client";

import { useState, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import Wordmark from "./Wordmark";
import { transformMenuData } from "@/lib/menus";

export default function Navbar({ hideTop, menuData }) {
  const MEGA_MENU = useMemo(() => transformMenuData(menuData), [menuData]);
  const [activeMenu, setActiveMenu] = useState(null);
  const pathname = usePathname();
  const timeoutRef = useRef(null);

  const handleEnter = (index) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (activeMenu !== null) {
      setActiveMenu(index);
    } else {
      timeoutRef.current = setTimeout(() => {
        setActiveMenu(index);
      }, 150);
    }
  };

  const handleLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  };

  const closeMenu = () => {
    clearTimeout(timeoutRef.current);
    setActiveMenu(null);
  };

  const hasDropdown = (menu) =>
    menu.type === "mega" || menu.type === "image-grid";

  const activeMenuPath = [...MEGA_MENU]
    .filter(
      (menu) => {
        const href = menu.href;
        if (!href || href === "#") return false;
        if (href === "/" && pathname === "/") return true;
        if (href !== "/" && pathname.startsWith(href + "/")) return true;
        return pathname === href;
      }
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const currentActiveHref =
    pathname === "/"
      ? "/"
      : pathname === activeMenuPath
      ? activeMenuPath
      : MEGA_MENU.find((m) => m.href === pathname)?.href ||
        activeMenuPath;

  return (
    <nav className="relative bg-white border-b border-gray-100 z-[90]">
      <div className="container-main relative flex items-center min-h-[40px] justify-center">
        {/* Sticky Logo - Absolute positioned to align with main logo */}
        {/* ponytail: matches container-main's own clamp gutter, not the jewelry build's flat
            68px -- the two wordmarks cross-fade, so any x mismatch reads as a flicker. */}
        <div className="absolute left-[clamp(1rem,3vw,2.5rem)] top-1/2 -translate-y-1/2">
          {/* ponytail: opacity only. The scale ramp moved the mark ~14px sideways while
              MainHeader's copy was still fading out, so the two read as two logos. */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: hideTop ? 1 : 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className={cn(
              "overflow-hidden flex-shrink-0",
              hideTop ? "pointer-events-auto" : "pointer-events-none"
            )}
          >
            <Wordmark href="/" />

          </motion.div>
        </div>

        {/* Navigation Menu - Stays centered. Tighter below xl: nine items at full size run under the
            sticky logo at 1024px. */}
        <ul className="flex items-center lg:text-xs xl:text-sm uppercase transition-all duration-300 gap-4 xl:gap-8">
          {MEGA_MENU.map((menu, index) => {
            const isActive =
              pathname === menu.href ||
              currentActiveHref === menu.href;

            const isHovered = activeMenu === index;

            const isClickable = menu.href && menu.href !== "#";

            return (
              <li
                key={menu.label}
                onMouseEnter={() => handleEnter(index)}
                onMouseLeave={handleLeave}
                // Keyboard parity with the hover handlers: blur only counts as "left" when focus
                // has moved outside the item, and Escape closes the dropdown outright.
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) handleLeave();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") closeMenu();
                }}
                className="relative"
              >
                {isClickable ? (
                  <Link
                    href={menu.href}
                    prefetch={false}
                    onClick={closeMenu}
                    onFocus={() => handleEnter(index)}
                    aria-expanded={hasDropdown(menu) ? activeMenu === index : undefined}
                    className={cn(
                      "block py-4 tracking-normal transition-all duration-200 uppercase text-[13px] xl:text-sm leading-none font-medium",
                      isActive || isHovered
                        ? "text-primary"
                        : "text-gray-900 hover:text-primary",
                      isActive ? "font-semibold" : "font-medium"
                    )}
                  >
                    {menu.label}
                  </Link>
                ) : (
                  <span
                    className={cn(
                      "block py-4 tracking-normal transition-all duration-200 uppercase text-[13px] xl:text-sm leading-none font-medium cursor-default",
                      isActive || isHovered
                        ? "text-primary"
                        : "text-gray-900",
                      isActive ? "font-semibold" : "font-medium"
                    )}
                  >
                    {menu.label}
                  </span>
                )}

                {/* Underline */}
                {(isHovered || (isActive && activeMenu === null)) && (
                  <motion.div
                    layoutId="nav-underline"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <AnimatePresence>
        {activeMenu !== null &&
          hasDropdown(MEGA_MENU[activeMenu]) && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.2 }}
              onMouseEnter={() => handleEnter(activeMenu)}
              onMouseLeave={handleLeave}
              // Tabbing into the panel must cancel the close timer the trigger's blur started.
              onFocus={() => handleEnter(activeMenu)}
              className="absolute left-0 top-full w-full bg-white shadow-xl z-50 border-t border-gray-200"
            >
            <div className="container-main mx-auto py-8">
              {(() => {
                const menu = MEGA_MENU[activeMenu];

                const baseCols = menu.columns?.length || 0;
                const hasFeaturedItems = menu.featured?.items?.length > 0 || (Array.isArray(menu.featured) && menu.featured.length > 0);
                const featuredCol = hasFeaturedItems ? 1 : 0;
                const cardCols = menu.cards?.length || 0;

                const typePanel =
                  menu.type === "mega" &&
                  menu.columns?.length > 0 &&
                  !menu.columns.some((c) => /style|type/i.test(c.title ?? "")) &&
                  !hasFeaturedItems &&
                  cardCols === 0;

                const isImageOnly =
                  menu.type === "image-grid" ||
                  (baseCols === 0 && cardCols > 0);

                // Two short columns share a track where there is a type grid to make room for: price
                // sits under look, size under thickness.
                const tracks = (menu.columns ?? []).reduce((out, col) => {
                  if (!typePanel && out.length && /price|size/i.test(col.title ?? "")) out.at(-1).push(col);
                  else out.push([col]);
                  return out;
                }, []);

                let gridTemplate;

                if (isImageOnly) {
                  const totalCols = baseCols + (menu.featured ? 1 : 0) + cardCols || 1;
                  gridTemplate = `repeat(${totalCols}, minmax(0, 1fr))`;
                } else {
                  // Dynamically calculate weights for each column
                  const weights = [];
                  
                  if (hasFeaturedItems) weights.push(1.2); 

                  tracks.forEach(([col]) => {
                    const title = col.title?.toLowerCase();
                    // The picture-led column ("Shop by type", the jewelry build's "Shop by style")
                    // is the wide one, three across -- Lucira's hierarchy. Colour is two across.
                    const isByStyle = /style|type/.test(title ?? "");
                    weights.push(isByStyle ? 2.6 : /colou?r/.test(title ?? "") ? 2 : 1);
                  });

                  for (let i = 0; i < cardCols; i++) {
                    weights.push(1.5); 
                  }

                  gridTemplate = weights.map(w => `minmax(0, ${w}fr)`).join(" ");

                  // A TYPE's panel (Solid Colour, Acrylic...) has a few short columns and no type
                  // grid. Spread over the full width they leave 600px gaps, so they get fixed
                  // widths, and the type's own "View all" card fills the right.
                  if (typePanel) {
                    gridTemplate = [
                      ...menu.columns.map((col) => (/colou?r/i.test(col.title ?? "") ? "380px" : "220px")),
                      "minmax(0, 1fr)",
                    ].join(" ");
                  }
                }

                /* IMAGE GRID */
                if (isImageOnly) {
                  const allItems = menu.items || menu.cards || [];
                  const quickLinks = menu.quickLinks || [];
                  // Collections whose quick-link tile is desktop-only replace
                  // their big image card here (e.g. Cotton Candy).
                  const items = quickLinks.length
                    ? allItems.filter(
                        (it) => !quickLinks.some((q) => q.desktopOnly && q.href === it.href)
                      )
                    : allItems;
                  const imageGridTemplate = quickLinks.length
                    ? `repeat(${items.length}, minmax(0, 1fr)) minmax(0, 1.15fr)`
                    : gridTemplate;
                  return (
                    <div
                      className="grid gap-x-6"
                      style={{ gridTemplateColumns: imageGridTemplate }}
                    >
                      {items.map((item, i) => (
                        <Link
                          key={i}
                          href={item.href || "#"}
                          prefetch={false}
                          onClick={closeMenu}
                          className="group relative block overflow-hidden rounded-md"
                        >
                          <div className="relative aspect-[4/4] w-full overflow-hidden rounded-md bg-zinc-100">
                            <Image
                              src={item.image}
                              alt={item.title}
                              fill
                              priority={true}
                              unoptimized={item.image?.includes("cdn.shopify.com")}
                              className="object-cover transition duration-500 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
                          </div>

                          <div className="absolute bottom-4 left-4 right-12 text-white">
                            <p className="text-lg font-semibold">
                              {item.title}
                            </p>
                            <p className="text-xs mt-1 opacity-90 w-[90%]">
                              {item.subtitle || item.description}
                            </p>
                          </div>

                          <div className="absolute bottom-4 right-4">
                            <div className="flex lg:w-8 lg:h-8 xl:h-10 xl:w-10 items-center justify-center rounded-full border border-white text-white group-hover:bg-white group-hover:text-black">
                              <ArrowRight size={18} strokeWidth={1.5} />
                            </div>
                          </div>
                        </Link>
                      ))}

                      {quickLinks.length > 0 && (
                        <div className="grid grid-cols-2 auto-rows-fr gap-3">
                          {quickLinks.map((link, i) => (
                            <Link
                              key={i}
                              href={link.href || "#"}
                              prefetch={false}
                              onClick={closeMenu}
                              className="flex items-center gap-2.5 rounded-lg bg-paper px-3 py-2.5 hover:bg-line transition-colors"
                            >
                              <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full">
                                <Image
                                  src={link.image}
                                  alt={link.label}
                                  fill
                                  unoptimized={link.image?.includes("cdn.shopify.com")}
                                  className="object-contain"
                                />
                              </span>
                              <span className="text-sm font-medium text-zinc-900 leading-snug">
                                {link.label}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                /* MEGA MENU */
                const featuredIn = menu.featured?.featuredIn || menu.featuredIn;

                return (
                  <div className="flex flex-col">
                    <div
                      className="grid gap-x-4"
                      style={{ gridTemplateColumns: gridTemplate }}
                    >
                      {/* FEATURED */}
                      {hasFeaturedItems && (
                        <div className="pr-6 border-r border-zinc-100 min-h-[250px]">
                          <h4 className="mb-6 font-semibold text-base leading-none text-black uppercase">
                            {menu.featured.title || "Featured"}
                          </h4>
                          <ul className="space-y-4">
                            {(menu.featured.items || (Array.isArray(menu.featured) ? menu.featured : [])).map((item, i) => (
                              <li key={i}>
                                <Link href={item.href || "#"} prefetch={false} onClick={closeMenu} className="group block">
                                  <span className="text-base font-medium text-zinc-900 group-hover:text-primary transition-colors">{item.label}</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* TEXT COLUMNS (RESTORED ICON LOGIC) */}
                      {tracks.map((track, t) => (
                        <div key={t} className="space-y-8">
                      {track.map((col, i) => {
                        const title = col.title?.toLowerCase();
                        /* Lucira's spacing, in three weights (user, 2026-12-02):
                             - the MAIN column (type): 48px swatches, three across, a 72px row pitch;
                             - a swatch column (colour): 24px chips in a list, 40px pitch;
                             - a text column (finish, thickness, size): words only, 40px pitch.
                           Nothing touches: the air between rows is what makes 30 links scannable. */
                        const isGridCol = /style|type/.test(title ?? "");
                        const hasPics = col.type === "icon";

                        return (
                          <div key={i} className={cn(isGridCol && "pr-10")}>
                            <h4 className="mb-5 text-sm font-semibold uppercase leading-none tracking-wide text-black">
                              {col.title}
                            </h4>

                            <ul className={cn(
                              "font-medium text-zinc-500",
                              isGridCol
                                ? "grid grid-cols-2 gap-x-6 gap-y-6 xl:grid-cols-3"
                                : /colou?r/.test(title ?? "")
                                  ? "grid grid-cols-2 gap-x-3 gap-y-4 xl:gap-x-6"
                                  : "space-y-4"
                            )}>
                              {col.items.map((item, j) => {
                                const isArticle = item.href?.includes("/blogs/") || item.href?.includes("/pages/");
                                const pic = !isArticle && hasPics && (item.menuIcon || item.megaMenuImage || item.icon);
                                return (
                                  <li key={j}>
                                    <Link
                                      href={item.href || "#"}
                                      prefetch={false}
                                      onClick={closeMenu}
                                      className={cn("group flex items-center", isGridCol ? "gap-3.5" : "gap-3")}
                                    >
                                      {/* Decorative -- the label beside it names the link. Studio shots
                                          are cropped in on the sheet (item.zoom). */}
                                      {pic ? (
                                        <span
                                          className={cn(
                                            "relative shrink-0 overflow-hidden rounded-sm bg-line ring-1 ring-line",
                                            isGridCol ? "h-12 w-12" : "h-6 w-6"
                                          )}
                                        >
                                          <Image
                                            src={pic}
                                            alt=""
                                            fill
                                            sizes={isGridCol ? "48px" : "24px"}
                                            loading="lazy"
                                            className={cn(
                                              "object-cover transition-transform duration-500",
                                              item.zoom ? "origin-[44%_50%] scale-[2.8] group-hover:scale-[3]" : "group-hover:scale-110"
                                            )}
                                          />
                                        </span>
                                      ) : null}

                                      <span className="text-sm text-zinc-900 transition-colors group-hover:text-primary">{item.label}</span>
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        );
                      })}
                        </div>
                      ))}

                      {/* "View all": the type's room look (or full studio shot), its name, the
                          facts that set it apart, one action. */}
                      {typePanel && menu.banner?.image && (
                        <Link
                          href={menu.href}
                          prefetch={false}
                          onClick={closeMenu}
                          className="group block w-full max-w-[300px] self-start justify-self-end"
                        >
                          <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-zinc-100">
                            <Image
                              src={menu.banner.image}
                              alt=""
                              fill
                              sizes="300px"
                              className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                            />
                          </div>
                          <p className="mt-3 font-display text-lg normal-case leading-tight tracking-[-0.01em] text-ink">
                            {menu.label}
                          </p>
                          {menu.banner.subtitle && (
                            <p className="mt-1 text-xs normal-case text-meta">{menu.banner.subtitle}</p>
                          )}
                          <span className="mt-3 inline-flex items-center gap-2 border-b border-ink pb-0.5 text-sm font-medium normal-case text-ink transition-colors group-hover:border-primary group-hover:text-primary">
                            View all {menu.label}
                            <ArrowRight size={15} strokeWidth={1.5} className="transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </Link>
                      )}

                      {/* CARDS (UNCHANGED UI) */}
                      {menu.cards?.map((card, i) => (
                        <div key={i} className="col-span-1">
                          <Link
                            href={card.href || "#"}
                            prefetch={false}
                            onClick={closeMenu}
                            className="group relative block"
                          >
                            <div className="relative aspect-square overflow-hidden rounded-md bg-zinc-100">
                              <Image
                                src={card.image}
                                alt={card.title}
                                fill
                                priority={true}
                                unoptimized={card.image?.includes("cdn.shopify.com")}
                                className="object-cover transition-opacity duration-300"
                              />
                              <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
                            </div>

                            <div className="absolute bottom-4 left-4 text-white">
                              <p className="text-lg font-semibold">{card.title}</p>
                              <p className="text-sm opacity-90">{card.subtitle}</p>
                            </div>

                            <div className="absolute bottom-4 right-4">
                              <div className="flex lg:h-8 lg:w-8 xl:h-10 xl:w-10 items-center justify-center rounded-full border border-white text-white group-hover:bg-white group-hover:text-black">
                                <ArrowRight size={18} strokeWidth={1.5} />
                              </div>
                            </div>
                          </Link>
                        </div>
                      ))}
                    </div>

                    {/* FEATURED IN BOTTOM STRIP */}
                    {featuredIn && (
                      <div className="mt-10 pt-8 border-t border-zinc-100">
                        <div className="flex items-center gap-8">
                          <h4 className="font-semibold text-sm leading-none text-zinc-400 uppercase tracking-widest shrink-0">
                            {featuredIn.title}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
                            {featuredIn.items.map((item, i) => (
                              <Link key={i} href={item.href || "#"} prefetch={false} onClick={closeMenu} className="flex items-center gap-3 group">
                                {item.icon && (
                                  <div className="relative h-10 w-10 rounded-full bg-zinc-50 flex items-center justify-center overflow-hidden border border-transparent group-hover:border-primary transition-all">
                                    <Image 
                                      src={item.icon} 
                                      alt={item.label} 
                                      fill 
                                      unoptimized={item.icon?.includes("cdn.shopify.com")}
                                      className="object-contain p-2" 
                                    />
                                  </div>
                                )}
                                <span className="text-sm text-zinc-600 font-semibold group-hover:text-primary uppercase transition-colors whitespace-nowrap tracking-wide">
                                  {item.label}
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
