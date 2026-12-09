"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Camera } from "lucide-react";

/**
 * The camera in the search bar. A tap opens the device's own picker straight away -- on a phone
 * that sheet already offers "Take photo" and "Photo library", so there is no panel of ours in
 * between. The chosen photo goes to a short framing step, and the matches land on /search like
 * any other search.
 *
 * The framing dialog -- and with it the model, the index and transformers.js -- loads only once a
 * photo is chosen, never with the page: search-by-photo costs a visitor nothing until they use it.
 *
 * `label` turns the icon into a text button (the "Try another photo" link on the results page).
 */
const VisualSearchDialog = dynamic(() => import("./VisualSearchDialog"), { ssr: false });

export default function VisualSearchButton({ className = "", label }) {
  const [file, setFile] = useState(null);

  return (
    <>
      <label
        title="Search by photo"
        className={
          label
            ? `inline-flex cursor-pointer items-center gap-1.5 ${className}`
            : `flex size-8 cursor-pointer items-center justify-center rounded-sm text-subtle transition-colors hover:bg-surface hover:text-ink focus-within:ring-1 focus-within:ring-ink ${className}`
        }
      >
        <Camera size={label ? 14 : 18} strokeWidth={1.5} aria-hidden="true" />
        {label}
        <input
          type="file"
          accept="image/*"
          aria-label="Search by photo"
          className="sr-only"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = ""; // the same photo can be chosen twice in a row
            if (chosen?.type.startsWith("image/")) setFile(chosen);
          }}
        />
      </label>
      {file && <VisualSearchDialog file={file} onClose={() => setFile(null)} />}
    </>
  );
}
