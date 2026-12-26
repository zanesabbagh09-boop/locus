import { texToPlain } from "@/lib/tex/plain";
import { texFromText } from "@/lib/tex/plainText";

// Ready-to-paste citations for a paper on locus.
export type Citable = { title: string; authorName: string; publishedAt: number; slug: string; number?: number | null }; // number: "locus, no. 143"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const url = (c: Citable, origin: string) => `${origin}/p/${c.slug}`;
// The day it came out, in UTC like every date on the site (lib/date.ts), so a citation doesn't depend on who copies it.
const dateOf = (c: Citable) => {
  const d = new Date(c.publishedAt);
  return { year: d.getUTCFullYear(), month: MONTHS[d.getUTCMonth()], day: d.getUTCDate() };
};

// "Ada Lovelace and Charles Babbage" → two people. A comma parts people only when there's a full name on each side.
function people(names: string): string[] {
  const list = names.trim().split(/\s+(?:and|&)\s+|\s*;\s*/i).flatMap((part) => {
    const by = part.split(/\s*,\s*/).filter(Boolean);
    return by.length > 1 && by.every((n) => n.includes(" ")) ? by : [part.replace(/,\s*$/, "")];
  });
  const found = list.map((n) => n.trim()).filter(Boolean);
  return found.length ? found : ["Anonymous"];
}

// "Maria van der Berg" → van der Berg, M.  "Jean-Pierre Serre" → Serre, J.-P.  One name, or one already turned round, stays.
function surnameFirst(name: string): string {
  if (name.includes(",")) return name;
  const words = name.split(/\s+/);
  const suffix = words.length > 2 && /^(jr|sr|ii|iii|iv)\.?$/i.test(words.at(-1)!) ? words.pop()! : "";
  if (words.length < 2) return name;
  let from = words.length - 1;
  while (from > 1 && /^\p{Ll}/u.test(words[from - 1])) from--; // van, der, de la
  const initials = words.slice(0, from).map((w) => w.split("-").filter(Boolean).map((part) => `${[...part][0].toUpperCase()}.`).join("-"));
  return `${words.slice(from).join(" ")}, ${initials.join(" ")}${suffix ? `, ${suffix}` : ""}`;
}

// sabbagh2026quantum: last name + year + first real word of the title, lowercase letters only.
export function citeKey(c: Citable) {
  const letters = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const last = letters(people(c.authorName)[0].split(",")[0].split(/\s+/).pop() ?? "").replace(/[^a-z]/g, "") || "anon";
  const word =
    letters(c.title.replace(/\\[a-zA-Z]+/g, " ")) // LaTeX commands in a title aren't words
      .split(/[^a-z]+/)
      .find((w) => w.length > 3 && !["with", "from", "that", "this", "into"].includes(w)) ?? "paper";
  return `${last}${dateOf(c).year}${word}`;
}

export function bibtex(c: Citable, origin: string) {
  const { year, month } = dateOf(c);
  return [
    `@misc{${citeKey(c)},`,
    `  author = {${people(c.authorName).map(texFromText).join(" and ")}},`,
    `  title = {${texFromText(c.title.trim())}},`,
    `  year = {${year}},`,
    `  month = ${month.slice(0, 3).toLowerCase()},`,
    `  howpublished = {\\url{${url(c, origin)}}},`,
    `  url = {${url(c, origin)}},`,
    ...(c.number ? [`  number = {${c.number}},`] : []),
    `  note = {${c.number ? `locus, no. ${c.number}` : "Published on locus"}}`,
    `}`,
  ].join("\n");
}

const onLocus = (c: Citable) => `locus${c.number ? `, no. ${c.number}` : ""}`;
const plainTitle = (c: Citable) => texToPlain(c.title).trim() || "Untitled";

// APA 7 for a web document: Lovelace, A. (2026, November 28). Title. locus. URL
export function apa(c: Citable, origin: string) {
  const { year, month, day } = dateOf(c);
  const names = people(c.authorName).map(surnameFirst);
  const by = names.length < 2 ? names[0] : `${names.slice(0, -1).join(", ")}, & ${names.at(-1)}`;
  const title = plainTitle(c);
  return `${by}${by.endsWith(".") ? "" : "."} (${year}, ${month} ${day}). ${title}${/[.?!]$/.test(title) ? "" : "."} ${onLocus(c)}. ${url(c, origin)}`;
}

// In words, for an email or a footnote: Ada Lovelace, “Title”, locus, 28 November 2026, URL
export function plainCitation(c: Citable, origin: string) {
  const { year, month, day } = dateOf(c);
  return `${people(c.authorName).join(" and ")}, “${plainTitle(c)}”, ${onLocus(c)}, ${day} ${month} ${year}, ${url(c, origin)}`;
}
