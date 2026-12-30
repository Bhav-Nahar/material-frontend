// Cloudflare build config for @opennextjs/cloudflare. See wrangler.jsonc for the bindings.
//
// Pages with `revalidate` (search: 5 min, products: 15 min) keep their rendered copies in R2, and
// the Durable Object queue regenerates a stale page in the background -- the visitor who finds it
// stale still gets the old copy instantly, the same stale-while-revalidate Vercel does.
// The tag cache is what makes /api/revalidate (revalidateTag, revalidatePath) do anything here: it
// records when a page or tag was refreshed, and cached copies older than that are not served.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import doShardedTagCache from "@opennextjs/cloudflare/overrides/tag-cache/do-sharded-tag-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  queue: doQueue,
  tagCache: doShardedTagCache({ baseShardSize: 4 }),
});
