"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Minus, Plus } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { PHOTO_THUMB_KEY } from "@/components/search/PhotoQuery";
import { pushPhotoSearch } from "@/lib/gtm";
import { isModelCached, searchByPhoto } from "@/lib/visualSearch";
import { codeOf } from "@/lib/visualSearch.shared";
import { buildWhatsappLink } from "@/lib/whatsapp";
import { WHATSAPP_NUMBER } from "@/data/footer";
import WhatsappIcon from "@/components/common/WhatsappIcon";

// WhatsApp can't attach a photo from a link: the message is typed in, the customer adds the image.
const HELP_LINK =
  WHATSAPP_NUMBER &&
  buildWhatsappLink(WHATSAPP_NUMBER, [
    "Hi Texture House, I'd like to send you an image of a laminate. Can you help me find it?",
  ]);

/** Matches sent to the results page: two screens of the grid, the rest is noise. */
const SHOWN = 24;

/* Starts small and centred: tested on a studio shot, a 60% square took in the wall either side of
   the board and the right laminate fell out of the top 12; on the board alone it came first. */
const START_FRAME = { x: 0.3, y: 0.3, size: 0.4 };

/**
 * The one step search-by-photo adds to a normal search: frame the surface, then the matches open
 * on /search?photo=… -- the same results page a typed search lands on.
 *
 * FRAMING IS A STEP, not an option. A customer's photo is usually a room; the model compares
 * surfaces, so the square they drag over the cabinet door is the difference between "this walnut"
 * and "something with a sofa in it".
 *
 * What reaches the URL is the matched product codes, in order, which say nothing about the photo.
 * The thumbnail on the results page is a tiny copy of the crop kept in this tab's sessionStorage.
 */
export default function VisualSearchDialog({ file, onClose }) {
  const router = useRouter();
  const [src, setSrc] = useState(null);
  const [frame, setFrame] = useState(START_FRAME); // fractions of the shown image
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const imgRef = useRef(null);
  const boxRef = useRef(null);
  const drag = useRef(null);
  const findRef = useRef(null);
  // The shown image's size, measured -- the frame is drawn and clamped against it.
  const [bs, setBs] = useState({ w: 0, h: 0 });

  // The photo's object URL, released when the dialog goes.
  useEffect(() => {
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with an external resource
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) =>
      setBs({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [src]);

  /* The frame is a square in SCREEN pixels, stored as fractions of the shown image so it survives
     a resize, and converted to the photo's own pixels only when matching. */
  const clamp = (f) => {
    if (!bs.w) return f;
    const sizePx = f.size * Math.min(bs.w, bs.h);
    return {
      size: f.size,
      x: Math.min(Math.max(0, f.x), 1 - sizePx / bs.w),
      y: Math.min(Math.max(0, f.y), 1 - sizePx / bs.h),
    };
  };

  // Resizing keeps the square's centre where it is (not its top-left corner).
  const resize = (f, size) => {
    if (!bs.w) return { ...f, size };
    const d = ((f.size - size) * Math.min(bs.w, bs.h)) / 2;
    return clamp({ size, x: f.x + d / bs.w, y: f.y + d / bs.h });
  };

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, start: frame };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || !bs.w) return;
    setFrame(
      clamp({
        size: d.start.size,
        x: d.start.x + (e.clientX - d.px) / bs.w,
        y: d.start.y + (e.clientY - d.py) / bs.h,
      }),
    );
  };
  const onPointerUp = () => (drag.current = null);

  const find = async () => {
    const img = imgRef.current;
    if (!img || !bs.w) return;
    const scale = img.naturalWidth / bs.w;
    const crop = {
      x: frame.x * img.naturalWidth,
      y: frame.y * img.naturalHeight,
      size: frame.size * Math.min(bs.w, bs.h) * scale,
    };

    setBusy(true);
    setError("");
    setProgress(null);
    const started = performance.now();
    const firstRun = !(await isModelCached());
    const track = (status, extra) =>
      pushPhotoSearch({
        status,
        frameSize: Math.round(frame.size * 100),
        firstRun,
        durationMs: Math.round(performance.now() - started),
        ...extra,
      });
    try {
      // The download bar only for a real download; a cached model loads in a moment.
      const ranked = await searchByPhoto(img, crop, (loaded, total) => {
        if (firstRun) setProgress(total ? loaded / total : null);
      });
      const codes = ranked.map((r) => codeOf(r.h)).filter(Boolean).slice(0, SHOWN);
      track("matched", { topMatch: codes[0] ?? "" });
      saveThumb(img, crop, codes.join(","));
      router.push(`/search?photo=${codes.join(",")}`);
      onClose();
    } catch (err) {
      track("failed", { error: err?.message || "unknown" });
      setError(err?.message || "Something went wrong");
      setBusy(false);
    }
  };

  const sizePct = Math.round(frame.size * 100);
  const downloading = busy && progress !== null && progress < 1;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        // Opening focus goes to "Find matches" (Enter searches), not the first control -- on the
        // slider it drew a focus box around a control nobody had touched yet.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          findRef.current?.focus({ focusVisible: false });
        }}
        className="flex max-h-[100dvh] flex-col gap-0 overflow-hidden rounded-none p-0 max-sm:h-[100dvh] max-sm:max-w-full sm:max-w-xl sm:rounded-lg">
        <div className="border-b border-line px-5 py-4 pr-12">
          <DialogTitle className="font-display text-lg tracking-[-0.02em]">Search by photo</DialogTitle>
          <DialogDescription className="mt-0.5 flex items-center gap-1.5 text-xs text-subtle">
            <Lock size={12} strokeWidth={1.75} aria-hidden="true" />
            Matched on your device. Your photo is never uploaded.
          </DialogDescription>
        </div>

        {HELP_LINK && (
          <a
            data-promo="photoSearchWhatsapp"
            href={HELP_LINK}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 border-b border-line bg-surface px-5 py-3 text-xs text-ink transition-colors hover:bg-paper"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-[#25D366]/10 text-[#25D366]">
              <WhatsappIcon className="size-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block font-medium">Send us your image and we&rsquo;ll find it</span>
              <span className="block text-subtle">Message us on WhatsApp and share the photo there.</span>
            </span>
          </a>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <p className="text-sm text-ink">Drag the square onto the surface only, not the wall around it.</p>
          <div className="mt-3 flex justify-center rounded-sm bg-paper">
            {/* overflow-hidden: the square's dimming shadow must stop at the photo's edge. */}
            <div
              ref={boxRef}
              className={`relative touch-none select-none overflow-hidden rounded-sm ${busy ? "pointer-events-none" : ""}`}
            >
              {src && (
                // eslint-disable-next-line @next/next/no-img-element -- a local object URL
                <img
                  ref={imgRef}
                  src={src}
                  alt="Your photo"
                  draggable={false}
                  className="block max-h-[52dvh] w-auto max-w-full"
                />
              )}
              {bs.w > 0 && (
                // A crop frame: the photo outside it dimmed (by its own shadow, clipped above), a
                // hairline edge, corner brackets to grab, and thirds lines for aiming.
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Area to match"
                  aria-valuenow={sizePct}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  className="group absolute cursor-grab outline-none ring-1 ring-white/90 shadow-[0_0_0_9999px_rgba(28,27,25,0.5)] active:cursor-grabbing focus-visible:ring-2"
                  style={{
                    left: `${frame.x * 100}%`,
                    top: `${frame.y * 100}%`,
                    width: `${frame.size * Math.min(bs.w, bs.h)}px`,
                    aspectRatio: "1",
                  }}
                >
                  <span className="pointer-events-none absolute inset-0" aria-hidden="true">
                    <span className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
                    <span className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
                    <span className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
                    <span className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
                  </span>
                  {[
                    "-left-[3px] -top-[3px] border-l-[3px] border-t-[3px]",
                    "-right-[3px] -top-[3px] border-r-[3px] border-t-[3px]",
                    "-left-[3px] -bottom-[3px] border-l-[3px] border-b-[3px]",
                    "-right-[3px] -bottom-[3px] border-r-[3px] border-b-[3px]",
                  ].map((pos) => (
                    <span key={pos} className={`pointer-events-none absolute size-4 border-white ${pos}`} aria-hidden="true" />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* The same slider as the price filter. Smaller left, larger right. */}
          <div className="mx-auto mt-5 flex max-w-sm items-center gap-3 text-subtle">
            <Minus size={14} strokeWidth={1.75} aria-hidden="true" />
            <Slider
              min={25}
              max={100}
              value={[sizePct]}
              disabled={busy}
              aria-label="Square size"
              onValueChange={([v]) => setFrame((f) => resize(f, v / 100))}
            />
            <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
          </div>

          {error && (
            <p role="alert" className="mt-4 text-xs text-action-ink">
              We couldn&rsquo;t match that photo: {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:pb-4">
          <p className="min-w-0 text-xs text-meta" aria-live="polite">
            {downloading
              ? `Getting the matcher ready · ${Math.round(progress * 100)}% (first time only)`
              : busy
                ? "Finding matches…"
                : "Tip: daylight, no flash, close to the surface."}
          </p>
          <button
            ref={findRef}
            type="button"
            onClick={find}
            disabled={busy}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-sm bg-action px-6 py-3 text-xs font-medium uppercase tracking-wide text-on-action transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-70"
          >
            {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {error ? "Try again" : "Find matches"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A 96px copy of the framed square for the results page's header; this tab only. */
function saveThumb(img, crop, photo) {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    c.getContext("2d").drawImage(img, crop.x, crop.y, crop.size, crop.size, 0, 0, 96, 96);
    sessionStorage.setItem(PHOTO_THUMB_KEY, `${photo}|${c.toDataURL("image/jpeg", 0.8)}`);
  } catch {
    // Private mode or a full storage: the results page simply shows a camera icon instead.
  }
}
