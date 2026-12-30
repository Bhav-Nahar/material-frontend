import CategoryProducts from "@/components/home/CategoryProducts";
import CategoryRail from "@/components/home/CategoryRail";
import Guides from "@/components/home/Guides";
import HelpMeChoose from "@/components/home/HelpMeChoose";
import HomeReviews from "@/components/home/HomeReviews";
import HeroBanner from "@/components/home/HeroBanner";
import HomeFaqs from "@/components/home/HomeFaqs";
import Newsletter from "@/components/home/Newsletter";
import OurWork from "@/components/home/OurWork";
import ShopByType from "@/components/home/ShopByType";
import TradeDesk from "@/components/home/TradeDesk";
import ShopByRoom from "@/components/home/ShopByRoom";
import TrendingCollections from "@/components/home/TrendingCollections";
import WhyMaterial from "@/components/home/WhyMaterial";
import RecentlyViewed from "@/components/product/RecentlyViewed";
import { BANNER_SLIDES } from "@/data/banners";

export const revalidate = 86400;

/** The homepage's own. Pages that set no title of their own keep the site-wide one in app/layout.js. */
export const metadata = {
  title: "Buy Decorative Laminate Sheets Online | Texture House",
  description:
    "Shop decorative laminate sheets, including acrylic, ASA, solid colour and polymer designs. " +
    "Explore finishes, compare prices and check delivery options.",
};

export default function Home() {
  return (
    // ONE vertical rhythm for the whole page: the gap between every pair of sections is the main's
    // flex gap -- 24px on a phone, 40px from lg -- and no section carries outer padding of its own.
    // Before this, each section padded itself (pt-6 pb-6, pb-6, pt-10 pb-12, pb-4...), so a gap
    // depended on which two sections happened to meet: measured 0px to 64px on one page, with the
    // Guides heading flush against the dark Help-me-choose band. A section that renders nothing
    // (no data, a first visit's empty trail) leaves no gap behind, because null is not a flex item.
    // The sr-only h1 is absolutely positioned, so it is not a flex item either.
    <main className="flex flex-col gap-6 pb-10 lg:gap-10 lg:pb-14">
      {/* The page's one h1, for the heading tree and the index — every section below starts at h2,
          and the hero is a photograph. sr-only: the banner IS the visual headline. */}
      <h1 className="sr-only">Texture House — laminates in Mumbai</h1>
      {/* The top of the page is one unit: the phone's category rail, the banner and the promise
          strip sit flush against each other, so they share one flex item. */}
      <div>
        <CategoryRail />
        <HeroBanner slides={BANNER_SLIDES} />
        <WhyMaterial />
      </div>
      {/* A returning visitor's own trail, near the top -- they came back for something they were
          weighing up. Renders nothing for a first visit (no trail) and nothing on the server, so
          it costs a new visitor no space and no layout shift above the fold. */}
      <RecentlyViewed title="Pick up where you left off" className="" />
      {/* Laminates only at launch (2026-12-01); tiles and wallpaper are one more line each once
          they are stocked. */}
      <CategoryProducts handle="laminates" />
      {/* Between the shelf and the type grid (user, 2026-12-02): someone who scrolled past the
          best sellers without picking one gets the offer of help before being asked to choose a
          type. It also breaks up two image-heavy blocks that would otherwise run together. */}
      <HelpMeChoose />
      <ShopByType />
      {/* Trade, after the range: a designer has just seen what we carry, and this is how they
          bring a whole spec rather than buying sheet by sheet. */}
      <TradeDesk />
      <ShopByRoom />
      {/* Proof after the browsing, before the reading: real Judge.me reviews. Renders nothing until
          there are at least three real ones -- see HomeReviews. */}
      <HomeReviews />
      {/* "New arrivals" is gone until a real new-arrivals collection exists: it rendered the SAME
          24 tiles as the shelf above under a contradictory heading, which teaches shoppers the
          labels lie. One line to bring back: <CategoryProducts handle="new-arrivals" title="New arrivals" /> */}
      {/* Last, and the only centred section: the page alternates product shelf / browse block, and
          this is the browse block that ends it. */}
      <TrendingCollections />
      {/* Reading, not shopping -- so it sits after the last shelf and before the FAQs, which are
          the other block here that answers a question instead of selling. Absent until the first
          guide is published in Shopify. */}
      {/* Real installs, before the reading: proof of how the sheets look in a room, each linked to the
          product. Absent until a project is published from material-admin (Website → Our work). */}
      <OurWork />
      <Guides />
      <HomeFaqs />
      {/* Last thing before the footer: the page has run out of shelves, and this is the one ask
          left for someone who is not buying today. */}
      <Newsletter />
    </main>
  );
}
