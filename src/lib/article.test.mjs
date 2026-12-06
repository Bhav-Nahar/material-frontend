import { test } from "node:test";
import assert from "node:assert/strict";

import { prepareArticle, slugify } from "./article.js";

test("adds unique ids to h2/h3 and lists only h2s", () => {
  const { html, toc } = prepareArticle(
    "<h2>Matt, gloss or textured?</h2><h3>Is laminate waterproof?</h3><h2>Matt, gloss or textured?</h2>",
  );
  assert.match(html, /<h2 id="matt-gloss-or-textured">/);
  assert.match(html, /<h3 id="is-laminate-waterproof">/);
  assert.match(html, /<h2 id="matt-gloss-or-textured-2">/);
  assert.deepEqual(
    toc.map((t) => t.id),
    ["matt-gloss-or-textured", "matt-gloss-or-textured-2"],
  );
});

test("keeps an id the author set", () => {
  const { html, toc } = prepareArticle('<h2 id="faq">Questions</h2>');
  assert.match(html, /<h2 id="faq">Questions<\/h2>/);
  assert.equal(toc[0].id, "faq");
});

test("decodes entities in contents text", () => {
  const { toc } = prepareArticle("<h2>Tiles &amp; laminates</h2>");
  assert.equal(toc[0].text, "Tiles & laminates");
});

test("wraps tables for sideways scroll", () => {
  const { html } = prepareArticle("<p>a</p><table><tr><td>1</td></tr></table>");
  assert.equal(html, '<p>a</p><div class="article-table"><table><tr><td>1</td></tr></table></div>');
});

test("makes own-domain links relative and leaves others alone", () => {
  const { html } = prepareArticle(
    '<a href="https://texturehouse.in/collections/laminates">x</a><a href="https://www.texturehouse.in/">y</a><a href="https://example.com/a">z</a>',
  );
  assert.match(html, /href="\/collections\/laminates"/);
  assert.match(html, /href="\/"/);
  assert.match(html, /href="https:\/\/example.com\/a"/);
});

test("reading time is at least a minute", () => {
  assert.equal(prepareArticle("<p>short</p>").minutes, 1);
  assert.equal(prepareArticle(`<p>${"word ".repeat(1100)}</p>`).minutes, 5);
});

test("slugify falls back when nothing is left", () => {
  assert.equal(slugify("—"), "section");
});
