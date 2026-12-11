import { FEATURES } from "@/lib/features";
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listPaperLinks } from "@/lib/publications/server";
import { SITE_URL } from "@/lib/site";
import { FIELDS, fieldSlug } from "@/lib/fields";

// Every paper and every author with one, for search engines (Google Scholar crawls it too).
// Built when it's asked for, from a list kept for an hour, so a new paper appears without a new deploy.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  let papers: Awaited<ReturnType<typeof listPaperLinks>> = [];
  try {
    papers = await listPaperLinks();
  } catch {
    // the database didn't answer: just the fixed pages this time
  }
  const authors = new Map<string, number>(); // author → their latest change
  for (const p of papers) authors.set(p.authorId, Math.max(authors.get(p.authorId) ?? 0, p.updatedAt));
  return [
    { url: `${SITE_URL}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/templates`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/locus`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/book`, changeFrequency: "daily", priority: 0.7 },
    ...(FEATURES.problems ? [{ url: `${SITE_URL}/problems`, changeFrequency: "daily" as const, priority: 0.7 }] : []),
    ...(FEATURES.journals ? [{ url: `${SITE_URL}/journals`, changeFrequency: "daily" as const, priority: 0.6 }] : []),
    ...(FEATURES.gazette ? [{ url: `${SITE_URL}/gazette`, changeFrequency: "weekly" as const, priority: 0.6 }] : []),
    { url: `${SITE_URL}/garden`, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/lists`, changeFrequency: "daily", priority: 0.5 },
    ...FIELDS.map((f) => ({ url: `${SITE_URL}/f/${fieldSlug(f)}`, changeFrequency: "daily" as const, priority: 0.6 })),
    ...papers.map((p) => ({ url: `${SITE_URL}/p/${p.slug}`, lastModified: new Date(p.updatedAt), changeFrequency: "monthly" as const, priority: 0.8 })),
    ...[...authors].map(([id, at]) => ({ url: `${SITE_URL}/u/${id}`, lastModified: new Date(at), changeFrequency: "weekly" as const, priority: 0.5 })),
  ];
}
