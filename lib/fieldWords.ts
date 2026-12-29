import { FIELDS } from "@/lib/fields";

// The fields somebody names in what they're writing: "biology", and the ways it's said ("biological", "maths", "CS").
// ("Other" isn't one: it's a word like any other.)
const SAID: Partial<Record<(typeof FIELDS)[number], string>> = {
  Mathematics: "mathematics|mathematical(?:ly)?|mathematicians?|maths?",
  Physics: "physics|physicists?",
  "Computer Science": "computer[ -]scien(?:ce|tists?)|cs",
  Economics: "economics|economists?|econ",
  Biology: "biology|biological(?:ly)?|biologists?",
  Psychology: "psychology|psychological(?:ly)?|psychologists?",
  Philosophy: "philosophy|philosophical(?:ly)?|philosophers?",
};
const KNOWN = Object.entries(SAID);
const ANY = new RegExp(`(?<![\\p{L}\\p{N}\\\\])(?:${KNOWN.map(([, words]) => `(${words})`).join("|")})(?![\\p{L}\\p{N}])`, "giu");

export type Said = { from: number; to: number; field: string };
export const fieldsSaid = (text: string): Said[] =>
  [...text.matchAll(ANY)].map((m) => ({ from: m.index, to: m.index + m[0].length, field: KNOWN[m.slice(1).findIndex((g) => g !== undefined)][0] }));
