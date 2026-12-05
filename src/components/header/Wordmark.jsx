import Link from "next/link";

/**
 * The Texture House logo: the compact lockup (TH house symbol + TEXTURE HOUSE), which the logo
 * guide names as the website header version. Files are the pack's 02-Transparent SVGs in
 * public/brand -- outlined lettering, so no font is needed and it stays sharp at any size.
 *
 * `tone`: "light" for pale grounds (header, checkout), "dark" for deep ones (footer).
 *
 * Height is set by the caller's className or the default below; width follows the artwork's
 * 267:104 ratio. A plain <img>: it is a 3 KB SVG, so next/image would add nothing but a wrapper.
 *
 * The link is OPT-IN via `href`. It used to always render its own <Link>, which produced an <a>
 * nested inside an <a> wherever a caller had already wrapped it -- invalid HTML that failed
 * hydration and silently reset component state on the whole header.
 */
const SRC = {
  light: "/brand/th-compact-on-light.svg",
  dark: "/brand/th-compact-on-dark.svg",
};

export default function Wordmark({ href, tone = "light", className = "", imgClassName = "h-9 lg:h-11" }) {
  const mark = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={SRC[tone] || SRC.light}
      alt="Texture House"
      width={267}
      height={104}
      className={`block w-auto max-w-none ${imgClassName}`}
    />
  );

  if (!href) return <span className={`inline-flex items-center ${className}`}>{mark}</span>;

  return (
    <Link href={href} aria-label="Texture House home" className={`inline-flex items-center ${className}`}>
      {mark}
    </Link>
  );
}
