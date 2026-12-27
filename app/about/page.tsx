import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import Story from "@/components/about/Story";
import Ending from "@/components/about/Ending";
import SideDots from "@/components/about/SideDots";
import { SITE_NAME } from "@/lib/site";

// /about: one story in three parts that hand over to each other (components/about/Story.tsx), then the questions and the
// one thing to do, with Discover's dots down both sides. Nothing here states a number about the site.

const DESCRIPTION =
  "write papers and ideas in LaTeX that typesets as you type, and publish them where people build on them.";

// The site's own picture (app/opengraph-image.tsx).
const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "locus: write, publish, and discover mathematical and academic work" };

export const metadata: Metadata = {
  title: "about",
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  // Next replaces these two objects rather than merging them with the layout's, so everything is repeated here.
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: "about locus", description: DESCRIPTION, url: "/about", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: "about locus", description: DESCRIPTION, images: [OG_IMAGE] },
};

export default function AboutPage() {
  return (
    <>
      <SiteHeader active="about" />
      <main className="relative -mt-[var(--bar-h)] flex-1 bg-ink text-paper">
        <Story />
        <div className="relative pt-[88px]">
          <SideDots />
          <div className="relative z-10">
            <Ending />
          </div>
        </div>
      </main>
    </>
  );
}
