"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

import { WHATSAPP_NUMBER } from "@/data/footer";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { floatingLines, getRegistered, getServerRegistered, subscribe } from "@/lib/whatsappPage";
import WhatsappIcon from "./WhatsappIcon";

/**
 * The floating WhatsApp bubble, with a message that fits the page it is on: the product on a
 * product page, the collection on a collection page, and so on (see lib/whatsappPage.js). It used
 * to send "I want to know more about Texture House" from everywhere, which told the team nothing
 * about what the customer was looking at.
 */
export default function FloatingWhatsapp() {
  const pathname = usePathname();
  const registered = useSyncExternalStore(subscribe, getRegistered, getServerRegistered);
  const lines = floatingLines(pathname, registered, process.env.NEXT_PUBLIC_SITE_URL ?? "");

  return (
    <a
      data-promo="floatingWhatsapp"
      href={buildWhatsappLink(WHATSAPP_NUMBER, lines)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <WhatsappIcon className="h-6 w-6" />
    </a>
  );
}
