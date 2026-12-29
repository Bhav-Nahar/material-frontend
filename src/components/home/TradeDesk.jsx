import Image from "next/image";
import { ClipboardList, Layers, Truck, Phone } from "lucide-react";
import WhatsappIcon from "@/components/common/WhatsappIcon";
import { getTypes } from "./ShopByType";
import { FOOTER_CONTACT, WHATSAPP_NUMBER } from "@/data/footer";

/**
 * For designers, architects and contractors -- the trade desk.
 *
 * From the Texture House homepage concept's "material desk" block (#professionals), reworked:
 *  - LIGHT, not another dark band. Help me choose is already the page's one charcoal band; two of
 *    them read as the same message twice.
 *  - The picture is a material board made of OUR laminates (studio shots cropped in to the surface),
 *    not an illustration of generic swatches.
 *  - The three points say what the desk does, each with an icon, instead of three underlined labels
 *    that look like links and go nowhere.
 *  - One action, WhatsApp, prefilled so the message says who is writing; the phone sits beside it
 *    for anyone who would rather call. No form: a BOQ is a PDF or a photo, and WhatsApp takes both.
 *
 * Copy only claims what the site already promises elsewhere (₹99 samples refunded against the
 * order, freight quoted before payment, delivery across Mumbai and MMR -- the announcement bar).
 * Trade pricing / credit terms are NOT promised here until the business confirms them.
 */
const POINTS = [
  {
    icon: ClipboardList,
    title: "Send your spec or BOQ",
    body: "Drawings, a material list or a photo of the schedule.",
  },
  {
    icon: Layers,
    title: "Samples for client sign-off",
    body: "₹99 a sample, refunded against your order.",
  },
  {
    icon: Truck,
    title: "Delivered to site",
    body: "Freight quoted before you pay, across Mumbai and MMR.",
  },
];

// Three contrasting surfaces -- a flat colour, a stone, a wood grain -- so the board reads as a
// real spec mix. Photos come from Shop by type's live choice, which prefers studio shots (the sheet
// against a wall), so the crop below lands on the surface rather than a hand.
const BOARD_TYPES = ["solid-colour-laminates", "acrylic-laminate", "polymer-laminates"];

const TILT = ["-rotate-6 left-[8%] top-[12%]", "rotate-3 left-[36%] top-[18%] z-10", "-rotate-2 left-[60%] top-[10%]"];

export default async function TradeDesk() {
  if (!WHATSAPP_NUMBER) return null;

  const types = await getTypes();
  const board = BOARD_TYPES.map((h) => types.find((t) => t.handle === h)).filter((t) => t?.image);

  const whatsapp = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hi Texture House, I'm a designer / architect / contractor and would like help sourcing laminates for a project."
  )}`;

  return (
    <section aria-labelledby="trade-desk" className="container-main">
      <div className="grid overflow-hidden rounded-sm border border-line bg-surface lg:grid-cols-2">
        {/* The board. Decorative: everything it says, the copy says too. */}
        <div aria-hidden className="relative aspect-[2/1] overflow-hidden bg-line/60 lg:aspect-auto lg:min-h-[26rem]">
          {/* A faint drafting grid, so the swatches read as pinned to a board, not floating. */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-line-strong)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line-strong)_1px,transparent_1px)] bg-[size:40px_40px] opacity-40" />
          {board.map((t, i) => (
            <div
              key={t.handle}
              className={`absolute aspect-[3/4] w-[28%] overflow-hidden lg:w-[32%] rounded-sm border-4 border-surface shadow-[0_12px_30px_-12px_rgba(0,0,0,0.35)] ${TILT[i]}`}
            >
              {/* Scaled in so the frame holds the laminate's surface rather than the studio wall. */}
              <Image src={t.image} alt="" fill sizes="(min-width: 1024px) 16vw, 32vw" className="scale-[2.4] object-cover object-[45%_50%]" />
            </div>
          ))}
          <span className="absolute bottom-3 left-3 rounded-sm bg-surface/85 px-2.5 py-1 text-[11px] text-subtle backdrop-blur-md lg:bottom-4 lg:left-4">
            Your project board
          </span>
        </div>

        <div className="p-5 lg:p-10">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-action-ink">
            For designers, architects &amp; contractors
          </p>
          <h2 id="trade-desk" className="mt-2 text-xl lg:text-3xl">
            Send us the spec. We&rsquo;ll source it.
          </h2>

          <ul className="mt-5 space-y-4 lg:mt-7 lg:space-y-5">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-line text-ink">
                  <Icon aria-hidden size={18} strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block text-sm font-medium text-ink">{title}</span>
                  <span className="mt-0.5 block text-sm text-subtle">{body}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5 lg:mt-8">
            <a
              data-promo="tradeDeskWhatsapp"
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2.5 rounded-sm bg-action px-6 py-3.5 text-sm font-medium text-on-action transition-opacity hover:opacity-90"
            >
              <WhatsappIcon className="h-4 w-4" />
              WhatsApp the trade desk
            </a>
            <a
              data-promo="tradeDeskCall"
              href={`tel:${FOOTER_CONTACT.phone.replace(/\s/g, "")}`}
              className="inline-flex items-center justify-center gap-2 text-sm font-medium text-action-ink underline decoration-line-strong underline-offset-4 hover:decoration-current"
            >
              <Phone aria-hidden size={15} strokeWidth={1.75} />
              Call {FOOTER_CONTACT.phone}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
