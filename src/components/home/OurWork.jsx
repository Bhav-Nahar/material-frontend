import Link from "next/link";

import ProjectGallery from "@/components/work/ProjectGallery";
import { getProjects } from "@/lib/projects";

/**
 * "Our work" on the homepage: real installs, the strongest proof a laminate buyer gets before
 * reading a guide -- so it sits above Guides. Projects are added in material-admin (Website → Our
 * work) and only those ticked "Show on homepage" appear here, at most six.
 *
 * Also on the product page, between the related products and the shopper's own trail (user,
 * 2026-12-29). `className` carries that page's top margin: on the section itself, so that no
 * projects means no gap either.
 *
 * Renders NOTHING until a project is published, like every other Shopify-fed block on this page.
 */
export default async function OurWork({ className = "" }) {
  const projects = await getProjects({ featured: true });
  if (projects.length === 0) return null;

  return (
    <section aria-labelledby="home-our-work" className={`container-main ${className}`}>
      <div className="mb-6 flex items-end justify-between gap-6 lg:mb-8">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-meta">Our work</p>
          <h2 id="home-our-work" className="mt-1.5 font-display text-2xl leading-tight tracking-[-0.02em] lg:text-4xl">
            Spaces we&rsquo;ve transformed
          </h2>
          <p className="mt-2 max-w-xl text-sm text-subtle lg:text-base">
            Real homes and studios across Mumbai, finished in our laminates. Tap a project to see the sheets used.
          </p>
        </div>
        <Link
          href="/our-work"
          prefetch={false}
          className="shrink-0 text-sm text-meta underline-offset-4 hover:text-ink hover:underline"
        >
          See all projects
        </Link>
      </div>

      <ProjectGallery projects={projects} variant="home" />
    </section>
  );
}
