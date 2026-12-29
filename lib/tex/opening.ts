import { abstractFrom, excerptFrom } from "./abstract";

// What a paper says to make you want to read it, for Discover: its abstract, whole, or without one the start of its own
// words. Always the writer's own; nothing is written for them.

const STARTER = /Begin writing your article here\.?/g; // (a paper published with the starter's words still in it)

// The abstract without its pointers into the paper: "(Section 3)" means nothing out here.
export function openingOf(source: string, stored = ""): string {
  const text = stored.trim() || abstractFrom(source) || excerptFrom(source, 700);
  return text
    .replace(/\s*\((?:see\s+)?(?:Proposition|Theorem|Lemma|Corollary|Definition|Section|Figure|Table|Equation|Appendix|Model)s?\b[^()]{0,80}\)/gi, "")
    .replace(STARTER, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Its sentences, never split inside math or after "e.g."
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let math = false;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "$" && text[i - 1] !== "\\") math = !math;
    if (math || !/[.?!]/.test(text[i]) || !/^\s+["“`\\$A-Z0-9]/.test(text.slice(i + 1, i + 4))) continue;
    if (/\b(?:e\.g|i\.e|cf|vs|et al|Dr|Mr|Mrs|Prof|St|Fig|Eq|Sec|Thm|[A-Z])$/.test(text.slice(Math.max(0, i - 8), i))) continue;
    out.push(text.slice(from, i + 1).trim());
    from = i + 1;
  }
  const last = text.slice(from).trim();
  return last ? [...out, last] : out;
}

export const HOOK_MAX = 160;
// The line its writer chose to be met with, as it's stored: one line of plain words, or nothing.
export const hookText = (raw: unknown): string => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, HOOK_MAX).trim() : "");

// Sentences of the paper's own to choose that line from, the likeliest first: short, with a number, a comparison or a
// question in them, and about the world, not about the paper.
export function hooksOf(text: string, most = 3): string[] {
  return sentencesOf(text)
    .map((s) => s.replace(/\\([%&#_])/g, "$1"))
    .filter((s) => s.length >= 25 && s.length <= HOOK_MAX && /[.?!]$/.test(s) && !/[$\\]/.test(s))
    .map((s, i) => {
      let score = s.length <= 110 ? 2 : 0;
      if (/\d/.test(s.replace(/\b1[5-9]\d\d\b|\b20\d\d\b/g, ""))) score += 2;
      if (/\b(?:than|never|only|nobody|no one|most|least|into|without|instead|not)\b/i.test(s)) score += 2;
      if (/\?$/.test(s)) score += 3;
      if (/\byour?\b/i.test(s)) score += 1;
      if (/\b(?:we|paper|section|model|results?|proposition|theorem|literature|article)\b/i.test(s)) score -= 4;
      return { s, i, score };
    })
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, most)
    .map((x) => x.s);
}
