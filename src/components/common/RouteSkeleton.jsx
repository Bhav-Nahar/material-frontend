"use client";

import { usePathname } from "next/navigation";

import { Skeleton, TextSkeleton } from "@/components/ui/skeleton";
import HomeLoading from "@/app/(shop)/(home)/loading";
import ProductLoading from "@/app/(shop)/products/[handle]/loading";
import CollectionLoading from "@/app/(shop)/collections/[handle]/loading";
import BlogLoading from "@/app/(shop)/blog/loading";
import ArticleLoading from "@/app/(shop)/blog/[handle]/loading";
import ContentPageLoading from "@/app/(shop)/pages/[handle]/loading";

/**
 * The (shop) loading fallback, matched to the URL.
 *
 * WHY THIS EXISTS (user, 2026-12-22: "on mobile it shows the footer until the page loads"). On a
 * FULL page load -- a shared link, a new tab, a reload -- Next streams the (shop)-level boundary's
 * fallback, not the route's own loading.js. That fallback was a generic heading-and-text block
 * ~400px tall, so on a phone the footer sat right under it, on screen, until the product arrived.
 * In-app navigations were fine: they show the route's own skeleton, which is why it only appeared
 * sometimes. So the generic fallback now draws the skeleton of the page that is actually coming.
 *
 * And it is never shorter than the screen (min-h-svh): whatever is loading, the footer stays below
 * the fold until there is a page above it.
 */
function skeletonFor(pathname) {
  const [, first, second] = (pathname || "/").split("/");
  if (!first) return <HomeLoading />;
  if (first === "products" && second) return <ProductLoading />;
  if ((first === "collections" && second) || first === "search") return <CollectionLoading />;
  if (first === "blog") return second ? <ArticleLoading /> : <BlogLoading />;
  if (first === "pages" && second) return <ContentPageLoading />;
  return <GenericLoading />;
}

/** A heading and some body, for routes with no shape of their own (account, login, ...). */
function GenericLoading() {
  return (
    <div className="container-main mt-8 animate-pulse pb-16">
      <Skeleton className="h-8 w-2/3 max-w-md" />
      <TextSkeleton lines={4} className="mt-8" />
      <TextSkeleton lines={3} className="mt-8" />
    </div>
  );
}

export default function RouteSkeleton() {
  return <div className="min-h-svh">{skeletonFor(usePathname())}</div>;
}
