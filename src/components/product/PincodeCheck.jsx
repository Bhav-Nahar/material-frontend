"use client";

import { useId } from "react";
import { Check, MapPin } from "lucide-react";

import { STOCK_DELIVERY_DAYS, checkPincode } from "@/lib/delivery";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { WHATSAPP_NUMBER } from "@/data/footer";

/**
 * "Do you deliver to me?" -- asked and answered on the page, which is the whole point. Material
 * Depot puts this on the PDP for the same reason: a buyer who cannot find out until checkout
 * assumes the answer is no and leaves.
 *
 * It answers SERVICEABILITY and the shop's confirmed stock window (STOCK_DELIVERY_DAYS), not a
 * calendar date -- see the note in lib/delivery.js. What it says is true: inside the MMR, and for an
 * in-stock variant the 2-3 day window; made to order gets no window (that split is Shopify's own
 * availability, not a guess).
 *
 * Controlled from ProductPage so the buy box and the buy sheet show the same answer -- a customer
 * who checked a pincode in one should not have to type it again in the other.
 *
 * ponytail: no API, no debounce, no geolocation. Six digits and a prefix test.
 */
export default function PincodeCheck({ pincode, onPincode, inStock }) {
  const result = checkPincode(pincode);
  // htmlFor/id rather than a bare <label>: the label sits OUTSIDE the bordered box (the border is on
  // a wrapper, so the input cannot be nested inside the label without the label owning the frame), and
  // an unassociated <label> is one that does not focus the field when tapped -- on a phone, where the
  // label is a bigger target than the field, that is the difference between the control working and
  // not. useId keeps it unique if this ever renders twice on one page.
  const id = useId();

  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-2 text-xs font-medium text-ink">
        <MapPin size={14} strokeWidth={1.5} className="shrink-0 text-subtle" />
        Check delivery
      </label>

      {/* A BOXED field, not an underline. The underline version read as a line of text rather than
          something to type in -- on a page where every other row is also label-above-value, the one
          control the customer has to fill in was the least visible thing in the buy box. A full
          border says "field", and the focus ring is the action colour so the state change is obvious.

          There is no Check BUTTON on purpose: the answer appears the moment the sixth digit lands, so
          a button would be a click that changes nothing. */}
      <div className="mt-2 flex items-center gap-2 rounded-sm border border-line-strong bg-surface px-3 py-2.5 transition-colors focus-within:border-action">
        <input
          id={id}
          name="pincode"
          type="text"
          inputMode="numeric"
          // Six characters and digits only, so the field cannot hold something the check will
          // reject. maxLength rather than type="number", which lets a phone paste "400-001" in.
          maxLength={6}
          value={pincode}
          onChange={(e) => onPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="Enter 6-digit pincode"
          className="num w-full min-w-0 bg-transparent text-sm text-ink outline-none placeholder:text-meta"
        />
      </div>

      {/* Nothing is claimed until six digits are in -- a half-typed pincode gets silence, not a
          red error, because the customer is not wrong yet. */}
      {/* ONE line, not two (user, 2026-12-08): where and when, read together. The freight
          sentence is gone from here because the line under Add to cart already says it, and the
          same promise twice in one buy box reads as padding. */}
      {result.status === "serviceable" && (
        <p className="mt-2.5 flex items-start gap-2 text-xs text-good">
          <Check size={14} strokeWidth={2} className="mt-px shrink-0" aria-hidden="true" />
          {inStock ? (
            <span>
              Delivers to <span className="num">{result.pincode}</span> in{" "}
              <span className="font-semibold">{STOCK_DELIVERY_DAYS}</span>
            </span>
          ) : (
            <span>
              We deliver to <span className="num">{result.pincode}</span>
              <span className="text-subtle"> · made to order, we’ll confirm the lead time</span>
            </span>
          )}
        </p>
      )}

      {result.status === "outside" && (
        <p className="mt-2.5 text-xs text-warn">
          We don’t deliver to <span className="num">{result.pincode}</span> yet.{" "}
          {WHATSAPP_NUMBER ? (
            <a
              href={buildWhatsappLink(WHATSAPP_NUMBER, [
                `Hi Texture House, do you deliver to ${result.pincode}?`,
              ])}
              target="_blank"
              rel="noopener noreferrer"
              className="text-action-ink underline underline-offset-4"
            >
              Ask us if we can arrange freight
            </a>
          ) : (
            "Ask us if we can arrange freight."
          )}
        </p>
      )}
    </div>
  );
}
