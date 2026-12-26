// A made-up site, in development only: n papers (and the theorems in them, the people behind them and their ideas, in
// proportion), to see how Discover looks as the site grows (/?demo=<n>: lib/dots/demoFeed.ts). Made here, in memory,
// from a fixed seed (the same n makes the same site every time); nothing is read from or written to the database. It's
// only imported behind a NODE_ENV check, so a production build doesn't contain it, and demoLocus refuses to run there
// anyway.
import { FIELDS } from "@/lib/fields";
import type { Fragment } from "@/lib/publications/fragments";
import type { LocusData } from "./data";

// How the papers fall across the fields: mostly mathematics and computer science, little philosophy.
const SHARE: Record<(typeof FIELDS)[number], number> = {
  Mathematics: 0.25,
  "Computer Science": 0.22,
  Physics: 0.15,
  Economics: 0.1,
  Biology: 0.1,
  Psychology: 0.08,
  Other: 0.06,
  Philosophy: 0.04,
};
// How much of each field is statements (theorems, lemmas…), per paper on average.
const PROVES: Record<(typeof FIELDS)[number], number> = { Mathematics: 1.6, "Computer Science": 0.9, Physics: 0.7, Economics: 0.6, Biology: 0.1, Psychology: 0.1, Philosophy: 0.3, Other: 0.2 };

const FIRST = ["Ada", "Ben", "Chiara", "Dmitri", "Esi", "Farah", "Gil", "Hana", "Ivo", "Jun", "Kofi", "Lena", "Mateo", "Noor", "Oren", "Priya", "Quinn", "Rosa", "Sven", "Tomás", "Uma", "Vera", "Wen", "Ximena", "Yusuf", "Zoe"];
const LAST = ["Abara", "Brandt", "Castillo", "Dahl", "Eze", "Fontaine", "Gupta", "Haddad", "Ito", "Jansen", "Kowalski", "Lindqvist", "Moreau", "Nakamura", "Okafor", "Petrov", "Quispe", "Rossi", "Sato", "Tanaka", "Ueda", "Varga", "Weiss", "Xu", "Yilmaz", "Zielinski"];
const TOPIC: Record<(typeof FIELDS)[number], string[]> = {
  Mathematics: ["prime gaps", "elliptic curves", "random graphs", "Ricci flow", "modular forms", "knot invariants", "sphere packings", "ergodic averages"],
  "Computer Science": ["sorting networks", "proof assistants", "cache-oblivious trees", "type inference", "graph sparsifiers", "consensus protocols", "learned indexes"],
  Physics: ["spin glasses", "dark matter halos", "topological insulators", "quantum walks", "turbulent plumes", "neutrino mixing"],
  Economics: ["matching markets", "auction design", "price stickiness", "labor search", "network trade"],
  Biology: ["gene regulatory networks", "protein folding", "coral bleaching", "cell polarity", "microbiome drift"],
  Psychology: ["working memory", "moral judgement", "habit formation", "visual attention"],
  Philosophy: ["vagueness", "free will", "the problem of induction", "modal realism"],
  Other: ["map projections", "urban heat", "chess endgames", "bell ringing"],
};
const SHAPE = ["On", "A note on", "Bounds for", "The geometry of", "Small cases of", "A new look at", "Counting", "Limits of", "Toward", "Remarks on"];
const SECTIONS = ["Introduction", "Preliminaries", "Main result", "Proof", "Examples", "Experiments", "Related work", "Open questions", "Conclusion"];
const ENVS = ["Theorem", "Lemma", "Proposition", "Corollary"];
const SAYS = ["Every finite $G$ admits such a decomposition.", "For all $n \\ge 3$, the bound is sharp.", "The map $f$ is injective on $U$.", "If $x_n \\to x$ then $\\phi(x_n) \\to \\phi(x)$.", "There are infinitely many such $p$.", "The sum $\\sum_k a_k$ converges."];
const WONDERS = ["what happens when the graph is directed?", "is the constant optimal?", "does this hold in every dimension?", "can the proof be made constructive?", "is there a faster algorithm?"];
const NOTES = ["a different angle on", "this reminds me of", "a small extension of", "a counterexample idea for", "a cleaner proof of"];

const DAY = 86_400_000;
const SPAN = 548 * DAY; // the last 18 months

export function demoLocus(papersWanted: number, now: number): Pick<LocusData, "papers" | "ideas" | "votes" | "talk"> {
  if (process.env.NODE_ENV === "production") throw new Error("the made-up site is for development only");
  const n = Math.max(1, Math.round(papersWanted));
  let seed = 20261210 ^ n;
  const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  // Most days are recent: the site grows, so its last months are busier than its first.
  const date = () => now - SPAN * (1 - Math.sqrt(r()));
  // A few people make a lot; most make one or two things (a Zipf-like spread).
  const people = Array.from({ length: Math.max(6, Math.round(n * 0.18)) }, (_, i) => ({ id: `demo-person-${i}`, name: `${pick(FIRST)} ${pick(LAST)}` }));
  const someone = () => people[Math.floor(people.length * r() ** 2.4)];
  const fieldWeights = Object.entries(SHARE) as [(typeof FIELDS)[number], number][];
  const field = () => {
    let x = r();
    for (const [f, w] of fieldWeights) if ((x -= w) <= 0) return f;
    return "Other" as const;
  };
  const count = (mean: number) => Math.floor(mean + r()); // a whole number averaging `mean`
  const popular = () => Math.floor(40 * r() ** 6); // most things get a vote or none; a few get dozens

  const papers: LocusData["papers"] = [];
  const votes: LocusData["votes"] = {};
  const talk: LocusData["talk"] = {};
  for (let i = 0; i < n; i++) {
    const f = field();
    const who = someone();
    const at = date();
    const fragments: Fragment[] = [];
    for (let k = 0, m = Math.min(3, count(PROVES[f])); k < m; k++) fragments.push({ kind: "theorem", env: pick(ENVS), title: "", tex: pick(SAYS) });
    const id = `demo-paper-${i}`;
    papers.push({
      id,
      slug: `demo-${i}`,
      authorId: who.id,
      authorName: who.name,
      title: `${pick(SHAPE)} ${pick(TOPIC[f])}`,
      abstract: "",
      field: f,
      publishedAt: at,
      updatedAt: at,
      pdfUrl: "",
      sections: SECTIONS.slice(0, 3 + Math.floor(r() * 5)),
      featuredGraph: null,
      excerpt: "",
      coverUrl: null,
      fragments,
      photos: [],
    });
    votes[`paper:${id}`] = popular();
    talk[`paper:${id}`] = Math.floor(popular() / 2);
  }
  papers.sort((a, b) => a.publishedAt - b.publishedAt);

  // Ideas: some build on a paper (posted after it), some are questions.
  const ideas: LocusData["ideas"] = [];
  for (let i = 0, m = Math.round(n * 0.8); i < m; i++) {
    const on = r() < 0.45 ? pick(papers) : null;
    const who = someone();
    const asks = r() < 0.18;
    const at = on ? Math.min(now, on.publishedAt + r() * 60 * DAY) : date();
    const f = on ? on.field : field();
    const id = `demo-idea-${i}`;
    ideas.push({ id, authorId: who.id, authorName: who.name, field: f, body: asks ? `${pick(TOPIC[f as (typeof FIELDS)[number]])}: ${pick(WONDERS)}` : `${pick(NOTES)} ${pick(TOPIC[f as (typeof FIELDS)[number]])}.`, createdAt: at, buildsOn: on?.id ?? null });
    votes[`idea:${id}`] = popular();
  }

  return { papers, ideas, votes, talk };
}
