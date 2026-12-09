"use client";

import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  TicketPercent,
} from "lucide-react";

import { fetchCustomerCoupons } from "@/lib/api";
import { useRehydrated } from "@/hooks/useRehydrated";
import { openAuthModal } from "@/redux/features/user/userSlice";
import { formatPrice } from "@/utils/formatPrice";
import { unlockText } from "@/lib/offers";

/**
 * "Applicable offers" on the PDP -- Material Depot's idea, done more calmly.
 *
 * A SIDEWAYS ROW OF CARDS, not a vertical list (user, 2026-12-08: the list ran down the buy box and
 * pushed Add to cart off the screen). One card height whatever the count; the next card peeks at
 * the edge so the row says "swipe" without a hint. Native scroll-snap, the same pattern as the
 * home rails -- no carousel library. Desktop gets two small arrows because a mouse does not swipe.
 *
 * Each card is white with a hairline border; the discount figure is set in the display face and is
 * the only large thing on it. The code sits at the bottom in a dashed box, the familiar coupon cue.
 *
 * THREE SOURCES, in this order:
 *   1. The signed-in customer's own scratch-card codes (from the backend, like /account/coupons).
 *      First, because they are the best deal and the one the customer already owns.
 *   2. Store-wide codes marked [PDP] in Shopify, read on the server -- see lib/offers.js.
 *   3. For a guest, an invite to sign up for the scratch card, as the last row.
 *
 * TAP COPIES the code; the cart's coupon field applies it and Shopify decides whether it fits.
 * Nothing here applies a discount, so nothing here can disagree with checkout.
 *
 * The guest invite is rendered until auth state is known (useRehydrated), so the server HTML and
 * the first client render match and most visitors -- guests -- see no shift. A signed-in customer
 * sees it swap for their own codes a moment later.
 */
export default function ProductOffers({ offers = [], variant }) {
  const dispatch = useDispatch();
  const rehydrated = useRehydrated();
  const isAuthenticated = useSelector((state) => state.user.isAuthenticated);
  const accessToken = useSelector((state) => state.user.accessToken);
  const signedIn = rehydrated && isAuthenticated;

  const [mine, setMine] = useState([]);
  const railRef = useRef(null);
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    if (!signedIn || !accessToken) return;
    let cancelled = false;
    fetchCustomerCoupons(accessToken)
      .then((data) => {
        if (cancelled) return;
        setMine(
          (data?.coupons || [])
            .filter((c) => c.active && !c.used && c.code)
            .map((c) => ({
              code: c.code,
              headline: c.amount
                ? `₹${formatPrice(c.amount)} off`
                : "Your discount",
              condition: c.minimumSubtotal
                ? `On orders over ₹${formatPrice(c.minimumSubtotal)}`
                : null,
              minSubtotal: Number(c.minimumSubtotal) || null,
              mine: true,
            })),
        );
      })
      // Offers are a nice-to-have: a backend hiccup shows the public ones and says nothing.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [signedIn, accessToken]);

  const copy = async (code) => {
    // Only claim "copied" when it was -- the clipboard is missing in some webviews, and a false
    // tick loses the customer their code.
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }
    setCopied(code);
    setTimeout(() => setCopied((c) => (c === code ? null : c)), 2000);
  };

  const seen = new Set();
  const rows = [...(signedIn ? mine : []), ...offers].filter((o) =>
    seen.has(o.code) ? false : seen.add(o.code),
  );
  const invite = !signedIn;
  const count = rows.length + (invite ? 1 : 0);

  if (count === 0) return null;

  // One card's width plus the gap, so each press lands on the next card's snap point.
  const page = (dir) => {
    const rail = railRef.current;
    const card = rail?.firstElementChild;
    if (!rail || !card) return;
    rail.scrollBy({ left: dir * (card.offsetWidth + 12), behavior: "smooth" });
  };

  const card =
    "flex w-[15.5rem] shrink-0 snap-start flex-col rounded-sm border bg-surface p-4";

  return (
    <div className="mt-5 border-t border-line pt-5">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-medium text-ink">
          <TicketPercent
            size={14}
            strokeWidth={1.5}
            className="shrink-0 text-subtle"
            aria-hidden="true"
          />
          Offers for you
          <span className="num font-normal text-subtle">· {count}</span>
        </p>
        {count > 2 && (
          <div className="hidden items-center gap-1.5 lg:flex">
            {[
              [-1, ChevronLeft, "Previous offers"],
              [1, ChevronRight, "More offers"],
            ].map(([dir, Icon, label]) => (
              <button
                key={dir}
                type="button"
                onClick={() => page(dir)}
                aria-label={label}
                className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-subtle transition-colors hover:border-line-strong hover:text-ink"
              >
                <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* -mx/px on mobile lets the row run to the screen edge, so the peeking card is cut by the
          SCREEN, not by the buy box padding -- that cut is what reads as "more this way". */}
      <ul
        ref={railRef}
        className="-mx-[clamp(1rem,3vw,2.5rem)] mt-3 flex snap-x snap-mandatory scroll-px-[clamp(1rem,3vw,2.5rem)] gap-3 overflow-x-auto overflow-y-clip px-[clamp(1rem,3vw,2.5rem)] pb-1 no-scrollbar lg:mx-0 lg:scroll-px-0 lg:px-0"
      >
        {rows.map((o) => {
          const unlock = unlockText(o, variant);
          return (
            <li key={o.code} className={`${card} border-line`}>
              <div className="flex items-start justify-between gap-2">
                <p className="num font-display text-xl leading-none tracking-[-0.02em] text-ink">
                  {o.headline}
                </p>
                {o.mine && (
                  <span className="shrink-0 rounded-sm bg-good-wash px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-good">
                    Yours
                  </span>
                )}
              </div>
              {o.perk && (
                <p className="mt-1.5 text-xs font-medium text-good">
                  + {o.perk}
                </p>
              )}
              <p className="num mt-1.5 text-xs leading-snug text-subtle">
                {[o.condition || "On any order", o.ends]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {unlock && (
                <p className="num mt-0.5 text-xs text-meta">{unlock}</p>
              )}

              {/* The whole strip is the button; its width never changes on copy -- only the label
                  and icon swap -- so nothing moves under the customer's thumb. */}
              <div className="mt-auto pt-3.5">
                <button
                  type="button"
                  onClick={() => copy(o.code)}
                  aria-label={`Copy code ${o.code}`}
                  className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-sm border border-dashed border-line-strong px-3 text-xs transition-colors hover:border-ink"
                >
                  <span className="num font-medium tracking-wide text-ink">
                    {o.code}
                  </span>
                  <span
                    className={`flex items-center gap-1 ${copied === o.code ? "text-good" : "text-subtle"}`}
                  >
                    {copied === o.code ? (
                      <Check size={13} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Copy size={13} strokeWidth={1.5} aria-hidden="true" />
                    )}
                    {copied === o.code ? "Copied" : "Copy"}
                  </span>
                </button>
              </div>
            </li>
          );
        })}

        {invite && (
          <li className={`${card} border-line-strong`}>
            <button
              type="button"
              onClick={() =>
                dispatch(
                  openAuthModal({ mode: "signup", source: "pdp-offers" }),
                )
              }
              className="group flex h-full w-full cursor-pointer flex-col text-left"
            >
              <Gift
                size={18}
                strokeWidth={1.5}
                className="text-action-ink"
                aria-hidden="true"
              />
              <span className="num mt-2 block font-display text-xl leading-none tracking-[-0.02em] text-ink">
                ₹250–₹750 off
              </span>
              <span className="mt-1.5 block text-xs leading-snug text-subtle">
                Your first order. Sign up and scratch a card to reveal yours.
              </span>
              <span className="mt-auto flex items-center gap-1.5 pt-3.5 text-xs font-medium text-action-ink">
                Sign up
                <ArrowRight
                  size={14}
                  strokeWidth={1.75}
                  className="transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          </li>
        )}
      </ul>

      {rows.length > 0 && (
        <p className="mt-2 text-[11px] text-meta">
          Tap a code to copy it, then apply it in your cart.
        </p>
      )}

      {/* Announces the copy to screen readers; the label swap is visual. */}
      <span className="sr-only" aria-live="polite">
        {copied ? `Code ${copied} copied` : ""}
      </span>
    </div>
  );
}
