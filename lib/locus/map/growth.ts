// How a subject grows in someone's world. One rule, and it can be said out loud: every paper draws a line. Pure.
import { MOST_LINES } from "./curves.ts";
import { clamp } from "./space.ts";

export type Growth = {
  score: number; // a paper is 1, an idea half of one, a draft nothing
  lines: number; // how many lines of its curve are drawn
  size: number; // how big it is next to a subject with one paper: 1 … 2.5
  faint: boolean; // nothing published in it but ideas, or drafts only you see: one line, half its dots
};
const FULL = 30; // papers, for a subject as big as one gets

export function growthOf({ papers, ideas, drafts }: { papers: number; ideas: number; drafts: number }): Growth {
  const score = papers + ideas / 2;
  const size = 1 + 1.5 * clamp(Math.log(Math.max(1, score)) / Math.log(FULL));
  if (papers > 0) return { score, lines: Math.min(MOST_LINES, papers), size, faint: false };
  return { score, lines: ideas + drafts > 0 ? 1 : 0, size, faint: true };
}

// The line a paper drew: the n-th of its subject's, in the order they were written. (Past the last line there is, they
// go round again: the subject only gets bigger.)
export const lineOf = (n: number) => n % MOST_LINES;
