import { documentStore } from "@/lib/documents";
import { freshDocument } from "@/lib/documents/fresh";
import type { Idea } from "@/lib/ideas";
import type { PublicationSummary } from "@/lib/publications";
import { fullDate } from "@/lib/date";
import { bibtex, citeKey } from "@/lib/social/cite";
import { SITE_URL } from "@/lib/site";
import { quotedTex } from "@/lib/tex/quoted";
import { texToPlain } from "@/lib/tex/plain";

// The longer way to build on something: write a paper. A new document that already has it in its references and cites
// it in its first line. A paper is linked by its page; an idea or a question by its post (locus.pub/discover#post-<id>), and
// publishing the paper joins the two: that link is read from its references like any other (citedSlugs, lib/publications).
export async function startPaperOn(on: { paper: PublicationSummary; idea?: undefined } | { idea: Idea; paper?: undefined }): Promise<string> {
  const doc = await freshDocument();
  let first: string;
  if (on.paper) {
    const cited = { ...on.paper, title: on.paper.title.trim() || "Untitled" };
    doc.metadata.field = cited.field;
    // (the title in two pairs of braces: a bibliography style then leaves its capitals alone)
    doc.metadata.references = bibtex(cited, SITE_URL).replace(/^  title = (\{.*\}),$/m, (_, title) => `  title = {${title}},`);
    first = `This builds on \\cite{${citeKey(cited)}}.`;
  } else {
    const { idea } = on;
    const question = idea.body.trim().endsWith("?");
    const whole = idea.body.trim().replace(/\s+/g, " ");
    // (a long one is cut, and cut as plain words: half a formula wouldn't compile)
    const title = whole.length > 160 ? `${texToPlain(whole).slice(0, 157).replace(/\s+\S*$/, "")}…` : whole;
    const key = citeKey({ title: texToPlain(title), authorName: idea.authorName, publishedAt: idea.createdAt, slug: "" });
    doc.metadata.field = idea.field;
    doc.metadata.references = [
      `@misc{${key},`,
      `  author = {${quotedTex(idea.authorName)}},`,
      `  title = {{${quotedTex(title)}}},`,
      `  year = {${new Date(idea.createdAt).getUTCFullYear()}},`,
      `  howpublished = {\\url{${SITE_URL}/discover#post-${idea.id}}},`,
      `  note = {${question ? "A question" : "An idea"} on locus, ${fullDate(idea.createdAt)}}`,
      `}`,
    ].join("\n");
    first = question ? `This answers a question~\\cite{${key}}.` : `This builds on an idea~\\cite{${key}}.`;
  }
  doc.source = doc.source.replace("Begin writing your article here.", `${first}\n\nBegin writing your article here.`);
  await documentStore.save(doc);
  return doc.id;
}
