/**
 * Prepares a guide's Shopify HTML for the article page, on the server, once per render.
 *
 * Shopify's editor gives us bare markup -- <h2>, <table>, <figure> with no ids or classes -- so the
 * things the page needs are added here rather than asked of whoever writes the guide:
 *
 *   - an id on every <h2>/<h3>, so the "On this page" list can link to and track each section;
 *   - the list itself (h2s only: h3s are the FAQ questions, too fine-grained for a contents list);
 *   - each <table> wrapped in a scroll box, so a four-column comparison scrolls sideways on a phone
 *     instead of crushing to one word per line or pushing the page wider than the screen;
 *   - links to our own domain made relative, so they stay in this app (client navigation, the
 *     preview and dev servers) instead of jumping to the live site;
 *   - a reading time.
 *
 * String work on purpose: the input is Shopify's sanitised editor output with a small, known set of
 * tags, and a DOM parser on the server would be a dependency for four regexes.
 */

const OWN_HOSTS = /https?:\/\/(?:www\.)?texturehouse\.in(?=\/|")/g;

export function slugify(text) {
  return (
    String(text)
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/&[a-z#0-9]+;/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "section"
  );
}

const decode = (s) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&rsquo;/g, "’")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();

export function prepareArticle(html = "") {
  const used = new Set();
  const toc = [];

  let out = html.replace(/<(h[23])(\s[^>]*)?>([\s\S]*?)<\/\1>/g, (match, tag, attrs = "", inner) => {
    // Respect an id the author set in the editor.
    const existing = attrs.match(/\sid="([^"]+)"/);
    let id = existing ? existing[1] : slugify(inner);
    if (!existing) {
      let n = 2;
      const base = id;
      while (used.has(id)) id = `${base}-${n++}`;
    }
    used.add(id);
    if (tag === "h2") toc.push({ id, text: decode(inner) });
    const rest = existing ? attrs : `${attrs} id="${id}"`;
    return `<${tag}${rest}>${inner}</${tag}>`;
  });

  out = out.replace(/<table\b[\s\S]*?<\/table>/g, (table) => `<div class="article-table">${table}</div>`);
  out = out.replace(OWN_HOSTS, "");

  const words = decode(html).split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));

  return { html: out, toc, minutes };
}
