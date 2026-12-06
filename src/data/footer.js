/**
 * Footer content, in one place.
 *
 * The SHOP column is NOT here -- it is read from the same menu the header uses, so a new category
 * appears in both or in neither. These are the columns that have no menu behind them.
 *
 * The jewelry build writes its footer links twice, once in a mobile tree and once in a desktop
 * tree, which is most of why its Footer.jsx is 381 lines. There is one copy here.
 */

/** §18 voice: what we do, not how we feel about it. */
export const FOOTER_TAGLINE = "Surfaces you can feel. Laminates crafted for spaces that tell your story.";

export const FOOTER_COLUMNS = [
  // About is back with the one page that exists (pages/about is a route here, not a Shopify page).
  // Before Help (user, 2026-12-06). Pricing and installation stay out until they are written -- no
  // links to 404s.
  {
    title: "About",
    links: [
      { label: "About us", href: "/pages/about" },
      // Installs published from material-admin (Website → Our work).
      { label: "Our work", href: "/our-work" },
      // A route here (pages/careers), not a Shopify page. Roles are listed in src/data/careers.js.
      { label: "Careers", href: "/pages/careers" },
    ],
  },
  {
    title: "Help",
    links: [
      // FAQs first: it answers most of what the other four pages say, and links onward to them.
      { label: "FAQs", href: "/pages/faqs" },
      { label: "Contact us", href: "/pages/contact" },
      { label: "Delivery and freight", href: "/pages/delivery" },
      { label: "Returns and breakage", href: "/pages/returns" },
      { label: "Cancelling an order", href: "/pages/cancellation" },
      // "Order samples" was here pointing at /pages/samples, which does not exist in Shopify. A
      // footer link to a 404 is worse than one fewer link -- add it back the day the page does.
    ],
  },
];

/**
 * Anything left empty is not rendered, so an unknown value degrades to an absent block rather than
 * a wrong one.
 *
 * Given by the merchant (2026-12-06). No showroom open to visitors yet, so no hours.
 */
export const FOOTER_CONTACT = {
  email: "texturehouse8@gmail.com",
  phone: "+91 70210 52482",
  address: "Malad West, Mumbai, Maharashtra 400064",
};

/**
 * The same line in the form wa.me wants: digits only, country code included, no + and no spaces.
 *
 * Derived rather than typed twice -- two literals of one phone number is one edit away from the
 * footer dialling one place and WhatsApp opening another.
 */
export const WHATSAPP_NUMBER = FOOTER_CONTACT.phone.replace(/\D/g, "");

/**
 * Shape: { label, handle, href }. Icons are looked up by label in Footer.jsx; `handle` is the
 * text shown beside the icon.
 */
export const FOOTER_SOCIALS = [
  { label: "Instagram", handle: "@texturehouse.in", href: "https://www.instagram.com/texturehouse.in/" },
];

export const FOOTER_LEGAL = [
  { label: "Privacy policy", href: "/pages/privacy" },
  { label: "Terms of service", href: "/pages/terms" },
  // Required to be displayed by the Consumer Protection (E-Commerce) Rules, 2020 -- a grievance
  // route the customer cannot find is not a grievance route.
  { label: "Grievance redressal", href: "/pages/grievance-redressal" },
];
