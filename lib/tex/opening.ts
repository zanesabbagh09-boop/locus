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
