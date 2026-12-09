/**
 * Builds public/visual-index.json -- the catalogue's "visual fingerprints" for search-by-photo.
 *
 *   npm run visual-index            rebuild the index from Shopify (run when products change;
 *                                   .github/workflows/visual-index.yml runs it twice a week)
 *   npm run visual-index -- --eval  measure accuracy instead (see EVAL below)
 *
 * WHAT IS INDEXED: the swatch (INDEX_EXTRA_VIEWS adds the other two -- measured, and off):
 *   swatch   the flat catalogue-page / swatch photo -- also the source of the product's colour
 *   studio   the FIRST studio shot (the sheet standing in a room), its middle
 *   in-hand  the FIRST in-hand shot (a sample held up), its middle
 * A customer's photo looks like any of these -- a flat close-up, a fitted panel, a sample in a
 * hand -- and the browser scores each product by its closest view.
 *
 * INCREMENTAL: every fingerprint is cached under node_modules/.cache/visual-index, keyed by the
 * image URL (Shopify changes ?v= when a photo is replaced), the crop and the model. A routine run
 * re-fingerprints only new or changed photos; a cold run (empty cache) takes a few minutes.
 *
 * The browser runs the SAME model on the customer's photo (lib/visualSearch.js), so the vectors here
 * and there are comparable. The index records its model id and the browser refuses an index built
 * with a different one.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { AutoModel, AutoProcessor, RawImage, env } from "@huggingface/transformers";

import {
  MODEL_ID,
  POOL,
  WB_STRENGTH,
  applyGains,
  embedFromOutput,
  labOf,
  lightGains,
  quantize,
  rank,
} from "../src/lib/visualSearch.shared.js";

env.allowLocalModels = false;

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const envPath = path.join(ROOT, ".env.local");
const envFile = fs.existsSync(envPath)
  ? Object.fromEntries(
      fs
        .readFileSync(envPath, "utf8")
        .split("\n")
        .filter((l) => /^[A-Z_]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]),
    )
  : {};
// CI passes these as environment variables; locally they come from .env.local.
const DOMAIN = process.env.SHOPIFY_STORE_DOMAIN || envFile.SHOPIFY_STORE_DOMAIN;
const TOKEN = process.env.SHOPIFY_STOREFRONT_TOKEN || envFile.SHOPIFY_STOREFRONT_TOKEN;
const VERSION = process.env.SHOPIFY_API_VERSION || envFile.SHOPIFY_API_VERSION || "2026-01";
const EVAL = process.argv.includes("--eval");
const MODEL = process.argv.find((a) => a.startsWith("--model="))?.slice(8) || MODEL_ID;
const POOLING = process.argv.find((a) => a.startsWith("--pool="))?.slice(7) || POOL;

if (!DOMAIN || !TOKEN) {
  console.error("SHOPIFY_STORE_DOMAIN and SHOPIFY_STOREFRONT_TOKEN are required");
  process.exit(1);
}

/** Shot types. The swatch is the first photo that is none of the named ones. */
const NOT_SWATCH = /^(studio|in-hand|hand|features|room|lifestyle|mood|size)/i;
const STUDIO = /^studio/i;
const HAND = /^(in-hand|hand)/i;
const fileOf = (url) => url.split("/files/").pop().split("?")[0];

/**
 * Index the studio and in-hand views too, or the swatch alone. OFF: measured 2026-12-09 on 485
 * held-out shots, three views scored top-1 26% / top-5 60% against the swatch alone's 30% / 59% --
 * extra views give every OTHER product more chances to look alike, too. --eval reports both.
 */
const INDEX_EXTRA_VIEWS = false;

/** How much of a studio / in-hand shot's middle is the material itself. */
const VIEW_CROP = 0.4;
/** A customer's framed square, simulated on a held-out shot (--eval). */
const QUERY_CROP = 0.3;
/** A tungsten-ish evening cast, in linear light: what --eval's "warm" queries are shot under. */
const WARM = [1, 0.85, 0.64];

const CACHE_DIR = path.join(ROOT, "node_modules", ".cache", "visual-index");
const CACHE_VERSION = 2; // bump when preprocessing changes, to invalidate every cached fingerprint

async function allProducts() {
  const out = [];
  let after = null;
  for (;;) {
    const res = await fetch(`https://${DOMAIN}/api/${VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": TOKEN },
      body: JSON.stringify({
        query: `query($after: String) { products(first: 250, after: $after) {
          pageInfo { hasNextPage endCursor }
          nodes { handle images(first: 10) { nodes { url } } } } }`,
        variables: { after },
      }),
    });
    const { data, errors } = await res.json();
    if (errors?.length) throw new Error(errors[0].message);
    out.push(...data.products.nodes);
    if (!data.products.pageInfo.hasNextPage) return out;
    after = data.products.pageInfo.endCursor;
  }
}

/** A product's photos, sorted into the views above. Second studio / in-hand shots are --eval's. */
function viewsOf(p) {
  const urls = p.images.nodes.map((n) => n.url);
  const studio = urls.filter((u) => STUDIO.test(fileOf(u)));
  const hand = urls.filter((u) => HAND.test(fileOf(u)));
  return {
    swatch: urls.find((u) => !NOT_SWATCH.test(fileOf(u))) ?? urls[1] ?? urls[0],
    studio: studio[0],
    hand: hand[0],
    heldOut: [studio[1], hand[1]].filter(Boolean),
  };
}

const sized = (url, w) => `${url}${url.includes("?") ? "&" : "?"}width=${w}`;

/** Shopify's CDN drops the odd request under load; three tries with a growing pause. */
async function fetchImage(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      return (await RawImage.fromURL(sized(url, 448))).rgb();
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

/** Centre square: the whole short side, or `frac` of it. */
async function centreCrop(img, frac = 1) {
  const side = Math.round(Math.min(img.width, img.height) * frac);
  const x = Math.round((img.width - side) / 2);
  const y = Math.round((img.height - side) / 2);
  return img.crop([x, y, x + side - 1, y + side - 1]);
}

/** Small on-disk cache of fingerprints, one JSON file per entry. */
const cacheFile = (key) => path.join(CACHE_DIR, `${crypto.createHash("sha1").update(key).digest("hex")}.json`);
function cacheGet(key) {
  try {
    return JSON.parse(fs.readFileSync(cacheFile(key), "utf8"));
  } catch {
    return null;
  }
}
function cachePut(key, value) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(cacheFile(key), JSON.stringify(value));
}

async function main() {
  const t0 = Date.now();
  const processor = await AutoProcessor.from_pretrained(MODEL);
  const model = await AutoModel.from_pretrained(MODEL, { dtype: "q8" });

  // Colour from the same 224px square the browser measures (see visualSearch.worker.js).
  const embedPixels = async (img) => {
    const rgb = await img.resize(224, 224);
    const out = await model(await processor(rgb));
    return { v: Array.from(embedFromOutput(out, POOLING)), c: labOf(rgb.data) };
  };

  /**
   * One fingerprint, cached. `variant` is applied to the WHOLE photo before cropping, as the
   * browser does: "warm" fakes evening light, "wb" corrects it, "warm+wb" both.
   */
  let fresh = 0;
  const photos = new Map(); // url → Promise<RawImage>, for the current batch only
  const fingerprint = async (url, frac, variant = "") => {
    const key = JSON.stringify([CACHE_VERSION, MODEL, POOLING, url, frac, variant, variant.includes("wb") ? WB_STRENGTH : 0]);
    const hit = cacheGet(key);
    if (hit) return hit;
    if (!photos.has(url)) photos.set(url, fetchImage(url));
    let img = await photos.get(url);
    if (variant) {
      let data = img.data;
      if (variant.includes("warm")) data = applyGains(data, WARM);
      if (variant.includes("wb")) data = applyGains(data, lightGains(data));
      img = new RawImage(data, img.width, img.height, 3);
    }
    const fp = await embedPixels(await centreCrop(img, frac));
    cachePut(key, fp);
    fresh++;
    return fp;
  };

  const products = await allProducts();
  console.log(`${products.length} products, model ${MODEL}, pool ${POOLING}`);

  const items = [];
  const queries = [];
  const QUERY_VARIANTS = ["", "wb", "warm", "warm+wb"];

  // 4 products at a time: the slow part is the network, and Shopify's CDN dislikes more.
  const one = async (p) => {
    const view = viewsOf(p);
    if (!view.swatch) return null;
    try {
      const swatch = await fingerprint(view.swatch, 1);
      const extra = [];
      if (INDEX_EXTRA_VIEWS || EVAL) {
        for (const url of [view.studio, view.hand].filter(Boolean)) extra.push(await fingerprint(url, VIEW_CROP));
      }
      const qs = [];
      if (EVAL) {
        for (const url of view.heldOut) {
          const byVariant = {};
          for (const variant of QUERY_VARIANTS) byVariant[variant] = await fingerprint(url, QUERY_CROP, variant);
          qs.push(byVariant);
        }
      }
      return { item: { h: p.handle, swatch, extra }, qs: qs.map((q) => ({ h: p.handle, ...q })) };
    } catch (err) {
      console.warn(`skip ${p.handle}: ${err.message}`);
      return null;
    }
  };
  for (let i = 0; i < products.length; i += 4) {
    for (const r of await Promise.all(products.slice(i, i + 4).map(one))) {
      if (!r) continue;
      items.push(r.item);
      queries.push(...r.qs);
    }
    photos.clear();
    if ((i / 4) % 25 === 0) console.log(`  ${Math.min(i + 4, products.length)}/${products.length}`);
  }
  console.log(`${fresh} new fingerprints, the rest from cache`);

  if (EVAL) {
    /*
     * Queries are each product's SECOND studio and in-hand shots -- photos the index never saw --
     * cropped to their middle like a customer's framed square. Each must find its own product.
     * Two index layouts (swatch only, or all three views), several weightings, and four lighting
     * conditions: as shot, corrected, warm, warm then corrected.
     */
    const layouts = {
      "swatch only ": items.map((it) => ({ h: it.h, v: it.swatch.v, c: it.swatch.c })),
      "three views ": items.map((it) => ({ h: it.h, v: [it.swatch.v, ...it.extra.map((e) => e.v)], c: it.swatch.c })),
    };
    console.log(`\n${queries.length} held-out queries (second studio / in-hand shots)\n`);
    console.log("layout        weight  light       top-1  top-5");
    for (const [name, index] of Object.entries(layouts)) {
      for (const w of [0.6, 0.5, 0.4]) {
        for (const variant of QUERY_VARIANTS) {
          let top1 = 0;
          let top5 = 0;
          for (const q of queries) {
            const at = rank(q[variant], index, w).findIndex((r) => r.h === q.h);
            if (at === 0) top1++;
            if (at > -1 && at < 5) top5++;
          }
          const pct = (x) => `${((100 * x) / queries.length).toFixed(0)}%`.padStart(5);
          console.log(`${name}  ${String(w).padEnd(6)}  ${(variant || "as shot").padEnd(10)}  ${pct(top1)}  ${pct(top5)}`);
        }
      }
    }
  } else {
    const round = (c) => c.map((x) => Math.round(x * 10) / 10);
    const index = {
      model: MODEL,
      pool: POOLING,
      format: 2, // v: one base64 vector per view
      dims: items[0]?.swatch.v.length ?? 0,
      built: new Date().toISOString(),
      // Sorted, so a rebuild with no catalogue change writes the same file (no empty commits).
      items: items
        .map((it) => ({
          h: it.h,
          v: [it.swatch, ...(INDEX_EXTRA_VIEWS ? it.extra : [])].map((f) => quantize(f.v)),
          c: round(it.swatch.c),
        }))
        .sort((a, b) => a.h.localeCompare(b.h)),
    };
    const file = path.join(ROOT, "public", "visual-index.json");
    const json = JSON.stringify({ ...index, built: undefined });
    const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
    if (before && JSON.stringify({ ...before, built: undefined }) === json) {
      console.log("index unchanged");
    } else {
      fs.writeFileSync(file, JSON.stringify(index));
      console.log(`wrote ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB, ${items.length} products)`);
    }
  }
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
