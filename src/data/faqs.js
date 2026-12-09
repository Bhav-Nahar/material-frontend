/**
 * Homepage FAQs.
 *
 * READ THIS BEFORE LAUNCH. The answers split into two kinds:
 *
 *   CONFIRMED -- true because something in this codebase or the store already says so: per-sq-ft
 *   pricing sold by the sheet (see mapProducts in lib/products.js), ₹99 samples, freight quoted
 *   before payment, Mumbai and MMR delivery (all three are in the announcement bar).
 *
 *   PLACEHOLDER -- a plausible policy nobody has confirmed. Breakage windows, return windows,
 *   lead times and what "installation support" actually includes are commitments, and a wrong one
 *   published on the homepage is a promise the shop has to honour or argue about. Each is marked
 *   below. Replace them with the real policy, or delete the question until there is one.
 *
 * Answers are PLAIN TEXT, not HTML. The jewelry build's version stores markup and renders it
 * through dangerouslySetInnerHTML; nothing here needs bold or paragraphs badly enough to earn that.
 */
export const HOME_FAQS = [
  {
    // CONFIRMED -- this is exactly how the site prices and how Shopify charges.
    question: "Why is the price per square foot when I pay by the sheet?",
    answer:
      "Laminates are compared per square foot and sold by the sheet, so we show both: the per-sq-ft rate to judge one against another, and the sheet price you actually pay. An 8 × 4 ft sheet covers 32 sq ft, and we sell whole sheets.",
  },
  {
    // CONFIRMED -- trade-standard arithmetic, not a store-specific promise.
    question: "How many sheets should I order?",
    answer:
      "Measure the surface in square feet, divide by 32 for an 8 × 4 ft sheet, then add about 10% for cuts and grain matching. Round up to whole sheets. Send us your measurements on WhatsApp and we will check the number before you order.",
  },
  {
    // CONFIRMED -- announcement bar: "₹99 samples, refunded against your order".
    question: "Can I see a sample before I order?",
    answer:
      "Yes. Samples are ₹99 each and the amount comes off your order when you buy. Screens change colour and texture never survives a photograph, so for a whole kitchen or wardrobe we would rather you held one first.",
  },
  {
    // CONFIRMED -- announcement bar: Mumbai and MMR, freight quoted before you pay.
    question: "Where do you deliver, and what does freight cost?",
    answer:
      "Across Mumbai and the MMR. Freight depends on weight and floor, so it is calculated and shown to you at checkout before you pay rather than added afterwards.",
    link: { href: "/pages/delivery", text: "Delivery and freight" },
  },
  {
    // PLACEHOLDER -- confirm the real damage window and evidence required.
    question: "What if a sheet arrives damaged?",
    answer:
      "Check the sheets when they arrive and photograph any chipped edge, corner or scratch before they are moved. We replace transit damage reported with photos.",
    link: { href: "/pages/returns", text: "Returns" },
  },
  {
    // PLACEHOLDER -- confirm whether unused sheets can be returned, and within how long.
    question: "Can I return sheets I did not use?",
    answer:
      "Unused sheets in their original condition can be returned. Cut sheets cannot, and made-to-order items are not returnable at all.",
    link: { href: "/pages/returns", text: "Returns" },
  },
  {
    // PLACEHOLDER -- confirm what this actually is: own fitters, a vetted list, or advice only.
    question: "Do you install as well?",
    answer:
      "We are a materials supplier, not a contractor, but we can put you in touch with carpenters who work with these laminates regularly and advise yours on adhesive, edge banding and grain direction.",
  },
  {
    // CONFIRMED (2026-12-08) for stock: 2-3 days in the MMR. PLACEHOLDER -- made-to-order lead time.
    question: "How long will my order take?",
    answer:
      "Anything held in stock is delivered in 2–3 days across Mumbai and the MMR. Made-to-order items take longer and are marked as such on the product itself.",
  },
];
