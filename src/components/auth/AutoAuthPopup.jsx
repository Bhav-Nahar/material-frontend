"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";

import { openAuthModal } from "@/redux/features/user/userSlice";
import { useRehydrated } from "@/hooks/useRehydrated";
import { hasPrompted, markPrompted } from "@/lib/authPrompt";

const SHOW_AFTER_MS = 15000;
const RETRY_MS = 5000;

const isBusy = () =>
  Boolean(document.querySelector('[role="dialog"]')) ||
  Boolean(document.activeElement?.matches("input, textarea, select, [contenteditable=true]"));

// Places the popup must not interrupt. /login and /checkout already ask for the same thing, and
// interrupting someone reading the terms with a discount wheel is the worst possible moment.
const EXCLUDED = [/^\/login$/, /^\/checkout(\/|$)/, /^\/pages\/(terms|privacy)/];

/**
 * Opens sign-up 15 seconds in for a visitor who isn't signed in.
 *
 * ALWAYS "signup" MODE. This is the one surface where the wheel is the right pitch: nobody asked for
 * this dialog, so it has about a second to justify interrupting, and a prize wheel does that faster
 * than any sentence. The header's "Log in" gets the photograph instead -- see AuthForm.
 *
 * DRIVES THE EXISTING DIALOG rather than rendering its own. The jewelry build's AutoAuthPopup
 * mounts a SECOND AuthDialog next to the global one, so two dialogs sit in the tree and either can
 * open over the other. Dispatching openAuthModal reuses the one GlobalAuthModal already renders.
 *
 * WAITS FOR REHYDRATION. `isAuthenticated` is false on the first render even for a signed-in
 * customer (see src/redux/provider.js -- no PersistGate, deliberately), and 15s is not reliably
 * long enough to assume otherwise on a slow device. Without this gate the popup eventually greets
 * returning customers with a signup offer. The jewelry build's version has this bug and is only
 * saved by PersistGate blocking its whole tree.
 *
 * ONCE, THEN A QUIET PERIOD shared with every other sign-in prompt -- see lib/authPrompt.js.
 *
 * NEVER OVER SOMETHING ELSE. It used to open on top of the quantity panel, between a customer and
 * "Add to cart", and take their tap. If a dialog or sheet is open, or a field is being typed in when
 * the time comes, it waits and asks again shortly after.
 */
export default function AutoAuthPopup() {
  const dispatch = useDispatch();
  const pathname = usePathname();
  const rehydrated = useRehydrated();
  const isAuthenticated = useSelector((state) => state.user.isAuthenticated);
  const isAuthModalOpen = useSelector((state) => state.user.isAuthModalOpen);

  // Signing in starts the quiet period too, so logging out is not answered with a signup offer.
  useEffect(() => {
    if (isAuthenticated) markPrompted();
  }, [isAuthenticated]);

  useEffect(() => {
    if (!rehydrated || isAuthenticated || isAuthModalOpen) return;
    if (hasPrompted()) return;
    if (EXCLUDED.some((pattern) => pattern.test(pathname || ""))) return;

    let timer;
    const show = () => {
      // Another tab may have asked while this one was waiting.
      if (hasPrompted()) return;
      if (isBusy() || document.hidden) {
        timer = setTimeout(show, RETRY_MS);
        return;
      }
      // Re-checked on fire: fifteen seconds is long enough for the customer to have signed in from
      // the header, or opened the dialog themselves, since the timer was set.
      dispatch((_, getState) => {
        const { user } = getState();
        if (user.isAuthenticated || user.isAuthModalOpen) return;
        markPrompted();
        dispatch(openAuthModal({ redirectPath: null, mode: "signup", source: "auto-popup-15s" }));
      });
    };
    timer = setTimeout(show, SHOW_AFTER_MS);

    return () => clearTimeout(timer);
  }, [pathname, rehydrated, isAuthenticated, isAuthModalOpen, dispatch]);

  return null;
}
