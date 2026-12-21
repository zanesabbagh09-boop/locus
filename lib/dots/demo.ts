// ?demo=<n>, in development only: a page filled with made-up things, to see it as it would be on a site of any size
// (0, 7, 100,000). Made here, in memory, from a fixed seed, so the same n draws the same page every time. Nothing
// is read from or written to the database for what's made up, and every page that shows it says "(sample)".
// Pages import this file only behind a NODE_ENV check, so a production build leaves it out; it refuses to run there
// anyway.
//
// A page never gets n things. It gets what the real page would get from the database at that size: a count, and
// the first page of rows. So `papers(…)` makes a handful, and `spread(…)` shares a big count out over a few buckets
// without making the things themselves. Nothing here is O(n).
import { FIELDS } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import { isNamed } from "@/lib/publications/book";
import { texToPlain } from "@/lib/tex/plain";
import type { Idea } from "@/lib/ideas";
import type { PaperLinks, PaperNext } from "@/lib/publications/links";
import type { PaperVersion } from "@/lib/publications/versions";

const guard = () => {
  if (process.env.NODE_ENV === "production") throw new Error("the demo is for development only");
};

export const DAY = 86_400_000;

// A small seeded generator: the same seed, the same numbers.
export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const pick = <T,>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length)];

const FIRST = ["Ada", "Ben", "Chiara", "Dmitri", "Esi", "Farah", "Gil", "Hana", "Ivo", "Jun", "Kofi", "Lena", "Mateo", "Noor", "Oren", "Priya", "Quinn", "Rosa", "Sven", "Uma", "Vera", "Wen", "Yusuf", "Zoe"];
const LAST = ["Abara", "Brandt", "Castillo", "Dahl", "Eze", "Fontaine", "Gupta", "Haddad", "Ito", "Jansen", "Kowalski", "Lindqvist", "Moreau", "Nakamura", "Okafor", "Petrov", "Rossi", "Sato", "Varga", "Weiss", "Xu", "Yilmaz"];
const TOPIC: Record<string, string[]> = {
  Mathematics: ["prime gaps", "elliptic curves", "random graphs", "modular forms", "knot invariants", "sphere packings", "ergodic averages"],
  "Computer Science": ["sorting networks", "proof assistants", "type inference", "graph sparsifiers", "consensus protocols", "learned indexes"],
  Physics: ["spin glasses", "dark matter halos", "topological insulators", "quantum walks", "neutrino mixing"],
  Economics: ["matching markets", "auction design", "price stickiness", "labor search"],
  Biology: ["gene regulatory networks", "protein folding", "coral bleaching", "cell polarity"],
  Psychology: ["working memory", "moral judgement", "habit formation", "visual attention"],
  Philosophy: ["vagueness", "free will", "the problem of induction"],
  Other: ["map projections", "urban heat", "chess endgames", "bell ringing"],
};
const SHAPE = ["On", "A note on", "Bounds for", "The geometry of", "Small cases of", "A new look at", "Counting", "Limits of", "Toward", "Remarks on"];
const SECTIONS = ["Introduction", "Preliminaries", "Main result", "Proof", "Examples", "Experiments", "Related work", "Open questions", "Conclusion"];
const OPENINGS = [
  "We show that the bound $O(n \\log n)$ is sharp for every $n \\ge 3$, and give a short proof that avoids the usual compactness argument.",
  "A new proof of an old estimate. The main step replaces an induction on $k$ with a counting argument over $\\binom{n}{k}$ subsets.",
  "We study how the answer changes when the hypothesis is weakened from $f \\in C^2$ to $f$ Lipschitz, and find that it holds up to a factor of $\\sqrt{2}$.",
  "Three small cases are worked out by hand; together they suggest a conjecture for all $d$, which we test numerically up to $d = 40$.",
  "The construction is explicit. For each prime $p$ we give a family of size $p^2 + 1$ and show that no larger family exists.",
];
const NOTES = ["what happens when the graph is directed?", "a cleaner proof of the second lemma: induct on $k$ instead.", "is the constant $\\tfrac{1}{4}$ optimal?", "this reminds me of the argument for $n = 3$; does it extend?", "a counterexample idea: take $G$ bipartite."];

export type Person = { id: string; name: string };
// Person number i of the made-up site: always the same one.
export function person(i: number): Person {
  guard();
  const r = rng(7919 * (i + 1));
  return { id: `demo-person-${i}`, name: `${pick(r, FIRST)} ${pick(r, LAST)}` };
}

// A made-up paper. `i` names it (the same i is the same paper); `at` is when it was published.
export function paper(i: number, at: number, only: { field?: string; author?: Person } = {}): PublicationSummary {
  guard();
  const r = rng(104729 * (i + 3));
  const field = only.field ?? pick(r, FIELDS);
  const who = only.author ?? person(Math.floor(r() * 400));
  const title = `${pick(r, SHAPE)} ${pick(r, TOPIC[field] ?? TOPIC.Other)}`;
  const sections = SECTIONS.slice(0, 3 + Math.floor(r() * 5));
  return {
    id: `demo-paper-${i}`,
    slug: `demo-paper-${i}`,
    authorName: who.name,
    authorId: who.id,
    title,
    abstract: pick(r, OPENINGS),
    field,
    publishedAt: at,
    updatedAt: at,
    pdfUrl: "",
    sections,
    featuredGraph: null,
    excerpt: "",
    coverUrl: null,
    fragments: [],
    photos: [],
  };
}

// `count` papers (at most `most` are made: the first page), newest first, published between `from` and `to`.
export function papers(count: number, most: number, from: number, to: number, seed: number, only: { field?: string; author?: Person } = {}): PublicationSummary[] {
  const r = rng(seed);
  const made = Math.min(count, most);
  // the newest `made` of `count` things spread over the span sit in its last made/count part
  const window = count > 0 ? ((to - from) * made) / count : 0;
  return Array.from({ length: made }, (_, k) => paper(seed * 31 + k, to - Math.max(DAY * 0.4, window) * ((k + r() * 0.8) / Math.max(1, made)), only)).sort((a, b) => b.publishedAt - a.publishedAt);
}

export function idea(i: number, at: number, buildsOn: string | null, field: string): Idea {
  guard();
  const r = rng(15485863 * (i + 5));
  const who = person(Math.floor(r() * 400));
  return { id: `demo-idea-${i}`, authorId: who.id, authorName: who.name, field, body: NOTES[i % NOTES.length], createdAt: at, buildsOn };
}

// A big count shared out over a few buckets (weeks, fields, days), without making the things: bucket sizes that add
// up to `total`, uneven the way real activity is. `lean` > 1 puts more in the later buckets (a site that's growing).
export function spread(total: number, buckets: number, seed: number, lean = 1): number[] {
  guard();
  const r = rng(seed);
  const weight = Array.from({ length: buckets }, (_, i) => (0.35 + r()) * Math.pow((i + 1) / buckets, lean - 1));
  const sum = weight.reduce((a, b) => a + b, 0) || 1;
  const out = weight.map((w) => Math.floor((w / sum) * total));
  let left = total - out.reduce((a, b) => a + b, 0);
  for (let i = buckets - 1; left > 0; i = (i - 1 + buckets) % buckets, left--) out[i]++; // (the remainder goes to the latest buckets)
  return out;
}

// "1,204" / "100k": a count as it's written in a caption.
export const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000).toLocaleString()}k` : n.toLocaleString());

// ---------- the paper's page ----------
// A real paper with n things linking to it: n papers that cite it, a third as many ideas built on it, the papers it
// cites, and a history of versions. Only the first few rows of each are made; the rest are counts.
export function samplePaperLinks(p: { id: string; field: string; publishedAt: number }, n: number, now: number, shown: number): PaperLinks {
  guard();
  const citesCount = n === 0 ? 0 : Math.min(38, Math.max(2, Math.round(Math.sqrt(n))));
  const ideasCount = Math.round(n * 0.31);
  const since = Math.max(DAY, now - p.publishedAt); // (everything that links to it came after it, and before now)
  const ideas = Array.from({ length: Math.min(shown, ideasCount) }, (_, k) => idea(900 + k, now - (since * (k + 0.5)) / (shown + 1), p.id, p.field));
  return {
    cites: papers(citesCount, shown, p.publishedAt - 700 * DAY, p.publishedAt - 20 * DAY, 211).reverse(),
    citesCount,
    citedBy: papers(n, shown, p.publishedAt, now, 307).map((c, k) => ({ ...c, publishedAt: now - (since * (k + 0.2)) / (shown + 1) })),
    citedByCount: n,
    ideas,
    ideasCount,
  };
}

export function samplePaperNext(p: { field: string; authorId: string; authorName: string; publishedAt: number }, n: number, shown: number): PaperNext {
  guard();
  const author = { id: p.authorId, name: p.authorName };
  const byAuthor = papers(Math.min(n, 40), shown, p.publishedAt - 400 * DAY, p.publishedAt - 5 * DAY, 401, { author, field: p.field });
  const inField = papers(Math.round(n / 8), shown + 1, p.publishedAt - 90 * DAY, p.publishedAt - DAY, 503, { field: p.field });
  return { next: inField[0] ?? byAuthor[0] ?? null, byAuthor: inField.length ? byAuthor : byAuthor.slice(1), inField: inField.slice(1) };
}

// 0: the paper's own history. A few: three versions. Many: more versions than the page draws.
export function samplePaperVersions(p: { publishedAt: number }, n: number, now: number): PaperVersion[] | undefined {
  guard();
  if (n === 0) return undefined;
  const count = n <= 7 ? 3 : 212;
  const r = rng(617);
  const span = Math.max(now - p.publishedAt, 30 * DAY);
  const start = now - span;
  const notes = ["fixed the proof of lemma 2", "a new section on examples", "typos, and a clearer figure 3", "", "tightened the bound in the main result", ""];
  return Array.from({ length: count }, (_, k) => ({ version: k + 1, note: k === 0 ? "" : pick(r, notes), title: "", pdfUrl: "", createdAt: start + (span * 0.94 * (k + r() * 0.7)) / count }));
}

// ---------- a person's page ----------

// A made-up person at `n` papers: the counts for everything, and only the first page of rows (the newest 24 papers,
// 12 ideas and the 5 papers those build on).
export function sampleProfile(n: number, now: number) {
  guard();
  const me = person(3);
  const years = 3 * 365 * DAY;
  const mine = papers(n, 24, now - years, now, 61, { author: me });
  const others = papers(5, 5, now - years - 400 * DAY, now - years, 67); // (older than any idea that builds on them)
  const ideasCount = Math.round(n * 0.6);
  const made = Math.min(ideasCount, 12);
  const window = ideasCount > 0 ? Math.max(DAY * 0.6, (years * made) / ideasCount) : 0;
  const ideas = Array.from({ length: made }, (_, k) => {
    const on = others[k % others.length];
    return { ...idea(900 + k, now - window * ((k + 0.5) / made), k % 3 === 2 ? null : on.id, on.field), authorId: me.id, authorName: me.name };
  });
  const r = rng(71);
  const upvotes: Record<string, number> = {};
  for (const p of mine) upvotes[`paper:${p.id}`] = Math.floor(r() * Math.min(900, 3 + n));
  return { name: me.name, papers: mine, ideas, builtOn: others, papersCount: n, ideasCount, followers: Math.round(n * 2.4), following: Math.min(n, 180), upvotes, upvotesCount: Math.round(n * 7.3) };
}
export type SampleProfile = ReturnType<typeof sampleProfile>;

// ---------- the library ----------

// A made-up library of `n` documents: the counts for all of them, and only the first page of books (`shown`), each
// with a glyph of its own (sections, and a few marks in each).
export function sampleLibrary(n: number, now: number, shown: number) {
  guard();
  const r = rng(83);
  const published = Math.round(n * 0.4);
  const made = Math.min(n, shown);
  const books = Array.from({ length: made }, (_, k) => {
    const p = paper(7000 + k, now - (k * 1.7 + r()) * DAY * (n > 1000 ? 0.02 : 1));
    const rows = 2 + Math.floor(r() * 10);
    const glyph = { rows: Array.from({ length: rows }, (_, i) => ({ title: SECTIONS[i % SECTIONS.length], marks: Array.from({ length: Math.floor(r() * 5) }, () => "teefc"[Math.floor(r() * 5)]).join("") })), pages: null };
    return { id: p.id, title: p.title, field: p.field, updatedAt: p.publishedAt, published: k % 5 === 1 || k % 5 === 3, changed: k % 10 === 3, words: 400 + Math.floor(r() * 5200), glyph };
  });
  return { count: n, published, drafts: n - published, words: n * 2150, books };
}
export type SampleLibrary = ReturnType<typeof sampleLibrary>;

// ---------- the dashboard ----------

// Made-up reader numbers for someone with `n` papers over `daysBack` days: totals for all of them, and only the
// first page of papers (the newest 50).
export function sampleStats(n: number, daysBack: number, now: number) {
  guard();
  const me = person(3);
  const r = rng(97 + daysBack);
  const made = Math.min(n, 50);
  const list = papers(n, made, now - 3 * 365 * DAY, now, 61, { author: me }).map((p) => {
    const shown = Math.floor(40 + r() * 2400);
    const opened = Math.floor(shown * (0.08 + r() * 0.3));
    const read = Math.floor(opened * (0.15 + r() * 0.5));
    return { id: p.id, slug: p.slug, title: p.title, publishedAt: p.publishedAt, shown, opened, read, depth: 30 + Math.round(r() * 55), followed: Math.floor(read * r() * 0.2), up: Math.floor(read * r() * 0.5), down: Math.floor(r() * 3), comments: Math.floor(r() * 9), cites: Math.floor(r() * 6), saves: Math.floor(read * r() * 0.3), builds: Math.floor(r() * 4), downloads: Math.floor(opened * r() * 0.2) };
  });
  // every paper's numbers together: what the first page averages, times how many papers there are
  const sum = (k: "shown" | "opened" | "read" | "followed" | "up" | "down" | "comments" | "cites" | "saves" | "builds" | "downloads") => Math.round((list.reduce((a, p) => a + p[k], 0) / Math.max(1, made)) * n);
  const all = { shown: sum("shown"), opened: sum("opened"), read: sum("read"), depth: n ? 58 : null, followed: sum("followed"), up: sum("up"), down: sum("down"), comments: sum("comments"), cites: sum("cites"), saves: sum("saves"), builds: sum("builds"), downloads: sum("downloads") };
  const each = (total: number) => spread(total, daysBack, 101 + total % 7, 1.6);
  const [shown, opened, read, followed, up] = [each(all.shown), each(all.opened), each(all.read), each(all.followed), each(all.up)];
  const days = Array.from({ length: daysBack }, (_, i) => ({ day: new Date(now - (daysBack - 1 - i) * DAY).toISOString().slice(0, 10), shown: shown[i], opened: opened[i], read: read[i], followed: followed[i], up: up[i] }));
  const parts = [0.46, 0.21, 0.14, 0.11, 0.08];
  const sources = (["discover", "search", "profile", "other", "direct"] as const).map((source, i) => ({ source, domain: source === "other" ? "news.example.org" : null, opened: Math.round(all.opened * parts[i]) }));
  return { since: now - 3 * 365 * DAY, papers: list, days, sources, count: n, all };
}

// ---------- a field's page ----------

// A made-up field of `n` papers: the counts for all of it, and only the first page of rows (the newest 60 papers,
// 40 ideas, and the ten people who wrote the most of those).
export function sampleField(field: string, n: number, now: number) {
  guard();
  const r = rng(113);
  const list = papers(n, 60, now - 3 * 365 * DAY, now, 127, { field });
  const ideasCount = Math.round(n * 0.6);
  const made = Math.min(ideasCount, 40);
  const span = ideasCount > 0 ? Math.max(DAY * 0.5, (3 * 365 * DAY * made) / ideasCount) : 0;
  const ideas = Array.from({ length: made }, (_, k) => idea(2000 + k, now - span * ((k + 0.5) / made), null, field));
  const upvotes: Record<string, number> = {};
  const citedBy: Record<string, number> = {};
  for (const p of list) {
    upvotes[`paper:${p.id}`] = Math.floor(r() * r() * Math.min(400, 6 + n));
    citedBy[p.slug] = Math.floor(r() * r() * r() * Math.min(60, 2 + n));
  }
  return { papers: list, ideas, upvotes, citedBy, papersCount: n, ideasCount, peopleCount: Math.max(new Set(list.map((p) => p.authorId)).size, Math.round(Math.sqrt(n) * 9)) };
}
export type SampleField = ReturnType<typeof sampleField>;

// ---------- reading lists ----------

// `n` made-up reading lists: the count, and only the first page of them (`shown`), each with a few papers.
export function sampleLists(n: number, now: number, shown: number) {
  guard();
  const r = rng(131);
  const found: Record<string, PublicationSummary> = {};
  const lists = Array.from({ length: Math.min(n, shown) }, (_, k) => {
    const who = person(40 + k);
    const length = 2 + Math.floor(r() * 26);
    const field = pick(r, FIELDS);
    const made = Array.from({ length }, (_, i) => paper(9000 + k * 64 + i, now - (k * 9 + i) * DAY, r() < 0.7 ? { field } : {}));
    for (const p of made) found[p.id] = p;
    return { id: `demo-list-${k}`, slug: `demo-list-${k}`, title: `${pick(r, ["Where to start with", "A first course in", "The road to", "Ten papers on", "Reading group:"])} ${pick(r, TOPIC[field] ?? TOPIC.Other)}`, about: k % 3 === 0 ? "" : "For a first-year graduate student. By the end: the main theorem, and why the obvious proof fails.", ownerId: who.id, ownerName: who.name, createdAt: now - k * 5 * DAY, paperIds: made.map((p) => p.id), notes: {} as Record<string, string> };
  });
  return { count: n, lists, papers: found };
}
export type SampleLists = ReturnType<typeof sampleLists>;

// ---------- the book ----------

const STATED = [
  "Every bounded monotone sequence of real numbers converges.",
  "Let $G$ be a connected graph on $n$ vertices. Then $G$ has at least $n - 1$ edges.",
  "If $f$ is continuous on $[a, b]$, then $f$ attains its maximum there.",
  "For every $n \\ge 1$, $\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}$.",
  "The estimate holds with constant $\\tfrac{1}{4}$, and no smaller constant will do.",
  "Under the first assumption alone, the two orderings agree for all but finitely many $k$.",
];
// A made-up Book of `n` results: how many each chapter holds, and only the best few of each made (`each`).
export function sampleBook(n: number, now: number, each: number) {
  guard();
  const r = rng(137);
  const inChapter = spread(n, FIELDS.length, 139);
  const counts: Record<string, number> = {};
  const inside = FIELDS.flatMap((field, f) => {
    counts[field] = inChapter[f];
    return Array.from({ length: Math.min(inChapter[f], each) }, (_, k) => {
      const p = paper(12000 + f * 97 + k, now - (10 + k * 23 + f * 5) * DAY, { field });
      const up = Math.max(1, Math.round((Math.min(900, 4 + n) * (each - k)) / each * (0.5 + r() * 0.5)));
      return { key: `${p.id}:0`, n: 1, paper: p, env: k % 4 === 3 ? "Lemma" : "Theorem", title: "", tex: pick(r, STATED), score: up, up, builds: k === 0 ? 3 + Math.floor(r() * 9) : Math.floor(r() * 3) };
    });
  });
  const waiting = Array.from({ length: Math.min(Math.round(n * 0.4), 10) }, (_, k) => {
    const p = paper(15000 + k, now - k * 3 * DAY);
    return { key: `${p.id}:0`, n: 1, paper: p, env: "Proposition", title: "", tex: pick(r, STATED), score: 0, up: 0, builds: 0 };
  });
  // (a result built on enough carries its author's name: the count is never fewer than the named ones shown)
  return { count: n, counts, inside, waiting, waitingCount: Math.round(n * 0.4), named: Math.max(Math.round(n * 0.03), inside.filter((e) => isNamed(e.builds)).length) };
}
export type SampleBook = ReturnType<typeof sampleBook>;

// ---------- notifications ----------

// `n` made-up things that happened to your work: the counts (new, a day at a time for four weeks, by kind), and
// only the newest `shown` of them as rows.
export function sampleNotifications(n: number, now: number, shown: number) {
  guard();
  // (a quote is in characters, as the real ones are: lib/social/notifications.ts shortens them the same way)
  const r = rng(149);
  const fresh = n ? Math.max(1, Math.round(n * 0.3)) : 0;
  const gap = Math.min(9 * 3_600_000, (28 * DAY) / Math.max(1, n)); // between one thing and the next
  const KINDS = ["comment", "upvotes", "buildon", "follow", "reply", "cite"] as const;
  const notes = Array.from({ length: Math.min(n, shown) }, (_, k) => {
    const who = { ...person(60 + k), avatarUrl: null };
    const mine = paper(18000 + (k % 5), now - 90 * DAY);
    const post = { kind: "paper" as const, id: mine.id, title: mine.title, href: "" };
    const kind = KINDS[Math.floor(r() * KINDS.length)];
    const base = { key: `demo-note-${k}`, at: Math.round(now - gap * (k + 0.5)) };
    if (kind === "comment" || kind === "reply") return { ...base, kind, who, post, text: texToPlain(pick(r, NOTES)) };
    if (kind === "upvotes") return { ...base, kind, count: 3 + Math.floor(r() * 40), fresh: 1 + Math.floor(r() * 3), post };
    if (kind === "buildon") return { ...base, kind, who, paper: post, text: texToPlain(pick(r, NOTES)), href: "" };
    if (kind === "cite") return { ...base, kind, who, paper: post, by: { ...post, title: paper(19000 + k, now).title } };
    return { ...base, kind, who };
  });
  // a day at a time, oldest first: how many things, and how many of them are new (the newest ones)
  const perDay = n <= shown ? Array.from({ length: 28 }, (_, d) => notes.filter((x) => Math.floor((now - x.at) / DAY) === 27 - d).length) : spread(n, 28, 151, 1.6);
  let left = fresh;
  const days = perDay.map((count) => ({ n: count, fresh: 0 }));
  for (let d = 27; d >= 0 && left > 0; d--) {
    days[d].fresh = Math.min(days[d].n, left);
    left -= days[d].fresh;
  }
  const byKind = n <= shown ? KINDS.map((k) => notes.filter((x) => x.kind === k).length) : spread(n, KINDS.length, 153);
  return { count: n, fresh, seen: now - gap * fresh, week: perDay.slice(21).reduce((a, b) => a + b, 0), notes, days, kinds: Object.fromEntries(KINDS.map((k, i) => [k, byKind[i]])) as Record<(typeof KINDS)[number], number> };
}
export type SampleNotifications = ReturnType<typeof sampleNotifications>;

// ---------- journals ----------

// `n` made-up journals: the count, and only the first page of them (`shown`), with how many papers each has taken.
export function sampleJournals(n: number, now: number, shown: number) {
  guard();
  const r = rng(157);
  const counts: Record<string, number> = {};
  const journals = Array.from({ length: Math.min(n, shown) }, (_, k) => {
    const who = person(80 + k);
    const field = pick(r, FIELDS);
    const currentIssue = 1 + Math.floor(r() * r() * 30);
    counts[`demo-journal-${k}`] = Math.round(currentIssue * (2 + r() * 6));
    return { id: `demo-journal-${k}`, slug: `demo-journal-${k}`, name: `${pick(r, ["The Journal of", "Annals of", "Letters in", "Notes on", "Transactions on"])} ${pick(r, TOPIC[field] ?? TOPIC.Other)}`, about: k % 3 === 1 ? "" : "Short papers with one clear result. No surveys, and nothing that needs a second reading to find its claim.", field, editorId: who.id, editorName: who.name, currentIssue, createdAt: now - (30 + k * 40) * DAY };
  });
  return { count: n, journals, counts };
}
export type SampleJournals = ReturnType<typeof sampleJournals>;

// ---------- problems ----------

const POSED = [
  "Is every planar graph on $n$ vertices the union of two forests and a matching?",
  "Does the bound $f(n) \\le C n \\log n$ hold with $C = \\tfrac{1}{2}$ for all $n \\ge 3$?",
  "Find a closed form for $\\sum_{k=1}^{n} \\frac{1}{k^2 + k + 1}$, or show there is none in elementary terms.",
  "Is there a continuous map with exactly three fixed points whose square has seven?",
  "Can the second lemma be proved without the axiom of choice?",
];
// A made-up wall of `n` problems: how many are open and settled, and only the first `shown` as rows (with the
// ideas that state them).
export function sampleProblems(n: number, now: number, shown: number) {
  guard();
  const r = rng(163);
  const ideas: Record<string, Idea> = {};
  const problems = Array.from({ length: Math.min(n, shown) }, (_, k) => {
    const made = idea(21000 + k, now - (k * 6 + 2) * DAY, null, pick(r, FIELDS));
    ideas[made.id] = { ...made, body: POSED[k % POSED.length] };
    const settled = k % 4 === 3;
    return { no: n - k, ideaId: made.id, authorId: made.authorId, status: (settled ? (k % 8 === 7 ? "refuted" : "proved") : "open") as "open" | "proved" | "refuted", solvedBy: null, settledAt: settled ? now - k * 2 * DAY : null, posedAt: now - (k * 6 + 2) * DAY };
  });
  const settled = n <= shown ? problems.filter((p) => p.status !== "open").length : Math.round(n * 0.22);
  return { count: n, open: n - settled, settled, problems, ideas };
}
export type SampleProblems = ReturnType<typeof sampleProblems>;

// ---------- seminars ----------

// `n` made-up seminars over the next two weeks (and a few already held): the count, and only the next `shown`.
export function sampleSeminars(n: number, now: number, shown: number) {
  guard();
  const r = rng(167);
  const found: Record<string, PublicationSummary> = {};
  const list = Array.from({ length: Math.min(n, shown) }, (_, k) => {
    const on = paper(23000 + k, now - (20 + k) * DAY);
    found[on.id] = on;
    const who = person(120 + k);
    const startsAt = k === 0 && n > 3 ? now - 10 * 60_000 : now + Math.round(((k + 0.6) / Math.min(n, shown)) * 13.5 * DAY + r() * 3_600_000);
    return { id: `demo-seminar-${k}`, paperId: on.id, hostId: who.id, hostName: who.name, title: k % 3 === 0 ? "" : `${pick(r, ["A reading of", "Questions on", "The proof of"])} the main result`, startsAt, minutes: pick(r, [30, 45, 60]), endedAt: null };
  });
  return { count: n, list, papers: found };
}
export type SampleSeminars = ReturnType<typeof sampleSeminars>;

// ---------- the gazette ----------

// A made-up week of `n` papers (and about as many ideas): the counts a day, and only the first `shown` of each
// as lines. `start` is the week's Monday.
export function sampleGazette(n: number, start: number, shown: number) {
  guard();
  const r = rng(173);
  const made = Array.from({ length: Math.min(n, shown) }, (_, k) => paper(25000 + k, start + Math.round(((k + 0.5) / Math.min(n, shown)) * 6.5 * DAY)));
  const said = Array.from({ length: Math.min(n, shown) }, (_, k) => idea(26000 + k, start + Math.round(((k + 0.3) / Math.min(n, shown)) * 6.5 * DAY), null, pick(r, FIELDS)));
  const perDay = n <= shown ? null : spread(n, 7, 179);
  const ideasPerDay = n <= shown ? null : spread(Math.round(n * 1.4), 7, 181);
  const days = Array.from({ length: 7 }, (_, d) => ({
    papers: perDay ? perDay[d] : made.filter((p) => Math.floor((p.publishedAt - start) / DAY) === d).length,
    ideas: ideasPerDay ? ideasPerDay[d] : said.filter((i) => Math.floor((i.createdAt - start) / DAY) === d).length,
  }));
  const ideasCount = n <= shown ? said.length : Math.round(n * 1.4);
  return { papers: made, ideas: said, totals: { papers: n, ideas: ideasCount }, days, lead: n === 0 ? "" : `${n.toLocaleString()} ${n === 1 ? "paper was" : "papers were"} published this week and ${ideasCount.toLocaleString()} ${ideasCount === 1 ? "idea" : "ideas"} posted.` };
}
export type SampleGazette = ReturnType<typeof sampleGazette>;

// ---------- one reading list, one journal ----------

// One made-up reading list of `n` papers (sixty at most, as a real list), a note on every third.
export function sampleList(n: number, now: number) {
  guard();
  const r = rng(191);
  const who = person(40);
  const made = Array.from({ length: Math.min(n, 60) }, (_, i) => paper(27000 + i, now - (i * 11 + 3) * DAY, r() < 0.6 ? { field: "Mathematics" } : {}));
  const notes: Record<string, string> = {};
  made.forEach((p, i) => i % 3 === 0 && (notes[p.id] = "Read the second section first: the definitions there are the ones the rest uses."));
  const list = { id: "demo-list", slug: "demo-list", title: "Where to start with fixed points", about: "For a first-year graduate student. By the end: the main theorem, and why the obvious proof fails.", ownerId: who.id, ownerName: who.name, createdAt: now - 40 * DAY, paperIds: made.map((p) => p.id), notes };
  return { list, papers: Object.fromEntries(made.map((p) => [p.id, p])) as Record<string, PublicationSummary> };
}
// One made-up journal on its issue number `n`: its latest issues, with a few papers in each.
export function sampleJournal(n: number, now: number) {
  guard();
  const r = rng(193);
  const who = person(80);
  const currentIssue = Math.max(1, n);
  const journal = { id: "demo-journal", slug: "demo-journal", name: "The Journal of Small Cases", about: "Short papers with one clear result. No surveys, and nothing that needs a second reading to find its claim.", field: "Mathematics", editorId: who.id, editorName: who.name, currentIssue, createdAt: now - Math.min(currentIssue, 400) * 30 * DAY };
  const found: Record<string, PublicationSummary> = {};
  const entries = Array.from({ length: Math.min(currentIssue, 12) }, (_, back) => currentIssue - back).flatMap((issue, back) =>
    Array.from({ length: n === 0 ? 0 : 1 + Math.floor(r() * 4) }, (_, k) => {
      const p = paper(28000 + back * 8 + k, now - (back * 30 + k * 3 + 2) * DAY, { field: "Mathematics" });
      found[p.id] = p;
      return { journalId: journal.id, paperId: p.id, status: "accepted" as const, issue, submittedBy: p.authorId, submittedAt: p.publishedAt, decidedAt: now - (back * 30 + k * 3) * DAY };
    }),
  );
  return { journal, entries, papers: found };
}

// A made-up paper's family (its \lineage page): `n` relatives, as many as fit three generations up and three down,
// six a row (lib/locus/lineage.ts draws no more); the rest counted in `more`, as the real tree counts them.
export function sampleFamily(n: number, now: number): import("@/lib/locus/lineage").FamilyTree {
  guard();
  const r = rng(211);
  type Kin = import("@/lib/locus/lineage").Kin;
  const kin = (i: number, at: number, asIdea: boolean): Kin => {
    const p = paper(31000 + i, at);
    return asIdea
      ? { key: `idea:demo-${i}`, kind: "idea", title: `${p.title.split(" ").slice(0, 4).join(" ")}, a thought`, by: p.authorName, field: p.field, date: at, href: "#", tag: "an idea" }
      : { key: `paper:${p.id}`, kind: "paper", title: p.title, by: p.authorName, field: p.field, date: at, href: "#", tag: "a paper" };
  };
  const self = kin(0, now - 200 * DAY, false);
  const shown = Math.min(n, 36);
  const up: Kin[][] = [[], [], []];
  const down: Kin[][] = [[], [], []];
  const lines: { from: string; to: string }[] = [];
  for (let i = 0; i < shown; i++) {
    const goingUp = i % 2 === 0;
    const rows = goingUp ? up : down;
    const g = Math.min(2, Math.floor(i / 12));
    if (rows[g].length >= 6) continue;
    const at = goingUp ? self.date - (g + 1) * (120 + r() * 200) * DAY : self.date + (g + 1) * (20 + r() * 50) * DAY;
    const k = kin(i + 1, Math.min(now, at), !goingUp && r() < 0.3);
    rows[g].push(k);
    const parent = g === 0 ? self : rows[g - 1][Math.floor(r() * rows[g - 1].length)] ?? self;
    lines.push(goingUp ? { from: k.key, to: parent.key } : { from: parent.key, to: k.key });
  }
  const placed = up.flat().length + down.flat().length;
  return { self, up: up.filter((row) => row.length), down: down.filter((row) => row.length), lines, more: Math.max(0, n - placed) };
}
