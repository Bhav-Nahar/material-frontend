import RouteSkeleton from "@/components/common/RouteSkeleton";

/**
 * The fallback skeleton for the (shop) routes.
 *
 * Inside (shop), NOT at the root, and that placement is the whole point: this is the Suspense
 * fallback for the children of app/(shop)/layout.js, so the header and footer stay on screen while
 * the next page's Shopify fetch resolves. A root loading.js would blank the chrome on every single
 * navigation, which reads as the site reloading rather than moving.
 *
 * It is also what a FULL page load shows (a shared link, a new tab, a reload): there, Next streams
 * this boundary's fallback rather than the route's own loading.js. So it does not draw a generic
 * page any more -- RouteSkeleton picks the skeleton of the page the URL is for (product, collection,
 * blog, ...) and keeps it at least a screen tall, so the footer cannot show under a short
 * placeholder. Routes keep their own loading.js for in-app navigations.
 *
 * NOT A SPINNER. A spinner says "wait"; a skeleton says "here is what is arriving", and on a slow
 * connection that is the difference between a page loading and a page broken.
 *
 * Checkout deliberately has none. Its steps are client components with state already in Redux --
 * there is nothing to wait for, and a skeleton between "shipping" and "payment" would be inventing
 * a delay.
 */
export default function Loading() {
  return <RouteSkeleton />;
}
