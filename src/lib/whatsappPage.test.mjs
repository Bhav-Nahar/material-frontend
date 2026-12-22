import { test } from "node:test";
import assert from "node:assert/strict";

import { defaultLines, floatingLines, registerWhatsappMessage, getRegistered } from "./whatsappPage.js";

/**
 * The floating WhatsApp button used to send "I want to know more about Texture House" from every
 * page. Each page now gets its own: what it registered, else a default for its URL.
 */
const SITE = "https://texturehouse.in";

test("each kind of page gets its own default", () => {
  const first = (p) => defaultLines(p, SITE)[0];
  assert.match(first("/"), /help choosing a laminate/);
  assert.match(first("/collections/leather-laminates"), /looking at your Leather Laminates/);
  assert.match(first("/products/oak-pl0009"), /question about Oak Pl0009/);
  assert.match(first("/search"), /finding the right laminate/);
  assert.match(first("/blog"), /question about laminates/);
  assert.match(first("/blog/how-to-clean-laminate"), /reading "How To Clean Laminate"/);
  assert.match(first("/our-work"), /projects/);
  assert.match(first("/pages/about"), /know more about Texture House/);
  assert.match(first("/pages/faqs"), /isn't in your FAQs/);
  assert.match(first("/pages/careers"), /working with you/);
  assert.match(first("/pages/shipping-policy"), /question about your Shipping Policy/);
  assert.match(first("/account/orders"), /help with my order/);
  assert.match(first("/account/profile"), /help with my account/);
  assert.match(first("/login"), /trouble logging in/);
  assert.match(first("/something-new"), /know more about your laminates/);
  // Only the about page keeps the old generic line.
  const pages = ["/", "/collections/x", "/products/x", "/search", "/blog", "/account", "/login"];
  for (const p of pages) assert.doesNotMatch(first(p), /know more about Texture House/, p);
});

test("product, collection and article defaults carry the page link", () => {
  assert.deepEqual(defaultLines("/products/oak/", SITE).slice(1), ["https://texturehouse.in/products/oak"]);
  assert.deepEqual(defaultLines("/collections/acrylic-laminate", SITE).slice(1), [
    "https://texturehouse.in/collections/acrylic-laminate",
  ]);
});

test("a page's own message wins, but only on that page", () => {
  const own = { path: "/products/oak", lines: ["Hi Texture House, I have a question about Oak Laminate"] };
  assert.deepEqual(floatingLines("/products/oak", own, SITE), own.lines);
  assert.deepEqual(floatingLines("/products/oak/", own, SITE), own.lines);
  // Mid-navigation: the old page's message is still registered, the URL is already the new page's.
  assert.match(floatingLines("/collections/leather-laminates", own, SITE)[0], /Leather Laminates/);
  // An empty registration falls back rather than sending a blank message.
  assert.match(floatingLines("/products/oak", { path: "/products/oak", lines: [null, ""] }, SITE)[0], /Oak/);
});

test("unregistering clears only its own message", () => {
  const undoA = registerWhatsappMessage("/a", ["A"]);
  const undoB = registerWhatsappMessage("/b", ["B"]);
  undoA(); // the old page unmounting after the new one registered must not wipe the new one
  assert.deepEqual(getRegistered(), { path: "/b", lines: ["B"] });
  undoB();
  assert.equal(getRegistered(), null);
});
