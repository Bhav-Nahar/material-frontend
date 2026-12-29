import { Phone } from "lucide-react";

import { FOOTER_CONTACT } from "@/data/footer";
import BackToTop from "./BackToTop";
import FloatingWhatsapp from "./FloatingWhatsapp";

/**
 * WhatsApp and call, parked bottom-right on every shop page.
 *
 * Two links and nothing else -- no expanding FAB, no live-chat widget, no unread badge. The
 * jewelry build's version carries all of that because it wraps Zoho SalesIQ; there is no chat
 * provider here, so the toggle would only be a lid over two buttons that already fit on screen.
 *
 * The WhatsApp bubble shows on the product page too (user, 2026-12-12), after being dropped there
 * on 2026-08-22 as a duplicate of the sticky bar's product-specific WhatsApp icon.
 *
 * On a phone it sits near the bottom edge, and rises 5.5rem while a fixed bottom bar is up (PLP
 * filter/sort, PDP buy bar -- both roughly 4rem tall): they set body[data-bottom-bar], see
 * globals.css. From lg those bars are gone or move to the top.
 *
 * The WhatsApp message depends on the page (user, 2026-12-22): the product on a PDP, the collection
 * on a PLP, a default by URL elsewhere -- see FloatingWhatsapp and lib/whatsappPage.js.
 */
export default function FloatingContact() {
  return (
    <div
      /* Hook for the PDP's lighting preview, which hides these on phones while its bar is open --
         the bar sits in the flow and these would otherwise land on top of its slider. */
      data-floating-contact
      className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 flex flex-col gap-3 lg:right-6 lg:bottom-6"
    >
      {/* TOP OF THE STACK, and only while the page is being scrolled up -- see BackToTop. It sits
          above the contact buttons because it is the transient one: the two below it are always
          there, and a control that comes and goes must not push the ones that do not. */}
      <BackToTop />

      <FloatingWhatsapp />
      <a
        data-promo="Floating button"
        href={`tel:${FOOTER_CONTACT.phone.replace(/\s/g, "")}`}
        aria-label={`Call us on ${FOOTER_CONTACT.phone}`}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Phone className="h-5 w-5" strokeWidth={2} aria-hidden />
      </a>
    </div>
  );
}
