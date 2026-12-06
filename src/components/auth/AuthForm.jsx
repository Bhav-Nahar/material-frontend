"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { AlertCircle, ArrowRight, Check, Copy, Heart, Loader2, Lock, Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  attachCartApi,
  mergeWishlistApi,
  registerCustomer,
  sendOtpApi,
  verifyOtpApi,
} from "@/lib/api";
import { getStoredUtms } from "@/lib/attribution";
import { pushLogin, pushSignup } from "@/lib/gtm";
import { login } from "@/redux/features/user/userSlice";
import { getSessionId, syncCart } from "@/redux/features/cart/cartSlice";
import { fetchWishlist } from "@/redux/features/wishlist/wishlistSlice";
import ScratchCard from "./ScratchCard";

// The login panel's photograph: the laminate range (walnut, oak, stone-look, sage, ivory) in one shot.
// Kept on Shopify's CDN (Files: login-laminates.jpg) so it goes through shopifyLoader.
const LOGIN_IMAGE = {
  src: "https://cdn.shopify.com/s/files/1/0783/9472/0342/files/login-laminates.jpg?v=1796442155",
  alt: "Walnut, oak, stone-look, sage and ivory laminate sheets leaning against a fluted walnut wall",
};

// Six digits by email. Must match OTP_LENGTH in the backend's lib/emailOtp.js -- rendering six boxes
// for a four-digit code leaves two empty forever and the auto-submit never fires. (The parked SMS
// form, AuthFormSms, uses MSG91's four.)
const OTP_LENGTH = 6;
const RESEND_SECONDS = 60; // matches the backend's per-address cooldown

const MOBILE_RE = /^[6-9]\d{9}$/;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The misspellings that actually happen on a phone keyboard, mapped to what was meant. A code sent to
// "gmial.com" never arrives, and the customer blames us -- so we ask before sending, never correct
// silently (some of these are real domains someone may genuinely use).
const DOMAIN_FIXES = {
  "gmial.com": "gmail.com", "gamil.com": "gmail.com", "gmai.com": "gmail.com", "gmal.com": "gmail.com",
  "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmaill.com": "gmail.com",
  "gnail.com": "gmail.com", "yahoo.co": "yahoo.com", "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com",
  "hotmial.com": "hotmail.com", "hotmai.com": "hotmail.com", "outlok.com": "outlook.com",
  "outlook.co": "outlook.com", "rediffmail.co": "rediffmail.com", "icloud.co": "icloud.com",
};
export function suggestEmail(email) {
  const [user, domain] = email.trim().toLowerCase().split("@");
  const fix = user && domain && DOMAIN_FIXES[domain];
  return fix ? `${user}@${fix}` : null;
}

// One message per field, shown UNDER that field. A single line at the bottom of the form made the
// customer hunt for which of three boxes it meant -- on a phone, often one scrolled out of view.
function validate(form, { needDetails, needEmail }) {
  const errors = {};
  if (needDetails && !form.firstName.trim()) errors.firstName = "Please enter your name";
  if (needEmail && !EMAIL_RE.test(form.email.trim())) {
    errors.email = form.email.trim() ? "That email doesn't look right" : "Please enter your email";
  }
  if (needDetails && !MOBILE_RE.test(form.mobile)) {
    errors.mobile = form.mobile ? "Enter a 10-digit mobile number starting with 6–9" : "Please enter your mobile number";
  }
  return errors;
}
const FIELD_IDS = { firstName: "auth-name", email: "auth-email", mobile: "auth-mobile" };

/**
 * Sign in and sign up, one flow, two faces.
 *
 * SIGNUP: scratch a sealed card ("you've won", amount locked) -> name + email + mobile -> emailed
 *         code -> the coupon revealed. Lucira's order, scratch-first (user, 2026-12-06): the scratch
 *         is the hook, so it comes before any typing, and the amount is what the details buy.
 * LOGIN:  email -> emailed code -> done.
 *
 * EMAIL OTP (Resend), not SMS, until Texture House has its own DLT template -- the SMS version of
 * this form is AuthFormSms.jsx, parked. The mobile is still collected at signup because checkout
 * needs it (Razorpay contact, the number the delivery crew calls), but it is not what you log in with.
 *
 * Collecting the details BEFORE the OTP costs some step-one completion, and buys a real name and
 * email on every account instead of half-registered phone numbers. It also means the reward lands
 * immediately after verification rather than after a second form, which is the whole point of the
 * scratch card: verify, scratch, done.
 *
 * The two modes are a presentation choice, not a fork in the logic. verify-otp reports whether the
 * email already has an account, so picking the "wrong" entrance costs a customer nothing:
 *   - signup with an existing email -> logged straight in (no prize; they are not a new customer)
 *   - login with an unknown email   -> asked for name and mobile, then registered and given the card
 *
 * Extracted from the jewelry build's OtpSpinAuth, which is 916 lines because the wheel, the
 * Ornaverse calls, the prize coupon map and the auth flow all live in one component.
 */
export default function AuthForm({ onSuccess, onClose, redirectPath, mode = "login" }) {
  const dispatch = useDispatch();
  const router = useRouter();
  const authRedirectPath = useSelector((state) => state.user.authRedirectPath);
  const cartId = useSelector((state) => state.cart.cartId);
  // Which entry point opened the dialog — tagged onto the customer so the Shopify admin can answer
  // "where do signups actually come from?" without any analytics tooling.
  const authSource = useSelector((state) => state.user.authSource);

  // Local, so the customer can correct the entrance they came through without closing the dialog.
  const [authMode, setAuthMode] = useState(mode);
  const signup = authMode === "signup";
  // Opened by "Proceed to checkout", not by a marketing surface. Same flow, different promise: this
  // one is a security step on the way to an order, so it drops the discount card and the photograph
  // and says why the email is required.
  const checkout = authSource === "cart-checkout";
  // Opened by the first wishlist save, not by anyone asking to log in. CaratLane's shape (user,
  // 2026-08-22): ONE column, one field, one sentence about the list. The two-panel 720px box is
  // right for someone who came to sign in and wrong as an answer to a heart tap -- it arrives as a
  // page-sized interruption on top of an action that already succeeded, so it reads as a gate.
  const wishlist = authSource === "wishlist";
  // Both of these are asks made in the middle of something else, so both drop the decoration and
  // the "create an account instead" detour and keep the single field.
  const compact = checkout || wishlist;

  // SIGNUP: card -> details -> otp -> scratch (the reveal). LOGIN: email -> otp -> (details, if the
  // email turned out to be new) -> scratch. A compact signup skips the card: no game mid-checkout.
  const startStep = (m) => (m === "signup" ? (compact ? "details" : "card") : "email");
  const [step, setStep] = useState(() => startStep(mode));
  const [form, setForm] = useState({ firstName: "", email: "", mobile: "", acceptsMarketing: true });
  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(""));
  const [otpProof, setOtpProof] = useState(null);
  const [prize, setPrize] = useState(null);
  // Held back rather than logged in on arrival: `login` closes the modal, which would take the card
  // off screen before it has been scratched.
  const [pendingSession, setPendingSession] = useState(null);
  const [scratched, setScratched] = useState(false);
  // The sealed card on the first screen -- scratched means "they know they won", not the amount.
  const [cardScratched, setCardScratched] = useState(false);
  // The account was created but the backend could not open a session for it (see the backend's
  // REGISTERED_LOGIN_REQUIRED). The prize is still shown; then one ordinary login.
  const [accountReady, setAccountReady] = useState(false);

  // From "account ready" to the email login, the address already filled in.
  const goToLogin = () => {
    setAuthMode("login");
    setOtpProof(null);
    setOtp(Array(OTP_LENGTH).fill(""));
    setError(null);
    setFieldErrors({});
    setStep("email");
  };
  const [copied, setCopied] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const emailSuggestion = suggestEmail(form.email);

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    // Typing into a field answers its error; the others keep theirs until they are fixed too.
    if (fieldErrors[key]) setFieldErrors(({ [key]: _, ...rest }) => rest);
  };

  // Returns true when the visible fields are valid; otherwise marks them and moves focus to the first
  // one that needs attention, so a phone scrolls it into view above the keyboard.
  const check = (needDetails, needEmail) => {
    const errors = validate(form, { needDetails, needEmail });
    setFieldErrors(errors);
    const first = Object.keys(FIELD_IDS).find((k) => errors[k]);
    if (first) document.getElementById(FIELD_IDS[first])?.focus();
    return !first;
  };
  const [cooldown, setCooldown] = useState(0);

  const otpRefs = useRef([]);

  // The pendingSession, reachable from the unmount cleanup. If the dialog is dismissed at the
  // scratch step (Escape, backdrop tap) the account ALREADY EXISTS server-side and the session
  // cookie is set -- abandoning it here would show logged-out UI over a logged-in backend and cost
  // the customer a second emailed code to get back in. The cleanup finishes the login instead.
  const pendingRef = useRef(null);
  const finishLoginRef = useRef(null);
  useEffect(
    () => () => {
      if (pendingRef.current) finishLoginRef.current?.(pendingRef.current, true);
    },
    [],
  );

  // Following a header link changes the intent behind an already-open dialog.
  useEffect(() => {
    setAuthMode(mode);
    setStep(startStep(mode));
    setError(null);
    setFieldErrors({});
    // startStep reads only `compact`, which is fixed for the life of the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // The first field takes focus on a DESKTOP only. On a phone autofocus opens the keyboard the
  // instant the sheet appears, covering the offer before it has been read -- the customer should
  // tap in when they choose to.
  const firstFieldId = signup || otpProof ? "auth-name" : "auth-email";
  useEffect(() => {
    if (step !== "details" && step !== "email") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const t = setTimeout(() => document.getElementById(firstFieldId)?.focus(), 60);
    return () => clearTimeout(t);
  }, [step, firstFieldId]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Everything that has to happen once a session exists, in one place. The guest cart and wishlist
  // are keyed by a random sessionId; without these two calls, signing in looks like losing them.
  const finishLogin = useCallback(
    /**
     * @param {boolean} isNew whether `register` just created this account. Both paths end here --
     *   a signup and a login-that-turned-out-to-be-new are the same screen -- so the ONE thing
     *   that tells `signup` from `login` is which caller we came from, and it has to be passed.
     *   Defaulting to false keeps a mis-wired caller reporting a login rather than inventing an
     *   acquisition.
     */
    async (data, isNew = false) => {
      // Before the dispatch: `login` can close the modal and unmount this form, and the unmount
      // cleanup below must not run finishLogin a second time for a session already finished.
      pendingRef.current = null;
      dispatch(login({ user: data.user, accessToken: data.accessToken }));
      // Before the merges: those await the network, and an event that fires only if the wishlist
      // API answers is an event that under-reports every time it does not.
      (isNew ? pushSignup : pushLogin)(data.user, "email_otp");

      // allSettled, not all: a wishlist that failed to merge must not stop the cart attaching, and
      // neither should keep the customer out of a session they already verified for.
      // The token is passed explicitly (same as attachCartApi): redux-persist has not flushed the
      // session to localStorage yet, so apiFetch's own lookup would send the merge unauthenticated.
      await Promise.allSettled([
        mergeWishlistApi(getSessionId(), data.accessToken),
        attachCartApi({ cartId }, data.accessToken),
      ]);
      dispatch(fetchWishlist());
      dispatch(syncCart());

      const target = redirectPath || authRedirectPath;
      if (target) router.push(target);
      onSuccess?.(data);
    },
    [dispatch, cartId, redirectPath, authRedirectPath, router, onSuccess],
  );
  // In an effect, not during render -- writing a ref mid-render is unreliable under the compiler.
  useEffect(() => {
    finishLoginRef.current = finishLogin;
  }, [finishLogin]);

  const sendOtp = async () => {
    setError(null);
    if (!check(signup, true)) return;

    setBusy(true);
    try {
      await sendOtpApi(form.email);
      setStep("otp");
      setCooldown(RESEND_SECONDS);
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      setError(err?.message || "Could not send the OTP. Please try again.");
      // Server-side throttle: sync the visible cooldown to ITS clock, so "Resend code" is not an
      // enabled button the server will keep refusing.
      const retryAfter = Number(err?.data?.retryAfter);
      if (retryAfter > 0) setCooldown(Math.ceil(retryAfter));
    } finally {
      setBusy(false);
    }
  };

  // Registers and moves to the card. Shared by both paths, because a signup and a login-that-turned-
  // out-to-be-new end in exactly the same place.
  const register = useCallback(
    async (proof, details) => {
      const [firstName, ...rest] = details.firstName.trim().split(/\s+/);
      const data = await registerCustomer({
        otpProof: proof,
        firstName,
        lastName: rest.join(" "),
        // The email is read from the proof server-side; the mobile is the one thing this body adds.
        mobile: details.mobile,
        acceptsMarketing: details.acceptsMarketing,
        // Captured at submit, not at mount: someone can browse three PDPs with the dialog open, and
        // the page they were on when they committed is the one that converted them.
        signupPath: typeof window !== "undefined" ? window.location.pathname : "",
        signupSource: authSource || "direct",
        // The campaign that brought them in, which may have been weeks and several visits ago --
        // read from the stored attribution rather than from this URL, which usually has none.
        utms: getStoredUtms(),
      });

      // The card is skipped at checkout -- a game show between the cart and the payment page is both
      // unprofessional and a place to abandon. The prize is still issued by the backend and sits on
      // the account, so nothing is lost; they meet it in their account, not mid-order.
      // Created, but no session (Shopify had not caught up with the new account). NOT an error: the
      // account and its prize exist, so say so, reveal the prize, and route to a normal login.
      if (data.status === "REGISTERED_LOGIN_REQUIRED") {
        pushSignup(data.user, "email_otp");
        setAccountReady(true);
        if (data.prize && !checkout) {
          setPrize(data.prize);
          setScratched(true);
          setStep("scratch");
        } else {
          goToLogin();
        }
        return;
      }

      if (data.prize && !checkout) {
        setPrize(data.prize);
        setPendingSession(data);
        pendingRef.current = data;
        // Revealed outright: they scratched at the start, so this is the payoff, not a second chore.
        setScratched(true);
        setStep("scratch");
      } else {
        await finishLogin(data, true);
      }
    },
    [finishLogin, authSource, checkout],
  );

  const handleVerify = async (code) => {
    setError(null);
    setBusy(true);
    try {
      const data = await verifyOtpApi(form.email, code);

      if (data.status !== "REGISTER_REQUIRED") {
        // Known email. Straight in, no card — the reward is for first orders.
        await finishLogin(data);
        return;
      }

      setOtpProof(data.otpProof);
      if (form.firstName.trim() && MOBILE_RE.test(form.mobile)) {
        // Its own catch: the OTP is already verified and CONSUMED here, so a register failure
        // ("that email is already registered") must land on the details screen where it can be
        // fixed -- not wipe the OTP boxes and invite a retry of a code that will never work again.
        try {
          await register(data.otpProof, form);
        } catch (err) {
          setError(err?.message || "Could not create your account");
          setStep("details");
        }
      } else {
        // Came through Log in with an email we have never seen. We hold a valid OTP proof, so ask
        // only for the two things still missing rather than starting them over.
        setStep("details");
      }
    } catch (err) {
      setError(err?.message || "That OTP didn't work. Try again.");
      setOtp(Array(OTP_LENGTH).fill(""));
      otpRefs.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  };

  // The details step does double duty: before the OTP for a signup, after it for a new email that
  // arrived through Log in. Holding a proof is what tells them apart.
  const submitDetails = async () => {
    if (!otpProof) return sendOtp();

    setError(null);
    if (!check(true, false)) return;

    setBusy(true);
    try {
      await register(otpProof, form);
    } catch (err) {
      setError(err?.message || "Could not create your account");
    } finally {
      setBusy(false);
    }
  };

  const otpValue = otp.join("");

  const setOtpAt = (index, value) => {
    const digits = value.replace(/\D/g, "");
    if (!digits) {
      const next = [...otp];
      next[index] = "";
      return setOtp(next);
    }
    // A pasted code fills from here rather than dropping five of its six digits.
    const next = [...otp];
    digits.split("").forEach((d, i) => {
      if (index + i < OTP_LENGTH) next[index + i] = d;
    });
    setOtp(next);

    const landed = Math.min(index + digits.length, OTP_LENGTH - 1);
    otpRefs.current[landed]?.focus();
    // !busy: a keystroke landing while a verify is in flight must not start a second one -- two
    // concurrent verifies on the REGISTER_REQUIRED path meant two register calls and two logins.
    if (next.every(Boolean) && !busy) handleVerify(next.join(""));
  };

  const onOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) otpRefs.current[index - 1]?.focus();
    if (e.key === "ArrowLeft" && index > 0) otpRefs.current[index - 1]?.focus();
    if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
  };

  // ── The reveal takes the whole dialog. Nothing competes with it. ────────────────────────────────
  if (step === "scratch") {
    return (
      <div className="flex flex-col items-center gap-5 p-7 text-center md:p-9">
        <header className="flex flex-col gap-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-action-ink">Your account is ready</p>
          <h2 className="font-display text-2xl text-ink">
            {prize?.label ? `You won ${prize.label.replace(/\s*OFF$/i, "")} off!` : "Yours to keep"}
          </h2>
          <p className="text-sm text-subtle">Use the code below at checkout on your first order.</p>
        </header>

        <ScratchCard prize={prize} startRevealed className="max-w-[260px]" />

        {scratched && prize && (
          <button
            type="button"
            onClick={async () => {
              // Only claim "copied" when it actually was -- clipboard is unavailable in insecure
              // contexts and some webviews, and a false checkmark loses the customer their code.
              try {
                await navigator.clipboard.writeText(prize.code);
                setCopied(true);
              } catch {}
            }}
            className="num flex items-center gap-2 border border-dashed border-line-strong bg-paper px-3 py-2 text-sm text-ink"
          >
            {prize.code}
            {copied ? (
              <Check className="size-3.5 text-good" />
            ) : (
              <Copy className="size-3.5 text-subtle" />
            )}
          </button>
        )}

        <Button
          onClick={() => (accountReady ? goToLogin() : finishLogin(pendingSession, true))}
          disabled={accountReady ? false : !pendingSession || !scratched}
          className="w-full max-w-[280px]"
        >
          {accountReady ? "Log in to start shopping" : "Start shopping"}
        </Button>
      </div>
    );
  }

  // ── Step one of a signup: the card, before a single field. ─────────────────────────────────────
  if (step === "card") {
    return (
      <div className="grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <OfferPanel />
        <div className="flex flex-col items-center gap-5 px-5 pb-6 pt-7 text-center md:px-8 md:py-9">
          <header className="flex flex-col gap-1.5">
            <h2 className="font-display text-2xl leading-tight text-ink">
              {cardScratched ? "You've won!" : "Scratch your card"}
            </h2>
            <p className="text-sm leading-snug text-subtle">
              {cardScratched
                ? "Claim it in 30 seconds. We reveal the amount the moment your email is verified."
                : "Every card wins ₹250 to ₹750 off your first order."}
            </p>
          </header>

          <ScratchCard
            sealed
            onRevealed={() => setCardScratched(true)}
            onUnlock={() => setStep("details")}
            className="max-w-[260px]"
          />

          {cardScratched ? (
            <Button onClick={() => setStep("details")} className="h-12 w-full max-w-[300px] text-[15px] md:h-11">
              Claim my reward
              <ArrowRight className="size-4" />
            </Button>
          ) : (
            // Nobody is made to play. The same reward is waiting behind the form either way.
            <button
              type="button"
              onClick={() => {
                setCardScratched(true);
                setStep("details");
              }}
              className="text-sm text-subtle underline underline-offset-2 hover:text-ink"
            >
              Skip and sign up
            </button>
          )}

          <p className="w-full border-t border-line pt-4 text-sm text-subtle">
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setStep("email");
              }}
              className="font-medium text-action-ink underline underline-offset-2"
            >
              Log in
            </button>
          </p>
        </div>
      </div>
    );
  }

  const askDetails = signup || Boolean(otpProof);
  const mobileInvalid = Boolean(fieldErrors.mobile);

  return (
    // Two panels on desktop; on a phone the offer shrinks to a strip above the form. One column for
    // the compact asks (checkout, wishlist): nothing to sell to someone in the middle of something.
    <div className={compact ? "" : "grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]"}>
      {compact ? null : signup ? (
        <OfferPanel held />
      ) : (
        // LOGIN: a photograph, not the card. A returning customer has already been sold to, and
        // dangling a first-order discount at someone who cannot claim it is worse than showing
        // nothing. Hidden on a phone: a bottom sheet has no room above the keyboard for decoration.
        <aside className="relative hidden min-h-[400px] overflow-hidden border-r border-line md:block">
          {/* Square artwork in a tall panel: cover crops the sides, keeping the sheets centred. */}
          <Image src={LOGIN_IMAGE.src} alt={LOGIN_IMAGE.alt} fill sizes="420px" className="object-cover" />
          {/* Charcoal type on a paper fade: the photo's floor is pale, so dark text reads cleanly. */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-paper via-paper/85 to-transparent p-6 pt-16">
            <p className="font-display text-base leading-snug text-ink">
              Your orders, addresses and saved rooms — all in one place.
            </p>
          </div>
        </aside>
      )}

      <div className="flex flex-col justify-center px-5 pb-6 pt-5 md:px-8 md:py-8">
        {(step === "details" || step === "email") && (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) submitDetails();
            }}
            className="flex flex-col gap-4"
          >
            {checkout ? (
              // Two headers, because the checkout path has two asks. Before the OTP it is explaining
              // why an email stands between them and paying; after it, the email is verified and the
              // remaining fields are the invoice's and the delivery's, which is a different sentence.
              <FormHeader
                title={otpProof ? "Billing details" : "Verify your email"}
                icon={Lock}
                text={
                  otpProof
                    ? "For your invoice, and the number our delivery crew calls."
                    : "Required to place an order. We'll email you a one-time code."
                }
              />
            ) : signup ? (
              <FormHeader
                title="Claim your reward"
                icon={Mail}
                text="Verify your email to reveal it."
              />
            ) : wishlist ? (
              // CENTRED, with the mark above the words. The dialog opened by itself, so the first
              // thing it has to do is say what it is about -- a heart over one line does that before
              // the sentence is read. "Welcome back" is wrong here anyway: most people saving their
              // first tile have never had an account.
              <header className="flex flex-col items-center gap-3 text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-paper text-action-ink">
                  <Heart size={24} strokeWidth={1.6} className="fill-current" />
                </span>
                <div className="flex flex-col gap-1">
                  <h2 className="font-display text-xl leading-tight text-ink">Saved. Now keep it.</h2>
                  <p className="text-sm leading-snug text-subtle">
                    Add your email and your list follows you — phone, laptop, and back again.
                  </p>
                </div>
              </header>
            ) : otpProof ? (
              // A login that turned out to be a new email: verified, two things still missing.
              <FormHeader
                title="Almost there"
                icon={Check}
                text="Your email is verified. Add your name and number to finish."
              />
            ) : (
              <FormHeader
                title={accountReady ? "Your account is ready" : "Welcome back"}
                icon={accountReady ? Check : Mail}
                text={accountReady ? "Log in with a code we email you." : "We'll email you a code. No password."}
              />
            )}

            {/* Name and mobile only where they are needed: on a signup, or on a login that turned out
                to be an email we have never seen. A returning customer types one field.
                PLACEHOLDERS SAY WHAT GOES IN, never an example person (user, 2026-12-06): a sample
                name or "you@company.com" in the box reads as somebody else's details already filled
                in -- and "company" told a homeowner this form was for businesses. */}
            {askDetails && (
              <Field id="auth-name" label="Full name" error={fieldErrors.firstName}>
                <Input
                  id="auth-name"
                  autoComplete="name"
                  autoCapitalize="words"
                  enterKeyHint="next"
                  placeholder="First and last name"
                  aria-invalid={Boolean(fieldErrors.firstName)}
                  aria-describedby={fieldErrors.firstName ? "auth-name-error" : undefined}
                  className={INPUT}
                  value={form.firstName}
                  onChange={(e) => setField("firstName", e.target.value)}
                />
              </Field>
            )}

            {/* The login itself -- until it is verified. After that it is the proof's, not a field. */}
            {!otpProof && (
              <Field
                id="auth-email"
                label="Email"
                error={fieldErrors.email}
                hint={compact || signup ? null : "We'll send a 6-digit code here."}
              >
                <Input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint={signup ? "next" : "go"}
                  placeholder="Your email address"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
                  className={INPUT}
                  value={form.email}
                  onChange={(e) => setField("email", e.target.value)}
                />
                {emailSuggestion && (
                  <button
                    type="button"
                    onClick={() => setField("email", emailSuggestion)}
                    className="self-start text-left text-xs text-subtle"
                  >
                    Did you mean{" "}
                    <span className="font-medium text-action-ink underline underline-offset-2">
                      {emailSuggestion}
                    </span>
                    ?
                  </button>
                )}
              </Field>
            )}

            {askDetails && (
              <Field
                id="auth-mobile"
                label="Mobile number"
                error={fieldErrors.mobile}
              >
                {/* ONE box with the code inside it, so focus and error colour the whole thing --
                    the old two-piece field lit up only the half you were typing in. */}
                <div
                  className={`flex h-12 items-stretch overflow-hidden rounded-[var(--brand-radius)] border bg-surface transition-[border-color,box-shadow] focus-within:ring-2 md:h-11 ${
                    mobileInvalid
                      ? "border-bad focus-within:ring-bad/15"
                      : "border-line-strong hover:border-meta focus-within:border-ink focus-within:ring-action/25"
                  }`}
                >
                  <span className="num flex items-center border-r border-line bg-paper px-3.5 text-[15px] text-subtle">
                    +91
                  </span>
                  <input
                    id="auth-mobile"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    enterKeyHint="go"
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    aria-invalid={mobileInvalid}
                    aria-describedby={mobileInvalid ? "auth-mobile-error" : undefined}
                    className="num min-w-0 flex-1 bg-transparent px-3.5 text-base text-ink outline-none placeholder:text-meta md:text-[15px]"
                    value={form.mobile}
                    onChange={(e) => setField("mobile", e.target.value.replace(/\D/g, "").slice(-10))}
                  />
                </div>
              </Field>
            )}

            {/* Shown WHEREVER name and mobile are collected -- signup, and the login path that
                turned out to be a new email (otpProof). register sends this flag on all of those
                paths, and an opt-in the customer never saw is not a consent record. ONE checkbox for
                all three channels, worded to say so: WhatsApp Business requires an explicit opt-in.
                Pre-ticked, so the default is still subscribed. */}
            {askDetails && (
              <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-subtle">
                <Checkbox
                  checked={form.acceptsMarketing}
                  onCheckedChange={(v) => setForm({ ...form, acceptsMarketing: Boolean(v) })}
                  className="mt-px"
                />
                <span>
                  {checkout
                    ? "Send me order updates, offers and new arrivals by SMS, WhatsApp and email"
                    : "Send me offers and new arrivals by email, SMS and WhatsApp"}
                </span>
              </label>
            )}

            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-[var(--brand-radius)] bg-bad/5 px-3 py-2.5 text-sm text-bad">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
            )}

            <Button type="submit" disabled={busy} className="mt-1 h-12 w-full text-[15px] md:h-11">
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  {otpProof && !compact ? "Create account" : "Continue"}
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>

            {/* Consent sits with the action it covers: this button is where an email and number are
                handed over, so an implied-consent line is only honest if it is on screen at that click. */}
            <p className="text-center text-[11px] leading-relaxed text-meta">
              By continuing you agree to our{" "}
              <Link href="/pages/terms" className="text-subtle underline underline-offset-2 hover:text-ink">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/pages/privacy" className="text-subtle underline underline-offset-2 hover:text-ink">
                Privacy Policy
              </Link>
              .
            </p>

            {/* No "create an account instead" from checkout: an unknown email is asked for a name
                and mobile straight after the OTP anyway, so the switch only offers a longer road to
                the same place. */}
            {!otpProof && !compact && (
              <p className="border-t border-line pt-4 text-center text-sm text-subtle">
                {signup ? "Already have an account? " : "New to Texture House? "}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(signup ? "login" : "signup");
                    setStep(signup ? "email" : startStep("signup"));
                    setError(null);
                    setFieldErrors({});
                  }}
                  className="font-medium text-action-ink underline underline-offset-2"
                >
                  {signup ? "Log in" : "Create an account"}
                </button>
              </p>
            )}
          </form>
        )}

        {step === "otp" && (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && otpValue.length === OTP_LENGTH) handleVerify(otpValue);
            }}
            className="flex flex-col gap-5"
          >
            <header className="flex flex-col gap-1.5">
              <h2 className="font-display text-xl text-ink md:text-2xl">Check your email</h2>
              <p className="text-sm leading-relaxed text-subtle">
                We sent a {OTP_LENGTH}-digit code to{" "}
                <span className="break-all font-medium text-ink">{form.email.trim()}</span>.{" "}
                <button
                  type="button"
                  onClick={() => {
                    setStep(signup ? "details" : "email");
                    setOtp(Array(OTP_LENGTH).fill(""));
                    setError(null);
                  }}
                  className="text-action-ink underline underline-offset-2"
                >
                  Change
                </button>
              </p>
            </header>

            <div className="grid grid-cols-6 gap-2 md:gap-2.5">
              {otp.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => (otpRefs.current[i] = el)}
                  type="text"
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  maxLength={OTP_LENGTH}
                  value={digit}
                  disabled={busy}
                  onChange={(e) => setOtpAt(i, e.target.value)}
                  onKeyDown={(e) => onOtpKeyDown(i, e)}
                  onFocus={(e) => e.target.select()}
                  aria-label={`Digit ${i + 1}`}
                  className={`num h-14 w-full min-w-0 rounded-[var(--brand-radius)] border bg-surface text-center text-xl text-ink outline-none transition-[border-color,box-shadow] focus:border-ink focus:ring-2 focus:ring-action/25 disabled:opacity-60 ${
                    error ? "border-bad" : digit ? "border-ink/40" : "border-line-strong"
                  }`}
                />
              ))}
            </div>

            {error && (
              <p role="alert" className="flex items-start gap-2 text-sm text-bad">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
            )}

            <Button type="submit" disabled={busy || otpValue.length < OTP_LENGTH} className="h-12 w-full text-[15px] md:h-11">
              {/* Names what happens next, not the mechanism. "Verify" is a chore; the card is the
                  reason they typed six digits. */}
              {busy ? <Loader2 className="size-4 animate-spin" /> : signup || otpProof ? "Verify & reveal my reward" : "Verify & sign in"}
            </Button>

            <p className="text-center text-sm text-subtle">
              Didn&apos;t get it? Check spam, or{" "}
              <button
                type="button"
                onClick={sendOtp}
                disabled={cooldown > 0 || busy}
                className="font-medium text-action-ink underline underline-offset-2 disabled:text-meta disabled:no-underline"
              >
                {cooldown > 0 ? (
                  <>
                    resend in <span className="num">{cooldown}s</span>
                  </>
                ) : (
                  "resend the code"
                )}
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

// Inputs: white, a clear border, and placeholder text visibly lighter than anything typed -- so an
// empty field never reads as a filled one. 16px on a phone, because iOS zooms the page into any
// input set smaller than that.
const INPUT =
  "h-12 rounded-[var(--brand-radius)] border-line-strong bg-surface px-3.5 text-base text-ink shadow-none placeholder:text-meta hover:border-meta focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-action/25 aria-invalid:border-bad aria-invalid:ring-bad/15 md:h-11 md:text-[15px]";

function FormHeader({ title, text, icon: Icon }) {
  return (
    <header className="flex flex-col gap-1.5">
      <h2 className="font-display text-xl leading-tight text-ink md:text-2xl">{title}</h2>
      <p className="flex items-start gap-2 text-sm leading-snug text-subtle">
        <Icon className="mt-0.5 size-4 shrink-0 text-meta" />
        {text}
      </p>
    </header>
  );
}

// Label above, the control, then ONE line under it: the error when there is one, else the hint.
// The error replaces the hint rather than stacking under it, so the form does not jump by two lines.
function Field({ id, label, hint, error, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-xs text-bad">
          <AlertCircle className="size-3.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-meta">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const PERKS = [
  <>Every card wins — <span className="text-white">₹250 or more</span></>,
  "Track orders and delivery in one place",
  "Your saved list on every device",
];

/**
 * The signup's left half: the offer, set dark so it reads as a deliberate panel rather than a cream
 * gap beside the form (user, 2026-12-06). The laminate photograph sits under it, faint, so the panel
 * is a surface and not a flat block.
 *
 * `held` -- after the card is scratched: the sealed ticket they uncovered stays in view while they
 * type, so the form reads as claiming something already won rather than as a toll. On a PHONE that
 * becomes one line above the form (a full ticket pushed the fields below the keyboard), cream,
 * because the sheet's close button sits on it. Without `held` (the card step) the phone gets nothing:
 * the card itself is the whole screen there.
 */
function OfferPanel({ held = false }) {
  return (
    <>
      {held && (
        <div className="flex items-center gap-3 border-b border-line bg-paper py-3.5 pl-5 pr-14 md:hidden">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--brand-radius)] bg-action text-on-action">
            <Lock className="size-4" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <p className="font-display text-[15px] leading-tight text-ink">Your reward is held</p>
            <p className="text-xs leading-snug text-subtle">Verify to reveal ₹250–₹750 off your first order.</p>
          </div>
        </div>
      )}

      <aside className="relative hidden overflow-hidden bg-ink p-8 text-white md:flex md:flex-col md:justify-between md:gap-7">
        <Image src={LOGIN_IMAGE.src} alt="" fill sizes="320px" className="object-cover opacity-[0.16]" />
        <div className="relative">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-action">
            {held ? "Reward held for you" : "Welcome offer"}
          </p>
          <h2 className="mt-3 font-display text-[26px] leading-[1.12] tracking-[-0.02em] text-white">
            Win up to ₹750 off your first order
          </h2>
        </div>

        {held && <ScratchCard sealed startRevealed className="relative max-w-[220px]" />}

        {/* The objection to a scratch card is "I'll get the worst one", so the FLOOR leads. ₹250 is
            a fact about the prize table, not a claim. */}
        <ul className="relative flex flex-col gap-2.5 text-[13px] leading-snug text-white/75">
          {PERKS.map((item, i) => (
            <li key={i} className="flex gap-2.5">
              <Check className="mt-0.5 size-3.5 shrink-0 text-action" strokeWidth={2.5} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </aside>
    </>
  );
}
