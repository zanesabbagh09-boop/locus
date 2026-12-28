import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Search engines may read everything public; drafts, settings and sign-in aren't for them.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/documents/", "/library", "/later", "/settings", "/sign-in", "/auth/", "/publish", "/create", "/notifications", "/pdf/", "/file/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
