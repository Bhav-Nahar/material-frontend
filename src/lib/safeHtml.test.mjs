import { test } from "node:test";
import assert from "node:assert/strict";
import { safeHtml } from "./safeHtml.js";

test("ordinary Shopify copy comes through unchanged", () => {
  const html = "<p>Grey &amp; charcoal.</p><h2>Choosing</h2><ul><li><strong>Gloss</strong></li></ul>";
  assert.equal(safeHtml(html), html);
});

test("an empty description is empty, however the editor spells it", () => {
  for (const html of [null, undefined, "", "  ", "<p></p>", "<p>&nbsp;</p>", "<p><br></p>", "<!-- x -->"]) {
    assert.equal(safeHtml(html), "");
  }
});

test("scripts, styles, embeds and attributes are gone", () => {
  assert.equal(safeHtml('<p style="color:red" onclick="x()">A</p><script>alert(1)</script><iframe src="//e"></iframe>'), "<p>A</p>");
  assert.equal(safeHtml('<img src=x onerror="alert(1)">B'), "B");
  assert.equal(safeHtml("<p>A</p><script>alert(1)"), "<p>A</p>");
  assert.equal(safeHtml('<div><span class="x">C</span></div>'), "C");
});

test("split or broken tags cannot reassemble into markup", () => {
  for (const html of ["<scr<script></script>ipt>alert(1)</script>", '<img src=x onerror=alert(1)//', "<<p>script>", '<a title=">" href="javascript:alert(1)">x</a>']) {
    const out = safeHtml(html);
    assert.doesNotMatch(out, /<(?!\/?(?:p|a)>)/, out);
    assert.doesNotMatch(out, /href/, out);
  }
});

test("links: ours go relative, unsafe ones lose their href", () => {
  assert.equal(safeHtml('<a href="https://texturehouse.in/collections/x" target="_blank">x</a>'), '<a href="/collections/x">x</a>');
  assert.equal(safeHtml('<a href="https://example.com/?a=1&amp;b=2">x</a>'), '<a href="https://example.com/?a=1&amp;b=2">x</a>');
  for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java&#115;cript:alert(1)", "data:text/html,x", "//evil.example"]) {
    assert.equal(safeHtml(`<a href="${bad}">x</a>`), "<a>x</a>", bad);
  }
});

test("a pasted h1 becomes an h2", () => {
  assert.equal(safeHtml("<h1>Grey</h1>"), "<h2>Grey</h2>");
});
