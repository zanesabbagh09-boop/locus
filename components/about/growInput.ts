import type { WorldInput } from "@/lib/locus/world";

// What the about page's locus has done at `papers` papers (components/about/Grow.tsx): made up, kept in memory,
// the same on every visit. The three knobs (upvotes, followers, builds) follow the papers until someone moves one;
// the rest always do. Plain arithmetic, so the readout beside the scene needs none of the plant's code.

export const MOST = 250; // the scrubber's end: two trees on the horizon
export type KnobKey = "upvotes" | "followers" | "builds";
export type Knobs = Record<KnobKey, number>;
export const KNOBS: { key: KnobKey; label: string; max: number }[] = [
  { key: "upvotes", label: "\\upvotes", max: 1000 },
  { key: "followers", label: "\\followers", max: 400 },
  { key: "builds", label: "\\builds", max: 400 },
];

// The knobs, following the papers: three upvotes a paper, a follower a paper (and a dozen from the start), a build a paper.
export function knobsAt(papers: number): Knobs {
  const p = Math.max(0, Math.floor(papers));
  return { upvotes: 3 * p, followers: p ? 12 + p : 0, builds: p };
}

export function inputAt(papers: number, knobs: Knobs): WorldInput {
  const p = Math.max(0, Math.floor(papers));
  const ideas = p ? Math.max(3, Math.round(p / 6)) : 0;
  return {
    papers: p,
    words: p ? 2_000 + 1_500 * p : 0,
    drafted: p > 0,
    upvotes: knobs.upvotes,
    builds: knobs.builds,
    followers: knobs.followers,
    ideas,
    listed: Math.round(p / 4),
    streak: p ? 5 : 0,
    notesLeft: p ? 3 : 0,
    ideaUpvotes: 2 * ideas,
    daysWritten: p ? 9 : 0,
    dormant: false,
  };
}
