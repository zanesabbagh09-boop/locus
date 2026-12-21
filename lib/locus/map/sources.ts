// What a map is made from: someone's writing, as the page hands it over (lib/locus/mapData.ts reads it; nothing here
// fetches). Papers are their published LaTeX; ideas their text and the paper they build on; drafts their LaTeX.
//
// Drafts are private. They are read only for the person's own map (view "own"): never for anyone else's view of it,
// a profile, the signed-out sample, a \share picture or a link preview. docsOf is the one place a draft is let in,
// and it lets one in only when the view is "own". (lib/locus/map/map.test.mjs tests it.)
import { plain, readLatex, type ReadDoc } from "./read.ts";
import type { Doc } from "./topics.ts";

export type Source = {
  id: string; // "paper:<id>", "idea:<id>", "draft:<id>"
  kind: "paper" | "idea" | "draft";
  title: string;
  field: string | null; // its field tag, as written ("Psychology"…)
  date: number; // ms since 1970
  href: string | null; // where it's read (a paper's page); null for a draft or an idea
  latex?: string; // a paper's or a draft's source
  abstract?: string; // a paper's abstract, as kept apart from its source
  text?: string; // an idea's text (with $math$)
  buildsOn?: string | null; // an idea: "paper:<id>"
};
export type Writing = { papers: Source[]; ideas: Source[]; drafts: Source[] };
export type View = "own" | "public";

// Who may see what: a draft only on its owner's own map.
export function visible(writing: Writing, view: View): Source[] {
  const isDraft = (s: Source) => s.kind === "draft" || s.id.startsWith("draft:");
  const papers = writing.papers.filter((s) => !isDraft(s));
  const ideas = writing.ideas.filter((s) => !isDraft(s));
  return view === "own" ? [...papers, ...ideas, ...writing.drafts.map((d) => ({ ...d, kind: "draft" as const }))] : [...papers, ...ideas];
}

// The words read from each paper, at most: so 200 papers stay quick to map.
export function wordsPerPaper(papers: number): number {
  return Math.max(600, Math.min(3000, Math.round(200_000 / Math.max(1, papers))));
}

export function docsOf(writing: Writing, view: View): { docs: Doc[]; sources: Source[] } {
  const sources = visible(writing, view);
  const titles = new Map(sources.filter((s) => s.kind !== "idea").map((s) => [s.id, s.title]));
  const cap = wordsPerPaper(sources.filter((s) => s.kind !== "idea").length);
  const docs: Doc[] = sources.map((s) => {
    if (s.kind === "idea") {
      const text = plain(s.text ?? "");
      const on = s.buildsOn ? titles.get(s.buildsOn) : undefined;
      const read: ReadDoc = { title: on ?? "", abstract: "", keywords: [], sections: [""], terms: [], cited: [], paragraphs: text ? [{ text, section: 0 }] : [], equations: ideaEquations(s.text ?? ""), words: text.split(/\s+/).length };
      return { id: s.id, kind: "idea", read };
    }
    const read = readLatex(s.latex ?? "", cap);
    if (!read.title) read.title = plain(s.title ?? "");
    if (!read.abstract && s.abstract) read.abstract = plain(s.abstract);
    return { id: s.id, kind: s.kind, read };
  });
  return { docs, sources };
}

// An idea's display math ($$…$$) counts as its equations.
function ideaEquations(text: string) {
  return [...text.matchAll(/\$\$([\s\S]+?)\$\$/g)].map((m) => ({ tex: m[1].trim(), section: 0 }));
}
