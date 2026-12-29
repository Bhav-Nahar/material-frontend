"use client";

import Link from "next/link";
import { pushPromoClick } from "@/lib/gtm";

/** A Link that reports itself as a promoClick, for server components, which cannot hold an onClick. */
export default function PromoLink({ creativeName, productId, ...props }) {
  return <Link {...props} onClick={() => pushPromoClick(creativeName, { productId })} />;
}
