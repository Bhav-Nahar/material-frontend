"use client";

import { useEffect } from "react";
import { pushCallClick, pushWhatsappClick } from "@/lib/gtm";

/**
 * A promoClick for every WhatsApp and phone link on the site (user, 2026-12-29: "anywhere there is a
 * whatsapp", then "same for phone number"). One listener rather than an onClick on each of thirty
 * links: many are rendered on the server, and a new link, or one written into a guide in Shopify, is counted without anyone
 * remembering to.
 *
 *   data-promo                  on the link says where it is, "Floating button". Unnamed: "Other". Every
 *                               WhatsApp link reports one creative_name and every phone link another.
 *   data-product-id             on the link or any parent says which product it is about. Without
 *                               one, a product page's own product is used.
 *
 * CAPTURE phase: the product card's link stops its click from bubbling.
 */
export default function ContactClicks() {
  useEffect(() => {
    const onClick = (event) => {
      const link = event.target.closest?.('a[href*="//wa.me/"], a[href*="whatsapp.com/"], a[href^="tel:"]');
      if (!link) return;
      const product = link.closest("[data-product-id]") ?? document.querySelector("[data-product-page]");
      const push = link.protocol === "tel:" ? pushCallClick : pushWhatsappClick;
      push(link.dataset.promo || "Other", { productId: product?.dataset.productId });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
