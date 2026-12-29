/**
 * How often sign-in may ask by itself: once, then quiet for QUIET_MINUTES.
 *
 * The 15-second signup offer and the first-save wishlist prompt share this, so they never arrive back
 * to back. GlobalAuthModal also starts the quiet period whenever the dialog opens for ANY reason:
 * someone who has just closed the login box they opened themselves has already answered.
 *
 * A PAUSE, NOT A LOCK (user, 2026-12-29: "keep it little flexible"). Someone still browsing half an
 * hour later may well be readier to sign up than they were at fifteen seconds, so they can be asked
 * again on their next page. To ask more or less often, change this one number.
 *
 * A cookie rather than sessionStorage, which belongs to one tab: a product opened in a new tab would
 * start the count again.
 */
export const QUIET_MINUTES = 30;

const KEY = "th_auth_prompted";

// Covers a browser that refuses cookies: the pause still holds until the page is reloaded.
let quietUntil = 0;

export function hasPrompted() {
  if (Date.now() < quietUntil) return true;
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").includes(`${KEY}=1`);
}

export function markPrompted() {
  quietUntil = Date.now() + QUIET_MINUTES * 60 * 1000;
  if (typeof document !== "undefined") {
    document.cookie = `${KEY}=1; path=/; max-age=${QUIET_MINUTES * 60}; SameSite=Lax`;
  }
}
