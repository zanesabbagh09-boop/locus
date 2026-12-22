// What a world is made from: someone's writing, as the page hands it over (lib/locus/writing.ts reads it; nothing here
// fetches). Papers are their published LaTeX; ideas their text and the paper they build on; drafts their LaTeX.
//
// Drafts are private. They are read only for the person's own world (view "own"): never for anyone else's view of it,
// a profile, the signed-out sample, a \share picture or a link preview. visible() is the one place a draft is let in,
// and it lets one in only when the view is "own". (map.test.mjs and world.test.mjs test it here, and
// tests/privacy.test.mjs on the pages themselves.)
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
  liked?: number; // how many have upvoted it
};
export type Writing = { papers: Source[]; ideas: Source[]; drafts: Source[] };
export type View = "own" | "public";

// Who may see what: a draft only in its owner's own world.
export function visible(writing: Writing, view: View): Source[] {
  const isDraft = (s: Source) => s.kind === "draft" || s.id.startsWith("draft:");
  const papers = writing.papers.filter((s) => !isDraft(s));
  const ideas = writing.ideas.filter((s) => !isDraft(s));
  return view === "own" ? [...papers, ...ideas, ...writing.drafts.map((d) => ({ ...d, kind: "draft" as const }))] : [...papers, ...ideas];
}

// How long a paper is, in words: all of it (what's read for its subject is capped), without its commands, math or comments.
export function wordsIn(latex: string): number {
  const from = latex.indexOf("\\begin{document}");
  let n = 0;
  for (const m of latex.slice(from < 0 ? 0 : from + 16).matchAll(/\\[a-zA-Z]+\*?|\\.|%[^\n]*|\$[^$]*\$|\p{L}[\p{L}’'-]+/gu)) if (!/[\\%$]/.test(m[0][0])) n++;
  return n;
}

// The words read from each paper, at most: so 200 papers stay quick to read.
function wordsPerPaper(papers: number): number {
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
