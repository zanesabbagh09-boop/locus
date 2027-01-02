// Atom feeds: the latest papers, for feed readers. /feed.xml is everything; /feed/<field> is one field
// (/feed/mathematics); /feed/<user id> is one author.
import { listRecentPapers, type FeedPaper } from "@/lib/publications/server";
import { plainSummary, texToPlain } from "@/lib/tex/plain";
import { SITE_URL } from "@/lib/site";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

export function atom(papers: FeedPaper[], title: string, path: string): Response {
  const updated = new Date(Math.max(0, ...papers.map((p) => p.updatedAt))).toISOString();
  const entries = papers.map(
    (p) => `  <entry>
    <id>${SITE_URL}/p/${esc(p.slug)}</id>
    <title>${esc(texToPlain(p.title) || "Untitled")}</title>
    <link href="${SITE_URL}/p/${esc(p.slug)}"/>
    <link rel="related" type="application/pdf" href="${SITE_URL}/p/${esc(p.slug)}.pdf"/>
    <published>${new Date(p.publishedAt).toISOString()}</published>
    <updated>${new Date(p.updatedAt).toISOString()}</updated>
    <author><name>${esc(p.authorName || "Anonymous")}</name><uri>${SITE_URL}/u/${p.authorId}</uri></author>
    <category term="${esc(p.field)}"/>
    <summary>${esc(plainSummary(p.summary || `A ${p.field.toLowerCase()} paper by ${p.authorName}.`, 500))}</summary>
  </entry>`,
  );
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${SITE_URL}${path}</id>
  <title>${esc(title)}</title>
  <subtitle>Papers published on locus.</subtitle>
  <link href="${SITE_URL}${path}" rel="self" type="application/atom+xml"/>
  <link href="${SITE_URL}/discover"/>
  <updated>${papers.length ? updated : new Date(0).toISOString()}</updated>
${entries.join("\n")}
</feed>
`;
  return new Response(xml, { headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=900" } });
}

export { listRecentPapers };
