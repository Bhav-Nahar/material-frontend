"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const REVEAL_AT = 0.5; // fraction scratched before the rest clears itself
const BRUSH_RADIUS = 22;
const GRID = 20; // coverage tracked on a 20x20 grid -- no getImageData per stroke
const FLUTE = 10; // width of one flute in the foil, px

// The ticket's perforation line, and the two half-circle notches punched at it (lucira's ticket).
const PERF = "30%";
const NOTCH_MASK =
  `radial-gradient(circle at 0 ${PERF}, transparent 11px, #000 11.5px) left / 51% 100% no-repeat,` +
  `radial-gradient(circle at 100% ${PERF}, transparent 11px, #000 11.5px) right / 51% 100% no-repeat`;

const amountOf = (label) => Number(String(label || "").replace(/[^\d]/g, "")) || 0;

function useCountUp(target, run) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) return;
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 900);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);
  return run ? value : target;
}

/**
 * What is under the foil: the reward as a ticket, wordmark stub on top.
 *
 * SEALED (no prize yet): the ticket says "You've won" with the amount behind a lock. This is the
 * card scratched BEFORE signup (user, 2026-12-06: "scratch it first, then the details, then the
 * coupon is revealed"). The amount cannot be under that foil because it does not exist yet -- the
 * server draws it when the account is created (backend lib/prizes.js), which is what stops anyone
 * reloading until a ₹750 turns up. So the first scratch reveals THAT they won; signing up reveals
 * HOW MUCH.
 */
function Ticket({ prize, countUp, onUnlock }) {
  const reduce = useReducedMotion();
  const shown = useCountUp(amountOf(prize?.label), countUp && !reduce && Boolean(prize));
  return (
    <div
      className="relative flex h-full w-full select-none flex-col overflow-hidden rounded-xl"
      style={{ WebkitMask: NOTCH_MASK, mask: NOTCH_MASK }}
    >
      <div className="flex items-center justify-center bg-ink" style={{ flex: `0 0 ${PERF}` }}>
        <span className="font-display text-[13px] font-semibold uppercase leading-none tracking-[0.14em] text-white">
          Texture House
        </span>
      </div>
      <div className="absolute inset-x-4 border-t border-dashed border-line-strong" style={{ top: PERF }} />
      {prize ? (
        <div className="flex flex-1 flex-col items-center justify-center bg-surface px-3 text-center">
          <p className="text-sm text-subtle">You won</p>
          <p className="num mt-1 font-display text-[28px] font-bold leading-none text-ink">₹{shown} OFF</p>
          <p className="mt-1.5 text-xs text-subtle">on your first order</p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center bg-surface px-3 text-center">
          <p className="text-xs text-subtle">Your first-order offer</p>
          {/* The amount, BLURRED past reading (user, 2026-12-06: "blurry what they have got"). It is
              a shape, not a number: the real amount is drawn by the server at signup, so a readable
              figure here would be a promise the reveal could contradict. "888" because every digit
              blurs to the same blob -- nothing to squint at. The lock says it opens. */}
          <div className="relative mt-1.5">
            <p
              aria-hidden
              className="num select-none font-display text-[28px] font-bold leading-none text-ink"
              style={{ filter: "blur(7px)" }}
            >
              ₹888 OFF
            </p>
            {/* TAPPABLE when the dialog says where it leads (onUnlock): a lock reads as something to
                open, so opening it goes to the form that opens it (user, 2026-12-06). On the details screen it is a picture -- the form is already there. */}
            <span className="absolute inset-0 flex items-center justify-center">
              {onUnlock ? (
                <button
                  type="button"
                  onClick={onUnlock}
                  aria-label="Unlock your reward"
                  className="relative flex size-9 items-center justify-center rounded-full bg-ink text-white shadow-md transition-colors hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                >
                  <LockGlyph />
                </button>
              ) : (
                <span className="flex size-8 items-center justify-center rounded-full bg-ink text-white shadow-md">
                  <LockGlyph />
                </span>
              )}
            </span>
            <span className="sr-only">Amount hidden until you sign up</span>
          </div>
          <p className="mt-1.5 text-xs text-subtle">₹250 to ₹750 off</p>
        </div>
      )}
    </div>
  );
}

/**
 * The signup reward, as a scratch card shaped and finished like a gift voucher.
 *
 * QUIET ON PURPOSE (user, 2026-12-29: "can be professional"). The foil is a fluted stone laminate --
 * the thing this shop sells -- and orange is left to the one button beneath it. No sparks, bounce,
 * pulsing lock or pointing hand: the words on the foil say what to do.
 *
 * WHY NOT A WHEEL. Every Indian phone user has been trained by GPay, PhonePe and Paytm to scratch a
 * card after a transaction, so the gesture needs no explaining -- and it reads as a reward already
 * earned rather than a gamble being offered.
 *
 * IT DOES NOT DECIDE ANYTHING. The prize arrives from the server with the created account (see the
 * backend's lib/prizes.js). Scratching only uncovers what is already decided.
 *
 * TEASER MODE (no `prize`) draws an unscratchable card printed with the range -- a covered card shows
 * nothing, so the range has to be in print or the offer loses its number before anyone commits.
 */
export default function ScratchCard({ prize = null, sealed = false, startRevealed = false, onRevealed, onUnlock, className = "" }) {
  const reduce = useReducedMotion();
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const s = useRef({
    ctx: null, w: 0, h: 0, drawing: false, last: null, scratched: false, done: startRevealed,
    cells: new Uint8Array(GRID * GRID), count: 0, lastBuzz: 0,
  });
  const [started, setStarted] = useState(startRevealed);
  // startRevealed: the ticket shows at once, no foil -- the final coupon after signup. The customer
  // already scratched once; a second scratch for the same reward is a chore, not a moment.
  const [revealed, setRevealed] = useState(startRevealed);

  // Scratchable: a real prize, or the sealed "you've won" card shown before signup.
  const interactive = Boolean(prize) || sealed;

  const finish = useCallback(() => {
    if (s.current.done) return;
    s.current.done = true;
    s.current.drawing = false;
    navigator.vibrate?.([20, 40, 30]);
    setRevealed(true);
    onRevealed?.();
  }, [onRevealed]);

  // Paint the foil once. Repainting after a scratch would restore it, so resizes are ignored once
  // the first stroke has landed.
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !interactive || startRevealed) return;

    const paint = () => {
      const st = s.current;
      if (st.scratched) return;
      const w = wrap.offsetWidth;
      const h = wrap.offsetHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const foil = ctx.createLinearGradient(0, 0, w, h);
      foil.addColorStop(0, "#ddd5c8");
      foil.addColorStop(0.5, "#cdc3b3");
      foil.addColorStop(1, "#d8cfc1");
      ctx.fillStyle = foil;
      ctx.fillRect(0, 0, w, h);

      // Flutes: a shadow and a highlight per groove, as on the fluted laminates in the catalogue.
      for (let x = 0; x < w; x += FLUTE) {
        ctx.fillStyle = "rgba(28,27,25,0.07)";
        ctx.fillRect(x, 0, 1.5, h);
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillRect(x + 1.5, 0, 1.5, h);
      }

      Object.assign(st, { ctx, w, h });
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [interactive, startRevealed]);

  const markCoverage = (x, y) => {
    const st = s.current;
    const cw = st.w / GRID;
    const ch = st.h / GRID;
    const r = BRUSH_RADIUS * 0.8;
    for (let gy = Math.max(0, Math.floor((y - r) / ch)); gy <= Math.min(GRID - 1, Math.floor((y + r) / ch)); gy++) {
      for (let gx = Math.max(0, Math.floor((x - r) / cw)); gx <= Math.min(GRID - 1, Math.floor((x + r) / cw)); gx++) {
        const dx = (gx + 0.5) * cw - x;
        const dy = (gy + 0.5) * ch - y;
        const i = gy * GRID + gx;
        if (dx * dx + dy * dy <= r * r && !st.cells[i]) {
          st.cells[i] = 1;
          st.count++;
        }
      }
    }
  };

  const scratch = (from, to) => {
    const st = s.current;
    const { ctx } = st;
    if (!ctx || st.done) return;
    st.scratched = true;
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = BRUSH_RADIUS * 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x + 0.01, to.y);
    ctx.stroke();
    // Gritty edge: flecks of foil chip off around the stroke.
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = BRUSH_RADIUS * (0.8 + Math.random() * 0.6);
      ctx.beginPath();
      ctx.arc(to.x + Math.cos(a) * d, to.y + Math.sin(a) * d, 0.8 + Math.random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (BRUSH_RADIUS / 2)));
    for (let i = 0; i <= steps; i++) {
      markCoverage(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    }

    const progress = st.count / (GRID * GRID);
    // A tick of haptics every 15% cleared, so the card feels like it is giving way.
    const buzz = Math.floor((progress * 100) / 15);
    if (buzz > st.lastBuzz) {
      st.lastBuzz = buzz;
      navigator.vibrate?.(8);
    }
    if (progress >= REVEAL_AT) finish();
  };

  const toLocal = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const st = s.current;
    return { x: ((e.clientX - rect.left) * st.w) / rect.width, y: ((e.clientY - rect.top) * st.h) / rect.height };
  };

  if (!interactive) {
    // Teaser: the same foil, painted in CSS and inert. Nothing to scratch until there is a prize.
    return (
      <div
        className={`relative mx-auto aspect-[16/10] w-full max-w-[280px] overflow-hidden rounded-xl select-none ${className}`}
        style={{
          background:
            "repeating-linear-gradient(0deg, rgba(255,255,255,.14) 0 1px, transparent 1px 28px)," +
            "repeating-linear-gradient(90deg, rgba(255,255,255,.14) 0 1px, transparent 1px 28px)," +
            "linear-gradient(135deg, #e4551a 0%, #c9440f 50%, #e4551a 100%)",
        }}
        aria-hidden
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
          <span className="font-display text-on-action max-md:text-[11px] max-md:leading-tight md:text-xl">
            ₹250–₹750
          </span>
          <span className="text-on-action/75 max-md:hidden md:text-[11px]">Scratch it after you sign up</span>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className={`relative mx-auto aspect-[8/5] w-full max-w-[320px] ${className}`}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="absolute inset-0 rounded-xl shadow-[0_8px_24px_rgba(28,27,25,0.14)]">
        <div className="absolute inset-0">
          <Ticket prize={prize} countUp={revealed} onUnlock={revealed ? onUnlock : undefined} />
        </div>

        {!startRevealed && (
        <motion.div
          ref={wrapRef}
          className="absolute inset-0 overflow-hidden rounded-xl"
          animate={revealed ? { opacity: 0 } : { opacity: 1 }}
          transition={{ duration: reduce ? 0 : 0.45, ease: "easeOut" }}
          style={{ pointerEvents: revealed ? "none" : "auto" }}
        >
          <canvas
            ref={canvasRef}
            className="absolute inset-0 block h-full w-full"
            style={{ touchAction: "none", cursor: revealed ? "default" : "grab" }}
            onPointerDown={(e) => {
              if (s.current.done) return;
              e.preventDefault();
              canvasRef.current.setPointerCapture?.(e.pointerId);
              const p = toLocal(e);
              s.current.drawing = true;
              s.current.last = p;
              setStarted(true);
              scratch(p, p);
            }}
            onPointerMove={(e) => {
              if (!s.current.drawing) return;
              e.preventDefault();
              const p = toLocal(e);
              scratch(s.current.last, p);
              s.current.last = p;
            }}
            onPointerUp={() => (s.current.drawing = false)}
            onPointerCancel={() => (s.current.drawing = false)}
            onPointerLeave={() => (s.current.drawing = false)}
          />

          {/* Idle shimmer until the first scratch */}
          {!started && !reduce && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="th-scratch-shimmer absolute inset-y-0 -left-1/2 w-1/2" />
            </div>
          )}

          <AnimatePresence>
            {!started && (
              <motion.div
                key="hint"
                initial={false}
                exit={{ opacity: 0 }}
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-ink"
              >
                <span className="num font-display text-[26px] font-semibold leading-none tracking-[-0.01em]">
                  ₹250 – ₹750
                </span>
                <span className="mt-2 text-xs text-ink/75">off your first order</span>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
        )}
      </div>

      {/* Pointer events are not guaranteed -- a trackpad, a screen reader, or a browser that swallows
          them all end at the same dead card. This is the way out, visible from the start. The sealed
          card does not need it: "Claim my offer" sits under it and goes to the same place. */}
      {!revealed && !sealed && (
        <button
          type="button"
          onClick={finish}
          className="absolute bottom-2 right-3 z-10 text-[11px] text-ink/75 underline underline-offset-2"
        >
          Reveal
        </button>
      )}

      <style>{`
        .th-scratch-shimmer {
          background: linear-gradient(100deg, transparent 0%, rgba(255,255,255,.38) 50%, transparent 100%);
          animation: thScratchShimmer 4s ease-in-out infinite;
        }
        @keyframes thScratchShimmer {
          0% { transform: translateX(0); }
          60%, 100% { transform: translateX(400%); }
        }
      `}</style>
    </motion.div>
  );
}

function LockGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="relative size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
