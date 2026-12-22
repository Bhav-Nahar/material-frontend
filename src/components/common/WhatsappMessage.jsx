"use client";

import { useEffect } from "react";

import { registerWhatsappMessage } from "@/lib/whatsappPage";

/**
 * Renders nothing. Tells the floating WhatsApp button (FloatingWhatsapp) what THIS page's message
 * is -- the product, the collection, the article -- in place of the default for its URL.
 *
 * A client component so server pages can use it too: <WhatsappMessage lines={[...]} />.
 * `lines` are joined with newlines and falsy ones dropped, as buildWhatsappLink does.
 */
export default function WhatsappMessage({ lines }) {
  const key = JSON.stringify(lines ?? []);
  useEffect(() => {
    return registerWhatsappMessage(window.location.pathname, JSON.parse(key));
  }, [key]);
  return null;
}
