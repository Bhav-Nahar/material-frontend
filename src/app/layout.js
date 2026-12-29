import localFont from 'next/font/local';

import ReduxProvider from '@/redux/provider';
import GlobalAuthModal from '@/components/auth/GlobalAuthModal';
import { Toaster } from 'sonner';
import CaptureAttribution from '@/components/common/CaptureAttribution';
import ScrollToTop from '@/components/ScrollToTop';
import ContactClicks from '@/components/common/ContactClicks';
// The container id. Defaults to the Texture House container; NEXT_PUBLIC_GTM_ID overrides it, and
// is read at BUILD time -- set it as a Cloudflare build variable, not a runtime secret.
import { GTM_ID } from '@/lib/gtm';

import './globals.css';

/**
 * §05 ships five faces and forbids a font CDN, so these are self-hosted (87KB total, latin
 * subset). `npm run fonts` refetches them.
 */
const display = localFont({
  src: [
    { path: '../../public/fonts/bai-jamjuree-600.woff2', weight: '600' },
    { path: '../../public/fonts/bai-jamjuree-700.woff2', weight: '700' },
  ],
  variable: '--font-display-face',
  display: 'swap',
});

const body = localFont({
  src: [
    { path: '../../public/fonts/ibm-plex-sans-400.woff2', weight: '400' },
    { path: '../../public/fonts/ibm-plex-sans-500.woff2', weight: '500' },
    { path: '../../public/fonts/ibm-plex-sans-600.woff2', weight: '600' },
  ],
  variable: '--font-body-face',
  display: 'swap',
});

const mono = localFont({
  src: [{ path: '../../public/fonts/ibm-plex-mono-400.woff2', weight: '400' }],
  variable: '--font-mono-face',
  display: 'swap',
});

export const metadata = {
  /* The PDP and PLP already emit `alternates: { canonical: "/products/x" }`. A relative canonical
     is resolved against THIS, and without it Next falls back to localhost:3000 -- so every page in
     production was declaring its canonical URL to be a machine nobody can reach. */
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: 'Texture House — laminates in Mumbai',
  description:
    'Curated laminates we hold in stock, delivered across Mumbai. ' +
    'Priced per square foot, sold by the sheet.',
  // The link-preview image comes from app/opengraph-image.png and app/twitter-image.png, the
  // icons from app/favicon.ico, icon.svg and apple-icon.png (logo pack 04-Social, 05-Web-Icons).
  applicationName: 'Texture House',
  openGraph: { siteName: 'Texture House', type: 'website', locale: 'en_IN' },
  twitter: { card: 'summary_large_image' },
  // Google Merchant Center's site verification (the HTML-tag method). Its GTM method cannot pass on
  // this stack: Next always puts its own tags first in <head> and a hidden <div> first in <body>,
  // and that check wants the GTM snippet at the top of one and its <noscript> at the top of the
  // other. Not a secret -- Google reads it off the public page. Remove it and the shop unverifies.
  verification: { google: 'gBs1is9hpcR1tcbfXP4JSpbt5NMpZy-PRRc-Z_pVfc4' },
};

/* Who the site belongs to, with its logo -- what Google reads for the logo beside search results. */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const organizationLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Texture House',
  url: SITE_URL,
  logo: `${SITE_URL}/brand/th-logo-1080.png`,
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  // §10 — usable at 200%, so zoom is never capped.
  maximumScale: 5,
};

/**
 * The document, and nothing that can be navigated away with.
 *
 * Header, Footer and AutoAuthPopup used to render here, which put the full site nav and a timed
 * signup dialog on top of /checkout/cart. They now live in app/(shop)/layout.js, and the checkout
 * routes -- which are NOT in that group -- get their own stripped header instead. See the note
 * there for the split.
 *
 * GlobalAuthModal stays: checkout can still need a login, and it renders nothing until something
 * calls openLogin(). ReduxProvider stays for the obvious reason -- the cart is Redux state.
 */

export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: browser extensions (Scribe, Grammarly, password managers) stamp
    // attributes on <html> before React hydrates. It silences attribute diffs on THIS element only.
    <html
      lang="en-IN"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      {/* GOOGLE'S OWN PLACEMENT, verbatim: the snippet in <head>, the <noscript> first in <body>.
          Google Merchant Center (and Search Console) verify the site by reading the delivered HTML
          for exactly this -- a next/script "afterInteractive" tag is injected after hydration, so
          the verifier never saw it. The snippet only queues an async load of gtm.js, so <head> costs
          nothing measurable. Every event in lib/gtm.js pushes into window.dataLayer; this is what
          reads it. */}
      {/* GOOGLE'S OWN PLACEMENT, verbatim: the snippet in <head>, the <noscript> first in <body>.
          Google Merchant Center (and Search Console) verify the site by reading the delivered HTML
          for exactly this. Neither next/script strategy delivers it: "afterInteractive" injects it
          after hydration, and "beforeInteractive" ships a loader in <body>, not this snippet in
          <head> (both checked, 2026-12-09). The snippet only queues an async load of gtm.js, so it
          costs nothing measurable. Every event in lib/gtm.js pushes into window.dataLayer; this is
          what reads it.
          React's dev build logs "Encountered a script tag while rendering": expected -- the
          browser runs this from the server HTML, and React rightly never runs it a second time. */}
      {GTM_ID && (
        <head>
          {/* eslint-disable-next-line @next/next/next-script-for-ga -- @next/third-parties'
              GoogleTagManager injects after hydration too: invisible to the verifier, see above. */}
          <script
            id="gtm"
            dangerouslySetInnerHTML={{
              __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`,
            }}
          />
        </head>
      )}
      <body>
        {GTM_ID && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
              title="gtm"
            />
          </noscript>
        )}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd) }}
        />
        <ReduxProvider>
          {/* In the ROOT layout, not the shop one: a campaign can land on a checkout URL too, and a
              UTM that is not read on the page it arrives on is gone. */}
          <CaptureAttribution />
          {/* Root, not shop: the checkout steps are navigations too, and step two should not open
              halfway down the page because step one was scrolled. */}
          <ScrollToTop />
          {/* Every WhatsApp and phone link on the site, checkout included, reported as a promoClick. */}
          <ContactClicks />
          {children}
          {/* Both headers call openLogin() from useAuth; this is what it opens. */}
          <GlobalAuthModal />

          {/* Cart and wishlist confirmations, fired from redux/toastListener.js rather than from
              any button; that file says why, and why each one is a single line of text.

              CARATLANE'S BAND (user, 2026-08-22). A pale green fill with the green tick, small caps,
              square corners -- read in the half-second before the eye goes back to the grid, which
              is all a confirmation gets. What this replaced had a product thumbnail, a status badge
              and an Undo button, and every one of those was something to look past.

              BOTTOM-CENTRE at every width. Top right is where the wishlist count lives, so it looked
              like the right place -- but it lands on the announcement bar and the search field.
              Bottom centre collides with nothing: FloatingContact's FAB is bottom-RIGHT, and on a
              phone it is where the thumb already is.

              The bangs are not optional: sonner sets background, border and radius through CSS
              variables on the toast element, so an unprefixed class loses. `richColors` would do the
              colour for us and does it in ITS palette -- a saturated emerald that appears nowhere
              else here. `description`/`closeButton` are unused: one line needs neither. */}
          <Toaster
            position="bottom-center"
            offset={16}
            duration={2600}
            gap={8}
            visibleToasts={2}
            toastOptions={{
              className:
                '!rounded-none !border !text-[13px] !font-medium !tracking-wide !uppercase !shadow-none',
              // THREE TONES, one per kind of event (user, 2026-08-22 -- one green for everything
              // made "added to cart" and "added to wishlist" indistinguishable at a glance, which
              // is the only glance a 2.6s toast gets):
              //
              //   info     ORANGE, the cart. The cart is the site's primary action and the site's
              //            primary action is orange in every other place it appears.
              //   success  GREEN, the wishlist. Saved, not bought -- a different kind of good.
              //   default  GREY, both removals. Nothing went wrong, something is simply gone. Not
              //            red: red is for "we could not do that", and spending it on a deliberate
              //            removal leaves nothing louder for an actual failure.
              //
              // The `-wash` fills are opaque tints of the same two accents (globals.css). They have
              // to be opaque: at `/10` the band let the product photograph through and the colour
              // went muddy over anything dark.
              classNames: {
                info: '!border-action/20 !bg-action-wash !text-action-ink',
                success: '!border-good/20 !bg-good-wash !text-good',
                default: '!border-line !bg-paper !text-subtle',
                // RED, and the only red on the site: a save that did not reach the account is the
                // one message here the customer has to act on. Held longer than the others by
                // sonner's own default for errors.
                error: '!border-bad/25 !bg-bad/8 !text-bad',
              },
            }}
          />
        </ReduxProvider>
      </body>
    </html>
  );
}
