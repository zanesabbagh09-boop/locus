// What someone's locus is made from: what they've written, as writing.ts reads it (nothing here fetches).
//
// Drafts are private. They are read only for the person's own locus (view "own"): never for anyone else's view of it,
// a profile, the signed-out sample, a \share picture or a link preview. visible() is the one place a draft is let in,
// and it lets one in only when the view is "own". (sources.test.mjs tests it here, and tests/privacy.test.mjs on the
// pages themselves.)
export type Source = {
  id: string; // "paper:<id>", "idea:<id>", "draft:<id>"
  kind: "paper" | "idea" | "draft";
  title: string; // (an idea's: how it begins)
  field: string | null; // its field tag, as written ("Psychology"…)
  date: number; // ms since 1970
  href: string | null; // where it's read
  words: number;
  buildsOn?: string | null; // an idea: "paper:<id>"
};
export type Writing = { papers: Source[]; ideas: Source[]; drafts: Source[] };
export type View = "own" | "public";

// Who may see what: a draft only in its owner's own locus.
export function visible(writing: Writing, view: View): Source[] {
  const isDraft = (s: Source) => s.kind === "draft" || s.id.startsWith("draft:");
  const papers = writing.papers.filter((s) => !isDraft(s));
  const ideas = writing.ideas.filter((s) => !isDraft(s));
  return view === "own" ? [...papers, ...ideas, ...writing.drafts.map((d) => ({ ...d, kind: "draft" as const }))] : [...papers, ...ideas];
}

// How long a paper is, in words, without its commands, math or comments (any script: a word is a run of letters).
export function wordsIn(latex: string): number {
  const from = latex.indexOf("\\begin{document}");
  let n = 0;
  for (const m of latex.slice(from < 0 ? 0 : from + 16).matchAll(/\\[a-zA-Z]+\*?|\\.|%[^\n]*|\$[^$]*\$|\p{L}[\p{L}’'-]+/gu)) if (!/[\\%$]/.test(m[0][0])) n++;
  return n;
}

// How a text begins: whole words, and never half a formula.
export function beginning(text: string, most = 72): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= most) return line;
  let cut = line.slice(0, most).replace(/\s+\S*$/, "");
  if ((cut.match(/\$/g)?.length ?? 0) % 2) cut = cut.slice(0, cut.lastIndexOf("$")).trimEnd();
  return `${cut}…`;
}
