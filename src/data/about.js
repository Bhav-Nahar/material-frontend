/**
 * The About page's words and image slots, in one place, so a copy change or a new photograph is
 * an edit here and never a hunt through the animation code.
 *
 * COPY RULE: only what the merchant has said (2026-12-06) -- it started from a love of interior
 * design, and good surfaces should be accessible to everyone -- plus promises the site already
 * makes elsewhere (freight quoted first, ₹99 refundable samples, GST invoices, WhatsApp). No
 * invented history, numbers or people.
 *
 * IMAGE SLOTS: served from Shopify Files (user, 2026-12-06: "add this in shopify and use from there
 * only"), never /public. Empty a slot and it falls back to a close crop of a real product's studio
 * shot, so the page is complete either way. Sizes the page expects are next to each slot.
 *
 * Generated images are of a TYPE of surface, not a specific product, so they are labelled by type
 * ("Wood grain"), never with a product name or code.
 */

export const ABOUT_HERO = {
  eyebrow: "About Texture House",
  // Two lines, set huge. The full stop is the accent.
  title: ["Feel the", "surface"],
  // Kept apart from the manifesto below, which tells the why: this line only says what we are.
  lede: "Laminates chosen with a designer's eye, for every home. Born from a love of interior design.",
  hint: "Move your light across the sheet",
  hintTouch: "Watch the light cross the sheet",
};

/**
 * Hero surfaces, the sheet the torch rakes across.
 * Size: 2048 × 4096 px (1:2 portrait), JPG, flat even light, the surface filling the whole frame.
 * Leave empty to use real products (a crop of each one's studio shot).
 */
const CDN = "https://cdn.shopify.com/s/files/1/0783/9472/0342/files";

export const HERO_SURFACES = [
  // Uploaded to Shopify Files (2026-12-06). Generated surfaces, so labelled by type, never as a
  // product. 887 × 1774 -- enough for the sheet at its largest (~70% of a desktop screen's height).
  { src: `${CDN}/texture-house-about-surface-wood.jpg?v=1796543136`, label: "Wood grain" },
  { src: `${CDN}/texture-house-about-surface-leather.jpg?v=1796543142`, label: "Leather texture" },
  { src: `${CDN}/texture-house-about-surface-marble.jpg?v=1796543147`, label: "Marble" },
  { src: `${CDN}/texture-house-about-surface-linen.jpg?v=1796543152`, label: "Linen weave" },
];

/** Read word by word as you scroll. Words wrapped in *asterisks* are set in the accent. */
export const MANIFESTO =
  "It took years to make this home yours. Every rupee was counted twice. So when you finally stand in it and imagine how it could look, that picture shouldn't feel out of reach. We fell in love with interior design for what it does to a home. We started Texture House so that feeling belongs to *everyone.*";

/**
 * What we believe -- each belief, then the PROOF: what we actually do about it. A belief with
 * nothing behind it is a slogan; the proof lines are the reason this section earns trust.
 *
 * In `title`, the word in *asterisks* is set huge and FILLED with a real laminate.
 * In `proof`, "{types}" becomes the number of laminate types on the shelf, counted live, and
 * "{contact}" becomes the call and WhatsApp links -- so neither can go stale.
 */
export const BELIEFS = [
  {
    title: "Good taste isn't a *budget.*",
    body: "The surface you saved from a beautiful room should be one you can actually buy. We stock for every home, not just the big projects.",
    proof: ["{types} laminate types, from calm solid colours to wood grain", "Every sheet priced on the page"],
  },
  {
    title: "The price is the *price.*",
    body: "What you see is what you pay. Nothing new appears at the last step.",
    proof: ["Freight quoted before you pay", "A GST invoice with every order"],
  },
  {
    title: "Touch it before you *trust* it.",
    body: "A screen can't show you texture, and a photo can't tell you how a sheet feels under your hand.",
    proof: ["₹99 samples of any laminate", "Refunded against your order"],
  },
  {
    title: "Ask a *person,* not a form.",
    body: "You'll reach someone who can help you choose the sheet, work out how many you need and quote the delivery.",
    proof: ["{contact}"],
  },
];

export const ABOUT_CLOSER = {
  title: ["Start with", "a sample"],
  body: "Tell us about the room. We'll help you choose, quote the freight and send samples.",
  place: "Malad West, Mumbai",
  /**
   * Behind the closing headline, under a torch that follows the pointer.
   * Size: 2880 × 1620 px (16:9) for desktop, and 1080 × 1920 px (9:16) for phones.
   */
  image: `${CDN}/texture-house-about-closer-desktop.jpg?v=1796543157`, // 1672 × 941, Shopify Files
  imageMobile: `${CDN}/texture-house-about-closer-mobile.jpg?v=1796543161`, // 941 × 1672, Shopify Files
};
