import { Mail } from "lucide-react";

import WhatsappIcon from "@/components/common/WhatsappIcon";
import { CAREERS_INTRO, OPEN_ROLES, WHAT_WE_VALUE } from "@/data/careers";
import { FOOTER_CONTACT, WHATSAPP_NUMBER } from "@/data/footer";
import { buildWhatsappLink } from "@/lib/whatsapp";

/**
 * Careers -- a plain page in the same frame as the policy pages (/pages/[handle]): one 68ch column,
 * the display-face title over a hairline, quiet body type. "Normal" was the brief (user,
 * 2026-12-06), so none of the About page's dark-room motion here.
 *
 * A static segment, so it beats /pages/[handle] for this URL, as /pages/about and /pages/faqs do.
 * Content lives in src/data/careers.js; with no open roles the page says so rather than inventing
 * any, and still asks people to write in.
 */
export const metadata = {
  title: "Careers | Texture House",
  description: "Work with Texture House: laminates for every home, from Malad West, Mumbai.",
  alternates: { canonical: "/pages/careers" },
};

const SUBJECT = "Careers at Texture House";

export default function CareersPage() {
  const email = FOOTER_CONTACT.email;
  const mailto = (role) =>
    `mailto:${email}?subject=${encodeURIComponent(role ? `${SUBJECT}: ${role}` : SUBJECT)}`;
  const whatsapp = WHATSAPP_NUMBER
    ? buildWhatsappLink(WHATSAPP_NUMBER, ["Hi Texture House, I'd like to know about working with you."])
    : null;

  return (
    <main className="container-main mt-6 pb-20 lg:mt-10 lg:pb-28">
      <article className="mx-auto max-w-[68ch]">
        <header className="border-b border-line pb-5">
          <h1 className="font-display text-2xl tracking-[-0.02em] text-ink lg:text-3xl">Careers</h1>
          <p className="mt-3 text-sm leading-relaxed text-subtle lg:text-base">{CAREERS_INTRO}</p>
        </header>

        <section aria-labelledby="roles" className="mt-9">
          <h2 id="roles" className="text-base font-medium text-ink lg:text-lg">
            Open roles
          </h2>
          {OPEN_ROLES.length ? (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {OPEN_ROLES.map((role) => (
                <li key={role.title} className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                  <div>
                    <h3 className="text-sm font-medium text-ink lg:text-base">{role.title}</h3>
                    {(role.type || role.location) && (
                      <p className="mt-1 text-xs text-meta">
                        {[role.type, role.location].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {role.summary && <p className="mt-2 text-sm leading-relaxed text-subtle">{role.summary}</p>}
                  </div>
                  {email && (
                    <a
                      href={mailto(role.title)}
                      className="shrink-0 text-sm text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                    >
                      Apply
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-subtle lg:text-base">
              There are no open roles right now. We&apos;re still glad to hear from people who share what we
              care about, so if that&apos;s you, write in and we&apos;ll keep you in mind.
            </p>
          )}
        </section>

        <section aria-labelledby="values" className="mt-10">
          <h2 id="values" className="text-base font-medium text-ink lg:text-lg">
            What we look for
          </h2>
          <ul className="mt-4 space-y-5">
            {WHAT_WE_VALUE.map((v) => (
              <li key={v.title}>
                <h3 className="text-sm font-medium text-ink lg:text-base">{v.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-subtle lg:text-base">{v.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="apply" className="mt-10 border-t border-line pt-8">
          <h2 id="apply" className="text-base font-medium text-ink lg:text-lg">
            How to get in touch
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-subtle lg:text-base">
            Send a few lines about yourself and what you&apos;d like to do, with your CV or portfolio
            attached. We read every message.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            {email && (
              <a
                href={mailto()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-[var(--brand-radius)] bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-ink/90"
              >
                <Mail size={16} strokeWidth={1.75} />
                Email {email}
              </a>
            )}
            {whatsapp && (
              <a
                data-promo="careersWhatsapp"
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-[var(--brand-radius)] border border-line-strong px-5 text-sm font-medium text-ink transition-colors hover:border-ink"
              >
                <WhatsappIcon className="size-4" />
                WhatsApp us
              </a>
            )}
          </div>
          {FOOTER_CONTACT.address && (
            <p className="mt-6 text-xs text-meta">Texture House · {FOOTER_CONTACT.address}</p>
          )}
        </section>
      </article>
    </main>
  );
}
