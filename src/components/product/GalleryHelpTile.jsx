import { ArrowRight, CheckCheck } from "lucide-react";

import WhatsappIcon from "@/components/common/WhatsappIcon";
import { formatPrice } from "@/utils/formatPrice";

/**
 * The help tile that fills the odd cell of the desktop photo mosaic (see ProductGallery's `fill`).
 *
 * IT SHOWS THE MESSAGE. The bubble is the exact first line the WhatsApp link pre-fills (the same
 * strings ProductPage builds sampleLink / askLink from), drawn as an outgoing WhatsApp bubble. A
 * shopper who sees what will be sent -- with this product's name already in it -- knows the tap
 * costs them no typing and no explaining, which is the hesitation a bare "Chat with us" leaves.
 *
 * Nothing invented around it: no "online now" dot, no reply time, no agent photo. The store has not
 * promised any of those, and a fake presence signal is worse than none.
 *
 * The button is ink, not WhatsApp green: the page's one action colour is the orange Add to cart, and
 * a second saturated button beside the photographs would compete with it. The green lives only in
 * the mark and the bubble, where it says "WhatsApp" without shouting.
 */
export default function GalleryHelpTile({ href, title, samplePrice }) {
  const sample = Boolean(samplePrice);
  const message = sample
    ? `Hi Texture House, I'd like a sample of ${title}`
    : `Hi Texture House, I have a question about ${title}`;

  return (
    <a
      data-promo={sample ? "productGallerySampleWhatsapp" : "productGalleryWhatsapp"}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex h-full flex-col justify-center p-8 xl:p-10"
    >
      <span className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-subtle">
        <WhatsappIcon className="size-4 text-[#128C7E]" />
        {sample ? "Order a sample" : "Talk to us"}
      </span>

      <span className="mt-3 font-display text-2xl leading-tight tracking-[-0.02em] text-ink">
        {sample ? "Not sure about the shade?" : "Need help choosing?"}
      </span>

      {/* An outgoing WhatsApp bubble: its green, its tail on the top right, its tick -- grey, not the blue "read" tick, because nothing is sent yet. */}
      <span className="relative mt-5 ml-auto block max-w-[17rem] rounded-lg rounded-tr-none bg-[#D9FDD3] px-3 pt-2 pb-1.5 text-[13px] leading-snug text-[#111B21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
        <span
          aria-hidden="true"
          className="absolute -right-2 top-0 size-0 border-t-[9px] border-r-[9px] border-t-[#D9FDD3] border-r-transparent"
        />
        <span className="line-clamp-3">{message}</span>
        <span className="mt-0.5 flex justify-end text-[#8696A0]" aria-hidden="true">
          <CheckCheck size={14} strokeWidth={2} />
        </span>
      </span>
      <span className="num mt-2 text-right text-xs text-meta">
        {sample
          ? `₹${formatPrice(samplePrice)}, refunded against your order`
          : "Already written for you — just press send"}
      </span>

      <span className="mt-6 inline-flex items-center justify-center gap-2 self-start rounded-sm bg-ink px-5 py-3 text-xs font-medium uppercase tracking-wide text-paper transition-opacity group-hover:opacity-90">
        <WhatsappIcon className="size-4" />
        {sample ? "Request a sample" : "Chat on WhatsApp"}
        <ArrowRight
          size={14}
          strokeWidth={1.75}
          className="transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
    </a>
  );
}
