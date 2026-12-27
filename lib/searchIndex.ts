// The search index, on the server: every published paper and idea with its words (titles, authors, abstracts,
// keywords, fields, dates, contents, and the whole text of each paper), kept in this server's memory and built again
// when something is published, changed or deleted, or at the latest a quarter of an hour on. Read with the public
// key, so it can only hold what anyone can open: never a draft.
import { dayKey } from "@/lib/date";
import { cacheLife, cacheTag } from "next/cache";
import { pages, or } from "@/lib/locus/data";
import { SITE_TAG } from "@/lib/locus/tag";
import { fieldSlug, fieldsOf } from "@/lib/fields";
import { listCitations, listPublications, PUBLICATIONS_PAGE } from "@/lib/publications";
import { paperTexts } from "@/lib/publications/server";
import { IDEAS_PAGE, listIdeas } from "@/lib/ideas";
import { endorsementsFor, postKey, type EndorseState } from "@/lib/social/endorse";
import { hiddenAuthors } from "@/lib/settings/hidden";
import { even, nearestWord, searchable, searchScore, searchTerms, type Searchable } from "@/lib/search";
import { PAGE, type Filters, type Hit, type Results } from "@/lib/searchResults";
import { texToPlain } from "@/lib/tex/plain";

const PAGES = 20; // how far back it goes: a thousand papers, and as many pages of ideas
const LONGEST = 60_000; // characters of a paper's text it keeps

type Entry = { hit: Hit; words: Searchable; text: string; figures: boolean; code: boolean };
type Index = { entries: Entry[]; vocabulary: Map<string, number> };

// When the site last changed, as far as this server knows: a new one each time what's kept is thrown away.
async function stamp(): Promise<number> {
  "use cache";
  cacheTag(SITE_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  return Date.now();
}

// A paper's own words, out of its LaTeX: what's between \begin{document} and \end{document}, without comments,
// drawing code, or the commands that only set things up.
function wordsOf(source: string): string {
  const start = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  return source
    .slice(start < 0 ? 0 : start + 16, end < 0 ? undefined : end)
    .replace(/(?<!\\)%.*$/gm, "")
    .replace(/\\begin\{(tikzpicture|circuitikz|pgfpicture)\}[\s\S]*?\\end\{\1\}/g, " ")
    .replace(/\\(?:label|ref|eqref|autoref|[cC]ref|pageref|nameref|cite[a-z]*|bibitem|includegraphics|definecolor|vspace|hspace|setlength|bibliographystyle|thispagestyle)\*?(?:\[[^\]]*\])?(?:\{[^}]*\})+/g, " ")
    .replace(/\\begin\{(?:tabular[x*]?|array|thebibliography|longtable)\}(?:\[[^\]]*\])?(?:\{(?:[^{}]|\{[^{}]*\})*\})*/g, " ") // (a table's columns aren't words)
    .replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?/g, " ")
    .replace(/\\(?:hline|toprule|midrule|bottomrule)\b|(?<!\\)&|\\\\(?:\[[^\]]*\])?/g, " ")
    .replace(/\\(?:maketitle|centering|item|newpage|clearpage|noindent|tableofcontents)\b/g, " ")
    .slice(0, LONGEST);
}
const when = (ms: number) => `${new Date(ms).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" })} ${even(dayKey(ms))}`; // (and as 2026-05-15, read the way what's typed is)

async function build(): Promise<Index> {
  const [papers, ideas, cites, hidden] = await Promise.all([
    pages((before) => listPublications(undefined, before), PUBLICATIONS_PAGE, (p) => p.publishedAt, PAGES),
    or(pages((before) => listIdeas(undefined, before), IDEAS_PAGE, (i) => i.createdAt, PAGES), []),
    or(listCitations(), {} as Record<string, string[]>),
    or(hiddenAuthors(), new Set<string>()),
  ]);
  const posts = [...papers.map((p) => ({ kind: "paper" as const, id: p.id })), ...ideas.map((i) => ({ kind: "idea" as const, id: i.id }))];
  const [texts, ...votes] = await Promise.all([
    paperTexts(papers.map((p) => p.id)),
    ...Array.from({ length: Math.ceil(posts.length / 500) }, (_, n) => or(endorsementsFor(posts.slice(n * 500, n * 500 + 500), null), {} as Record<string, EndorseState>)),
  ]);
  const states: Record<string, EndorseState> = Object.assign({}, ...votes);
  const cited: Record<string, number> = {};
  for (const [slug, list] of Object.entries(cites)) for (const one of new Set(list)) if (one !== slug) cited[one] = (cited[one] ?? 0) + 1;

  const entries: Entry[] = [];
  for (const p of papers) {
    if (hidden.has(p.authorId)) continue; // (asked not to be on Discover: \settings, \privacy)
    const { source = "", keywords = "" } = texts.get(p.id) ?? {};
    const body = wordsOf(source);
    entries.push({
      hit: { kind: "paper", id: p.id, slug: p.slug, title: p.title || "Untitled", authorId: p.authorId, authorName: p.authorName, field: p.field, fields: p.fields, at: p.publishedAt, line: p.abstract || p.excerpt, tex: true, up: states[postKey("paper", p.id)]?.up ?? 0, cited: cited[p.slug] ?? 0 },
      words: searchable({ title: p.title, author: p.authorName, tags: `${fieldsOf(p).join(" ")} ${keywords} ${when(p.publishedAt)} ${p.sections.join(" ")}`, body: `${p.abstract} ${body}` }),
      text: texToPlain(body).replace(/\s+/g, " "),
      figures: p.featuredGraph !== null || p.photos.length > 0 || /\\includegraphics|\\begin\{(?:figure|tikzpicture|circuitikz)\*?\}|\\addplot/.test(source),
      code: /\\begin\{(?:lstlisting|verbatim|minted|algorithm|algorithmic)\*?\}|\\lstinputlisting/.test(source),
    });
  }
  for (const i of ideas) {
    if (hidden.has(i.authorId)) continue;
    entries.push({
      hit: { kind: "idea", id: i.id, slug: "", title: i.body, authorId: i.authorId, authorName: i.authorName, field: i.field, at: i.createdAt, line: "", tex: false, up: states[postKey("idea", i.id)]?.up ?? 0, cited: 0 },
      words: searchable({ author: i.authorName, tags: `${i.field} ${when(i.createdAt)} ${i.body.trim().endsWith("?") ? "question" : ""}`, body: i.body }),
      text: "",
      figures: false,
      code: false,
    });
  }
  const vocabulary = new Map<string, number>();
  for (const { words } of entries) for (const word of new Set(`${words.title} ${words.author} ${words.tags} ${words.body}`.match(/\p{L}{4,24}/gu) ?? [])) vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1);
  return { entries, vocabulary };
}

let kept: { stamp: number; index: Promise<Index> } | null = null;
async function theIndex(): Promise<Index> {
  const now = await stamp();
  if (kept?.stamp !== now) {
    const index = build();
    kept = { stamp: now, index };
    index.catch(() => (kept = kept?.index === index ? null : kept)); // (couldn't be read: asked for again next time)
  }
  return kept.index;
}

// The line a result shows: from the text round the first word found in it, else the start of its abstract.
function lineOf(entry: Entry, terms: string[]): Pick<Hit, "line" | "tex"> {
  const { hit, words, text } = entry;
  const inTheRest = terms.some((t) => !words.title.includes(t) && !words.author.includes(t) && !words.tags.includes(t));
  if (inTheRest && !terms.some((t) => even(hit.line).includes(t))) {
    const low = text.toLowerCase();
    const at = terms.map((t) => low.indexOf(t)).filter((n) => n >= 0).sort((a, b) => a - b)[0];
    if (at !== undefined) {
      const from = at < 70 ? 0 : low.indexOf(" ", at - 70) + 1;
      return { line: `${from > 0 ? "…" : ""}${text.slice(from, from + 220).replace(/\s\S*$/, "")}…`, tex: false };
    }
  }
  return { line: hit.line, tex: hit.tex };
}

const DAY = 24 * 60 * 60 * 1000;
export async function search(f: Filters, skip = 0, most = PAGE): Promise<Results> {
  const { entries, vocabulary } = await theIndex();
  // A word nothing at all has: the nearest one that something does.
  let meant = false;
  const terms = searchTerms(f.q).map((term) => {
    if (vocabulary.has(term) || entries.some((e) => searchScore(e.words, [term]) > 0)) return term;
    const near = nearestWord(term, vocabulary);
    if (near) meant = true;
    return near ?? term;
  });
  const by = even(f.by);
  const [from, to] = [f.from ? Date.parse(f.from) : -Infinity, f.to ? Date.parse(f.to) + DAY : Infinity];
  const fields: Record<string, number> = {};
  const found: { entry: Entry; score: number }[] = [];
  for (const entry of entries) {
    const { hit } = entry;
    if (hit.at < from || hit.at >= to || (by && !entry.words.author.includes(by)) || (f.figures && !entry.figures) || (f.code && !entry.code) || (f.kind && f.kind !== `${hit.kind}s`)) continue;
    const score = terms.length ? searchScore(entry.words, terms) * (hit.kind === "paper" ? 1 : 0.8) : 1; // (as good a match: the paper first)
    if (score === 0) continue;
    for (const one of fieldsOf(hit)) fields[one] = (fields[one] ?? 0) + 1;
    if (!f.field || fieldsOf(hit).some((one) => fieldSlug(one) === f.field)) found.push({ entry, score });
  }
  const newest = (a: Entry, b: Entry) => b.hit.at - a.hit.at;
  const well = (h: Hit) => h.up + h.cited * 2;
  if (f.sort === "top") found.sort((a, b) => well(b.entry.hit) - well(a.entry.hit) || newest(a.entry, b.entry));
  else if (f.sort === "relevance" && terms.length) found.sort((a, b) => b.score - a.score || newest(a.entry, b.entry));
  else found.sort((a, b) => newest(a.entry, b.entry));

  const people = new Map<string, { id: string; name: string; papers: number }>();
  if (terms.length && skip === 0)
    for (const { hit, words } of entries) {
      if (!terms.every((t) => words.author.includes(t))) continue;
      const who = people.get(hit.authorId) ?? { id: hit.authorId, name: hit.authorName, papers: 0 };
      people.set(hit.authorId, { ...who, papers: who.papers + (hit.kind === "paper" ? 1 : 0) });
    }
  const papers = found.filter(({ entry }) => entry.hit.kind === "paper").length;
  return {
    hits: found.slice(skip, skip + most).map(({ entry }) => {
      const { line, tex } = lineOf(entry, terms);
      return { ...entry.hit, line: tex ? line.slice(0, 600) : line, tex };
    }),
    count: found.length,
    papers,
    ideas: found.length - papers,
    fields,
    people: [...people.values()].sort((a, b) => b.papers - a.papers).slice(0, 6),
    meant: meant ? terms.join(" ") : "",
  };
}

// The papers closest to one, by the words they share: a word counts for more the fewer papers have it, and in a title
// or the keywords more than in the text. Its own field breaks ties.
const near = new WeakMap<Index, Map<string, Map<string, number>>>();
function weights(index: Index): Map<string, Map<string, number>> {
  let all = near.get(index);
  if (all) return all;
  all = new Map();
  const total = index.entries.length;
  for (const { hit, words } of index.entries) {
    if (hit.kind !== "paper") continue;
    const mine = new Map<string, number>();
    const add = (text: string, by: number) => {
      for (const word of new Set(text.match(/\p{L}{4,24}/gu) ?? [])) {
        const df = index.vocabulary.get(word) ?? 1;
        if (df < 2 || df > total / 3) continue; // (only its own, or everybody's: neither says what it's near)
        mine.set(word, (mine.get(word) ?? 0) + by * Math.log(total / df));
      }
    };
    add(words.title, 4);
    add(words.tags, 1.5);
    add(words.body.slice(0, 8000), 1);
    const length = Math.hypot(...mine.values()) || 1;
    for (const [word, w] of mine) mine.set(word, w / length);
    all.set(hit.id, mine);
  }
  near.set(index, all);
  return all;
}
export async function related(paperId: string, most = 3): Promise<Hit[]> {
  const index = await theIndex();
  const all = weights(index);
  const [mine, me] = [all.get(paperId), index.entries.find((e) => e.hit.id === paperId)?.hit];
  if (!mine || !me) return [];
  return index.entries
    .filter(({ hit }) => hit.kind === "paper" && hit.id !== paperId)
    .map(({ hit }) => {
      const theirs = all.get(hit.id)!;
      let score = hit.field === me.field ? 0.05 : 0;
      for (const [word, w] of mine) score += w * (theirs.get(word) ?? 0);
      return { hit, score };
    })
    .filter(({ score }) => score > 0.04)
    .sort((a, b) => b.score - a.score || b.hit.at - a.hit.at)
    .slice(0, most)
    .map(({ hit }) => ({ ...hit, line: hit.line.slice(0, 300) }));
}
