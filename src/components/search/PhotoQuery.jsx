"use client";

import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Camera } from "lucide-react";

/**
 * sessionStorage key for the framed square's 96px thumbnail (written by VisualSearchDialog), stored
 * as "<photo param>|<data URL>" so it only shows beside the matches it produced -- not beside a
 * results link opened later in the same tab.
 */
export const PHOTO_THUMB_KEY = "photo-search-thumb";

const noSubscribe = () => () => {};
const readThumb = () => {
  try {
    return sessionStorage.getItem(PHOTO_THUMB_KEY);
  } catch {
    return null;
  }
};

/**
 * The photo search's "query": the square the customer framed, where a typed search shows its words.
 * Read after hydration (the server has no sessionStorage); a shared link, or a new tab, has no
 * thumbnail and shows a camera instead.
 */
export default function PhotoQuery() {
  const photo = useSearchParams().get("photo");
  const stored = useSyncExternalStore(noSubscribe, readThumb, () => null);
  const sep = stored?.indexOf("|") ?? -1;
  const thumb = sep > 0 && stored.slice(0, sep) === photo ? stored.slice(sep + 1) : null;
  return (
    <span className="relative inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-line bg-surface align-middle lg:size-12">
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local data URL
        <img src={thumb} alt="Your photo" className="size-full object-cover" />
      ) : (
        <Camera size={18} strokeWidth={1.5} className="text-subtle" aria-hidden="true" />
      )}
    </span>
  );
}
