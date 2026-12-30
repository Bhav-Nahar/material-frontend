/**
 * Shopify rich text -> HTML that is safe to print, on the server.
 *
 * An allowlist that REBUILDS each tag rather than cleaning it: a known tag is written out again
 * with no attributes (links keep a checked href), an unknown one is dropped with its text kept, and
 * every other "<" is escaped. So nothing in the output is markup this file did not write -- no
 * scripts, inline styles, event handlers or embeds, whatever was pasted into the editor.
 */
const ALLOWED = new Set(["p", "br", "h2", "h3", "h4", "ul", "ol", "li", "strong", "b", "em", "i", "a", "table", "thead", "tbody", "tr", "th", "td", "blockquote"]);
/** Dropped with everything inside them: their text is code, not copy. */
const WITH_CONTENT = /<(script|style|iframe|object|noscript|template|svg|math)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;
const TAG = /<(\/?)([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi;
const OWN_HOST = /^https?:\/\/(?:www\.)?texturehouse\.in(?=\/|$)/i;

function href(attrs) {
  const m = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  // Our own links go relative, so they stay on whichever host is serving the page.
  const url = (m?.[1] ?? m?.[2] ?? "").trim().replace(OWN_HOST, "") || (m ? "/" : "");
  // A path, a #section, or an http(s)/mailto/tel link. Not "//host", and not javascript:.
  if (!/^(?:\/(?![/\\])|#|https?:\/\/|mailto:|tel:)/i.test(url)) return "";
  return ` href="${url.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"`;
}

const text = (s) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function safeHtml(html) {
  const source = String(html ?? "").replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(WITH_CONTENT, "");
  let out = "";
  let at = 0;
  for (const m of source.matchAll(TAG)) {
    out += text(source.slice(at, m.index));
    at = m.index + m[0].length;
    // The page already has its one h1: the collection's name.
    const tag = m[2].toLowerCase() === "h1" ? "h2" : m[2].toLowerCase();
    if (!ALLOWED.has(tag)) continue;
    out += m[1] ? `</${tag}>` : `<${tag}${tag === "a" ? href(m[3]) : ""}>`;
  }
  out += text(source.slice(at));
  // "<p>&nbsp;</p>" is what an emptied editor leaves behind: that is no description.
  return out.replace(/<[^>]*>|&nbsp;|\s/g, "") ? out.trim() : "";
}
