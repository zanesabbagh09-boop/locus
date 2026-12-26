// Discover with ?demo=<n>, in development only: the feed filled with n made-up papers (and ideas, votes and comments
// in proportion), to see the page as it would look on a busy site. Made in memory from a made-up site
// (lib/locus/demo.ts), most of it squeezed into the last seven weeks so that days have several papers; nothing is read from or
// written to the database. The page imports this file only behind a NODE_ENV check, so a production build leaves
// it out, and demoLocus refuses to run there anyway.
import { demoLocus } from "@/lib/locus/demo";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";
import type { Glyph } from "@/lib/dots/glyph";

const OPENINGS = [
  "We show that the bound $O(n \\log n)$ is sharp for every $n \\ge 3$, and give a short proof that avoids the usual compactness argument.",
  "A new proof of an old estimate. The main step replaces an induction on $k$ with a counting argument over $\\binom{n}{k}$ subsets.",
  "We study how the answer changes when the hypothesis is weakened from $f \\in C^2$ to $f$ Lipschitz, and find that it holds up to a factor of $\\sqrt{2}$.",
  "Three small cases are worked out by hand; together they suggest a conjecture for all $d$, which we test numerically up to $d = 40$.",
  "The construction is explicit. For each prime $p$ we give a family of size $p^2 + 1$ and show that no larger family exists.",
  "We collect what is known, fix two errors in the literature, and ask whether the constant $\\tfrac{1}{4}$ can be improved.",
];

export type DemoFeed = { publications: PublicationSummary[]; ideas: Idea[]; up: Record<string, number>; down: Record<string, number>; talk: Record<string, number>; glyphs: Record<string, Glyph> };

export function demoFeed(papersWanted: number, now: number): DemoFeed {
  const data = demoLocus(Math.min(400, papersWanted), now);
  // (the newest three quarters of its time in the last seven weeks; the rest runs back into last year)
  const [DAY, SPAN] = [86_400_000, 548];
  const squeeze = (at: number) => {
    const days = (now - at) / DAY;
    return now - DAY * (days < SPAN * 0.75 ? days / 8 : (SPAN * 0.75) / 8 + ((days - SPAN * 0.75) / (SPAN * 0.25)) * (SPAN - (SPAN * 0.75) / 8));
  };
  let seed = 99;
  const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const glyphs: Record<string, Glyph> = {};
  const publications = data.papers.map((p, i) => {
    // a made-up shape for each made-up paper: a few marks in each section
    glyphs[p.id] = {
      pages: 4 + Math.floor(r() * 26),
      rows: p.sections.map((title, s) => ({ title, marks: Array.from({ length: Math.floor(r() * (s === 0 ? 5 : 11)) }, () => "eeectf"[Math.floor(r() * (s === 0 ? 4 : 6))]).join("") })),
    };
    return { ...p, publishedAt: squeeze(p.publishedAt), updatedAt: squeeze(p.updatedAt), abstract: OPENINGS[i % OPENINGS.length] };
  });
  const ideas = data.ideas.slice(0, Math.round(publications.length * 0.5)).map((idea) => ({ ...idea, createdAt: squeeze(idea.createdAt) }));
  const up: Record<string, number> = {};
  const down: Record<string, number> = {};
  for (const [key, score] of Object.entries(data.votes)) {
    up[key] = score;
    down[key] = Math.floor(score * r() * 0.35);
  }
  return { publications, ideas, up, down, talk: data.talk, glyphs };
}
