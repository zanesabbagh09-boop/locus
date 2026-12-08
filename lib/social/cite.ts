// Ready-to-paste citations for a paper on locus.
export type Citable = { title: string; authorName: string; publishedAt: number; slug: string; number?: number | null }; // number: "locus, no. 143"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const url = (c: Citable, origin: string) => `${origin}/p/${c.slug}`;
const bibEscape = (s: string) => s.replace(/([&%#_])/g, "\\$1"); // characters that break BibTeX/LaTeX in text

// sabbagh2026quantum: last name + year + first real word of the title, lowercase letters only.
export function citeKey(c: Citable) {
  const last = (c.authorName.trim().split(/\s+/).pop() ?? "anon").toLowerCase().replace(/[^a-z]/g, "") || "anon";
  const word = c.title
    .replace(/\\[a-zA-Z]+/g, " ") // LaTeX commands in a title aren't words
    .toLowerCase()
    .split(/[^a-z]+/).find((w) => w.length > 3 && !["with", "from", "that", "this", "into"].includes(w)) ?? "paper";
  return `${last}${new Date(c.publishedAt).getFullYear()}${word}`;
}

export function bibtex(c: Citable, origin: string) {
  return [
    `@misc{${citeKey(c)},`,
    `  author = {${bibEscape(c.authorName.trim() || "Anonymous")}},`,
    `  title = {${bibEscape(c.title.trim())}},`,
    `  year = {${new Date(c.publishedAt).getFullYear()}},`,
    `  howpublished = {\\url{${url(c, origin)}}},`,
    ...(c.number ? [`  number = {${c.number}},`] : []),
    `  note = {${c.number ? `locus, no. ${c.number}` : "Published on locus"}}`,
    `}`,
  ].join("\n");
}

// APA 7 for a web document: Author. (2026, November 28). Title. locus. URL
export function apa(c: Citable, origin: string) {
  const d = new Date(c.publishedAt);
  return `${c.authorName.trim() || "Anonymous"}. (${d.getFullYear()}, ${MONTHS[d.getMonth()]} ${d.getDate()}). ${c.title.trim()}. locus${c.number ? `, no. ${c.number}` : ""}. ${url(c, origin)}`;
}
