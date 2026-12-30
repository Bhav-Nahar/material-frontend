import { revalidatePath, revalidateTag } from "next/cache";
import { canRevalidatePath } from "@/lib/revalidatePaths";

/**
 * POST /api/revalidate  { tag } or { path }  header x-revalidate-secret
 *
 * Called by material-admin after a project is saved or deleted, so "Our work" updates at once
 * instead of within the hour. "offers" refreshes the product page offers (lib/offers.js) after a
 * discount is marked [PDP] in Shopify, instead of waiting out the hour.
 *
 * `path` refreshes ONE page after an edit in Shopify -- "/collections/grey-glossy-laminates" -- and
 * the Shopify data behind it: title, description, copy, products. Every other page keeps its copy.
 *
 * Only tags in ALLOWED and paths canRevalidatePath accepts can be refreshed: this endpoint is
 * public, and the secret plus the allowlists mean the worst a leaked secret does is refetch pages.
 *
 * Needs the tag cache in open-next.config.ts. Without one, both calls answer "revalidated" on
 * Cloudflare and do nothing.
 *
 * `{ expire: 0 }`: the next visitor gets fresh data, not the stale copy -- the person who just
 * pressed Save is that visitor, and seeing the old version reads as "it didn't work".
 */
const ALLOWED = new Set(["projects", "offers"]);

export async function POST(request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || request.headers.get("x-revalidate-secret") !== secret) {
    return Response.json({ revalidated: false, error: "unauthorized" }, { status: 401 });
  }

  const { tag, path } = (await request.json().catch(() => null)) ?? {};
  if (path !== undefined) {
    if (!canRevalidatePath(path)) {
      return Response.json({ revalidated: false, error: "path not allowed" }, { status: 400 });
    }
    revalidatePath(path);
    return Response.json({ revalidated: true, path, now: Date.now() });
  }
  if (!ALLOWED.has(tag)) {
    return Response.json({ revalidated: false, error: `unknown tag: ${tag}` }, { status: 400 });
  }

  revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: true, tag, now: Date.now() });
}
