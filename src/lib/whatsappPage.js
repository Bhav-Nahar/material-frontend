/**
 * The floating WhatsApp button's message, per page.
 *
 * The button lives in the (shop) layout, which knows the URL and nothing else -- not which product
 * or collection is on screen. So a page that knows more TELLS it, by rendering <WhatsappMessage>
 * (components/common/WhatsappMessage.jsx), and every other page gets a default chosen from its
 * path below. The message is what the customer's WhatsApp opens with; they still press send.
 *
 * No "@/" imports: plain `node --test` runs this file (whatsappPage.test.mjs).
 */

/* ------------------------------------------------------------------ the page's own message */

let current = null; // { path, lines }
const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const getRegistered = () => current;
export const getServerRegistered = () => null;

/** Set by <WhatsappMessage>. Returns the undo, which only clears it if it is still this one. */
export function registerWhatsappMessage(path, lines) {
  const entry = { path, lines };
  current = entry;
  listeners.forEach((fn) => fn());
  return () => {
    if (current !== entry) return;
    current = null;
    listeners.forEach((fn) => fn());
  };
}

/* ------------------------------------------------------------------ defaults by path */

const HI = "Hi Texture House,";

/** "leather-laminates" -> "Leather Laminates" */
const fromHandle = (handle) =>
  decodeURIComponent(handle || "")
    .split("-")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");

/**
 * The message for a page that registered nothing. Ordered most specific first. A product or
 * collection page normally registers its real title; the handle-based lines here are the fallback
 * for the moment before it does.
 */
export function defaultLines(pathname, siteUrl = "") {
  const path = (pathname || "/").replace(/\/+$/, "") || "/";
  const [, first, second] = path.split("/");
  const url = `${siteUrl}${path}`;

  if (path === "/") return [`${HI} I'd like help choosing a laminate.`];
  if (first === "products" && second) return [`${HI} I have a question about ${fromHandle(second)}.`, url];
  if (first === "collections" && second) return [`${HI} I'm looking at your ${fromHandle(second)}.`, url];
  if (first === "collections") return [`${HI} I'd like help choosing a laminate.`];
  if (first === "search") return [`${HI} I need help finding the right laminate.`];
  if (first === "blog" && second) return [`${HI} I was reading "${fromHandle(second)}" and have a question.`, url];
  if (first === "blog") return [`${HI} I have a question about laminates.`];
  if (first === "our-work") return [`${HI} I saw your projects and would like help with mine.`];
  if (first === "pages" && second === "about") return [`${HI} I want to know more about Texture House.`];
  if (first === "pages" && second === "faqs") return [`${HI} I have a question that isn't in your FAQs.`];
  if (first === "pages" && second === "careers") return [`${HI} I'd like to know about working with you.`];
  if (first === "pages" && second) return [`${HI} I have a question about your ${fromHandle(second)}.`];
  if (first === "account" && second === "orders") return [`${HI} I need help with my order.`];
  if (first === "account") return [`${HI} I need help with my account.`];
  if (first === "login") return [`${HI} I'm having trouble logging in.`];
  return [`${HI} I'd like to know more about your laminates.`];
}

/**
 * What the button sends: the page's own message if it registered one FOR THIS PATH, else the
 * default. The path check matters during navigation -- for a moment the old page's message is
 * still registered while the URL already belongs to the new page.
 */
export function floatingLines(pathname, registered, siteUrl = "") {
  const path = (pathname || "/").replace(/\/+$/, "") || "/";
  if (registered && registered.path.replace(/\/+$/, "") === path && registered.lines?.some(Boolean)) {
    return registered.lines;
  }
  return defaultLines(pathname, siteUrl);
}
