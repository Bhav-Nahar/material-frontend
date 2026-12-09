import { revalidateTag } from "next/cache";

/**
 * POST /api/revalidate  { tag }  header x-revalidate-secret
 *
 * Called by material-admin after a project is saved or deleted, so "Our work" updates at once
 * instead of within the hour. "offers" refreshes the product page offers (lib/offers.js) after a
 * discount is marked [PDP] in Shopify, instead of waiting out the hour. Only tags in ALLOWED can be refreshed: this endpoint is public, and
 * the secret plus the allowlist mean the worst a leaked secret does is refetch the project list.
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

  const { tag } = await request.json().catch(() => ({}));
  if (!ALLOWED.has(tag)) {
    return Response.json({ revalidated: false, error: `unknown tag: ${tag}` }, { status: 400 });
  }

  revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: true, tag, now: Date.now() });
}
