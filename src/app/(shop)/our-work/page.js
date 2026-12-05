import ProjectGallery from "@/components/work/ProjectGallery";
import { getProjects } from "@/lib/projects";

/**
 * /our-work -- every live project, filterable by room. Same data and the same lightbox as the
 * homepage strip (components/work/ProjectGallery), so the two cannot drift.
 */
export const revalidate = 3600;

export const metadata = {
  title: "Our work — laminate installs across Mumbai",
  description:
    "Kitchens, wardrobes, living rooms and offices across Mumbai, finished in Texture House laminates. See each project and the exact sheets used.",
  alternates: { canonical: "/our-work" },
  openGraph: {
    title: "Our work — Texture House",
    description: "Real spaces across Mumbai, finished in our laminates.",
    url: "/our-work",
  },
};

export default async function OurWorkPage() {
  const projects = await getProjects();

  return (
    <main className="container-main pb-14 pt-8 lg:pb-20 lg:pt-12">
      <header className="mb-8 max-w-2xl lg:mb-12">
        <p className="text-[11px] uppercase tracking-[0.16em] text-meta">Our work</p>
        <h1 className="mt-2 font-display text-3xl leading-tight tracking-[-0.02em] lg:text-5xl">Spaces we&rsquo;ve transformed</h1>
        <p className="mt-3 text-sm text-subtle lg:text-base">
          Homes, studios and offices across Mumbai, finished in Texture House laminates. Open a project to see every photo
          and the exact sheets that went into it.
        </p>
      </header>

      {projects.length ? (
        <ProjectGallery projects={projects} variant="page" />
      ) : (
        <p className="text-subtle">Projects are on their way. Check back soon.</p>
      )}
    </main>
  );
}
