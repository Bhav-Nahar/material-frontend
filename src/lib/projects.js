import { storefront } from "./products";

/**
 * "Our work" -- finished installs, kept in Shopify as metaobjects of type `project` and edited from
 * material-admin (Website → Our work). Photos live in Shopify Files.
 *
 * The Storefront API returns only ACTIVE projects, so a draft saved in the admin never appears here.
 *
 * An hour, like the sitemap: a project added in the morning is on the homepage before lunch, and the
 * homepage's own day-long window is not dragged down further than that (Next takes the SHORTEST fetch
 * lifetime on a page -- see the note on getArticles in lib/blog.js).
 */
const REVALIDATE = 3600;

/** material-admin calls /api/revalidate with this tag after a save, so edits show at once. */
export const PROJECTS_TAG = "projects";

const PROJECTS_QUERY = `
  query Projects {
    metaobjects(type: "project", first: 100) {
      nodes {
        handle
        updatedAt
        fields {
          key
          value
          references(first: 30) {
            nodes {
              ... on MediaImage { image { url altText width height } }
              ... on Product {
                handle
                title
                featuredImage { url }
              }
            }
          }
        }
      }
    }
  }
`;

function toProject(node) {
  const f = Object.fromEntries(node.fields.map((x) => [x.key, x]));
  const refs = (key) => f[key]?.references?.nodes ?? [];
  const title = f.title?.value ?? "";
  const location = f.location?.value ?? "";
  const room = f.room?.value ?? "";

  const photos = refs("photos")
    .map((m) => m.image)
    .filter((img) => img?.url)
    .map((img) => ({
      url: img.url,
      width: img.width ?? 1600,
      height: img.height ?? 1200,
      alt: img.altText || [room, title, location].filter(Boolean).join(", "),
    }));

  return {
    handle: node.handle,
    title,
    location,
    room,
    note: f.note?.value ?? "",
    featured: f.featured?.value === "true",
    position: f.position?.value ? Number(f.position.value) : null,
    updatedAt: node.updatedAt,
    photos,
    laminates: refs("laminates")
      .filter((p) => p?.handle)
      .map((p) => ({ handle: p.handle, title: p.title, image: p.featuredImage?.url ?? null })),
  };
}

/** Lower `position` first, then the most recently edited. */
const byPosition = (a, b) =>
  (a.position ?? 9999) - (b.position ?? 9999) || String(b.updatedAt).localeCompare(String(a.updatedAt));

/**
 * Every live project with at least one photo, in display order. [] when none exist or Shopify is
 * unreachable -- callers render nothing rather than an empty section.
 */
export async function getProjects({ featured = false } = {}) {
  const data = await storefront("projects", PROJECTS_QUERY, {}, REVALIDATE, { tags: [PROJECTS_TAG] });
  const all = (data?.metaobjects?.nodes ?? [])
    .map(toProject)
    .filter((p) => p.title && p.photos.length)
    .sort(byPosition);
  return featured ? all.filter((p) => p.featured) : all;
}
