"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BadgePercent, PackageCheck, Sparkles } from "lucide-react";

import { pushNewsletterSubscription } from "@/lib/gtm";

/**
 * Newsletter signup. Their JoinCommunity block, kept in shape and rebuilt in ours.
 *
 * What came across: a band with a headline, one field, one button and a line of fine print.
 *
 * What did not:
 *   - Its two side photographs. There is no newsletter imagery here, and the page already reuses
 *     the same three studio shots five times; a sixth pair would be the tiredest yet.
 *   - useMediaQuery rendering the image block TWICE, once per breakpoint. Two copies of a thing in
 *     one tree is two things to keep in step.
 *   - A hand-rolled email regex and react-toastify. `type="email" required` is the same check,
 *     enforced by the browser before a request is made, and the status line below the field says
 *     more than a toast that floats away.
 *
 * ponytail: one useState for status. No form library, no validation library, no toast library.
 */
export default function Newsletter() {
  const [status, setStatus] = useState("idle");

  async function handleSubmit(event) {
    event.preventDefault();
    // Captured BEFORE the await: React nulls event.currentTarget once dispatch ends, so touching
    // it after the fetch threw -- and the catch below then showed "error" on every SUCCESSFUL
    // subscribe.
    const form = event.currentTarget;
    const email = new FormData(form).get("email");
    setStatus("loading");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setStatus(res.ok ? "done" : "error");
      if (res.ok) {
        pushNewsletterSubscription(email);
        form.reset();
      }
    } catch {
      setStatus("error");
    }
  }

  return (
    // A contained card, like the trade desk above it, rather than a full-bleed band (user,
    // 2026-12-02: "better or cleaner"). Left: the question, one line of promise, and the three
    // triggers as tags -- scannable where the old sentence had to be read. Right: ONE joined
    // field-and-button, which reads as a single action instead of a form.
    <section aria-labelledby="newsletter" className="container-main">
      <div className="grid gap-6 rounded-sm border border-line bg-surface p-5 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16 lg:p-10">
        <div>
          <h2 id="newsletter" className="text-xl lg:text-3xl">
            Still deciding?
          </h2>
          {/* PROMISES NO CADENCE, on purpose: a list that goes quiet for months and then sends a
              blast gets marked as spam, and that lands on the domain order confirmations use.
              Everything named is a TRIGGER (arrival, restock, price change), not a schedule. */}
          <p className="mt-2 max-w-md text-sm leading-relaxed text-subtle">
            We’ll email you only when there’s a reason to.
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {TRIGGERS.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-1.5 rounded-sm border border-line bg-background px-2.5 py-1.5 text-xs text-ink"
              >
                <Icon aria-hidden size={14} strokeWidth={1.75} className="text-action-ink" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        <div>
          {status === "done" ? (
            // Replaces the form rather than sitting under it: an empty box invites a second go.
            <p role="status" className="rounded-sm border border-line bg-background px-4 py-3.5 text-sm text-ink">
              <span className="font-medium">You’re on the list.</span> We’ll only write when
              something turns up.
            </p>
          ) : (
            <form onSubmit={handleSubmit}>
              <label htmlFor="newsletter-email" className="mb-2 block text-xs font-medium text-ink">
                Your email
              </label>
              {/* One bordered unit: the focus ring is on the whole, so field and button read as
                  one control. */}
              <div className="flex rounded-sm border border-line-strong bg-background p-1 transition-colors focus-within:border-ink">
                <input
                  id="newsletter-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  disabled={status === "loading"}
                  className="min-w-0 flex-1 bg-transparent px-3 text-sm text-ink placeholder:text-meta focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-sm bg-action px-4 py-2.5 text-sm font-medium text-on-action transition-opacity hover:opacity-90 disabled:opacity-60 lg:px-5"
                >
                  {status === "loading" ? (
                    "Signing up…"
                  ) : (
                    <>
                      {/* "Keep me posted" answers the headline; "Sign up" answers nothing. */}
                      Keep me posted
                      <ArrowRight
                        aria-hidden
                        size={15}
                        strokeWidth={1.75}
                        className="transition-transform duration-300 ease-entrance group-hover:translate-x-0.5"
                      />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {status === "error" && (
            <p role="alert" className="mt-2 text-sm text-bad">
              That didn’t go through. Try again in a moment.
            </p>
          )}
          <p className="mt-2.5 text-xs text-subtle">
            No spam. Unsubscribe any time ·{" "}
            <Link
              href="/pages/privacy"
              prefetch={false}
              className="underline decoration-line-strong underline-offset-4 hover:decoration-current"
            >
              Privacy policy
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

const TRIGGERS = [
  { icon: Sparkles, label: "New designs" },
  { icon: PackageCheck, label: "Back in stock" },
  { icon: BadgePercent, label: "Price drops" },
];
