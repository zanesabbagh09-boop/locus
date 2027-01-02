import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import Discover from "./Discover";

const DESCRIPTION = "new papers and ideas, open to anyone. read one, or build on it.";
const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "locus: write, publish, and discover mathematical and academic work" };

export const metadata: Metadata = {
  title: "discover",
  description: DESCRIPTION,
  alternates: { canonical: "/discover", types: { "application/atom+xml": [{ url: "/feed.xml", title: "locus: new papers" }] } },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: "discover, on locus", description: DESCRIPTION, url: "/discover", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: "discover, on locus", description: DESCRIPTION, images: [OG_IMAGE] },
};

export default function DiscoverPage() {
  return <Discover />;
}
