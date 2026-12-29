import { fieldsOf } from "@/lib/fields";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import ReadingPage from "./ReadingPage";
import { getPaper, getPaperGlyph } from "@/lib/publications/server";
import { plainSummary, texToPlain } from "@/lib/tex/plain";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import type { PaperPage } from "@/lib/publications";

// A paper's page, read on the server (cached for a few minutes): it arrives with the paper already in it,
// a real title in the tab, a link preview (opengraph-image.tsx), and the tags Google Scholar and Zotero read.
// What moves (votes, the pdf, the discussion) wakes up in the browser: ReadingPage.

// "2026/11/28": the date format Google Scholar asks for.
const scholarDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`;
};

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  let p: PaperPage | null;
  try {
    p = await getPaper(slug);
  } catch {
    return {}; // the database didn't answer: the site's own title and description
  }
  if (!p) notFound(); // a real 404 (not a page that says "no paper here"), so it drops out of search

  const title = texToPlain(p.title) || "Untitled";
  const description = p.hook || plainSummary(p.abstract || p.excerpt || `A ${p.field.toLowerCase()} paper by ${p.authorName}.`, 200);
  const path = `/p/${p.slug}`;
  return {
    title,
    description,
    authors: [{ name: p.authorName, url: `${SITE_URL}/u/${p.authorId}` }],
    alternates: { canonical: path, types: { "application/pdf": `${path}.pdf` } },
    openGraph: {
      type: "article",
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      publishedTime: new Date(p.publishedAt).toISOString(),
      modifiedTime: new Date(p.updatedAt).toISOString(),
      authors: [p.authorName],
      section: p.field,
    },
    twitter: { card: "summary_large_image", title, description },
    // Highwire Press tags: what Google Scholar indexes and what Zotero's "save" button reads.
    other: {
      citation_title: title,
      citation_author: p.authorName,
      citation_publication_date: scholarDate(p.publishedAt),
      citation_online_date: scholarDate(p.publishedAt),
      citation_abstract_html_url: `${SITE_URL}${path}`,
      citation_pdf_url: `${SITE_URL}${path}.pdf`, // next to the page, as Scholar asks
      citation_language: "en",
      citation_keywords: fieldsOf(p).join(", "),
    },
  };
}

// The paper for search engines, in schema.org's words. "<" escaped so nothing in a title can close the script tag.
function structuredData(p: PaperPage) {
  const url = `${SITE_URL}/p/${p.slug}`;
  const name = texToPlain(p.title);
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    headline: name.slice(0, 110),
    name,
    ...(p.abstract ? { abstract: texToPlain(p.abstract) } : {}),
    author: [{ "@type": "Person", name: p.authorName, url: `${SITE_URL}/u/${p.authorId}` }],
    datePublished: new Date(p.publishedAt).toISOString(),
    dateModified: new Date(p.updatedAt).toISOString(),
    url,
    mainEntityOfPage: url,
    inLanguage: "en",
    isAccessibleForFree: true,
    genre: p.field,
    keywords: fieldsOf(p).join(", "),
    image: `${url}/opengraph-image`,
    encoding: { "@type": "MediaObject", contentUrl: `${url}.pdf`, encodingFormat: "application/pdf" },
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  }).replace(/</g, "\\u003c");
}

// The slug is only known when someone visits: the page waits for it inside Suspense (required with cacheComponents),
// so the site's frame can be sent at once.
export default function Page({ params }: PageProps<"/p/[slug]">) {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader active="paper" />
          <main className="locus-read min-h-dvh flex-1 bg-ink text-paper" />
        </>
      }
    >
      <Reading params={params} />
    </Suspense>
  );
}

async function Reading({ params }: Pick<PageProps<"/p/[slug]">, "params">) {
  const { slug } = await params;
  // undefined: the server couldn't ask; the browser will try. (The glyph comes with it, so the map doesn't grow later.)
  const [p, read] = await Promise.all([getPaper(slug).catch(() => undefined), getPaperGlyph(slug).catch(() => null)]);
  if (p === null) notFound();
  return (
    <>
      {p && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(p) }} />}
      <ReadingPage slug={slug} initial={p} glyph={read?.glyph} words={read?.words} />
    </>
  );
}
