import { arxivId } from "@/lib/arxiv/source";
import { bibAuthors, bibPlain, parseBibtex, type BibEntry } from "@/lib/references/bibtex";

// The \references box takes anything that names a source: BibTeX, a DOI, a link, a title. This says which it is, and
// turns what the DOI registries send back into an entry LaTeX can print (their BibTeX has bare &s, HTML in titles, and
// keys like Kucsko_2013 or whole addresses).

export type Asked = { kind: "bibtex" } | { kind: "doi"; doi: string } | { kind: "locus"; slug: string } | { kind: "link" } | { kind: "title"; title: string } | { kind: "nothing" };

export function whatIs(text: string): Asked {
  const t = text.trim();
  if (!t) return { kind: "nothing" };
  if (/@\s*[a-zA-Z]+\s*[{(]/.test(t)) return { kind: "bibtex" };
  let plain = t;
  try {
    plain = decodeURIComponent(t);
  } catch {}
  const doi = /10\.\d{4,9}\/[^\s"<>?#]+/.exec(plain)?.[0].replace(/[.,;)\]]+$/, "").replace(/\/(full|pdf|abstract|epdf|html)$/i, "");
  if (doi) return { kind: "doi", doi };
  const link = /^https?:\/\/|^www\.|^[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(t);
  const arxiv = /arxiv/i.test(t) || /^\d{4}\.\d{4,5}(v\d+)?$/.test(t) ? arxivId(t) : null;
  if (arxiv) return { kind: "doi", doi: `10.48550/arXiv.${arxiv.replace(/v\d+$/, "")}` };
  const locus = /\/p\/([a-z0-9-]+)/i.exec(t);
  if (link && locus) return { kind: "locus", slug: locus[1] };
  if (link) return { kind: "link" };
  return { kind: "title", title: t.replace(/\s+/g, " ").slice(0, 300) };
}

const KEEP = ["author", "editor", "title", "journal", "booktitle", "edition", "volume", "number", "pages", "publisher", "school", "institution", "year", "howpublished", "note", "doi"];
const NOT_WORDS = /\$\\less\$\s*\/?\s*[a-z]+\s*\$\\greater\$|<\/?[a-z][^<>]*>/gi; // <i>…</i>, as sent or as BibTeX

function forTex(value: string): string {
  return value
    .replace(NOT_WORDS, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .split(/(\$[^$]*\$)/)
    .map((part, i) => (i % 2 ? part : part.replace(/\\?([&%#_])/g, "\\$1").replace(/\$/g, "\\$")))
    .join("")
    .replace(/[\u2010-\u2015]/g, (c) => (c === "\u2010" || c === "\u2011" ? "-" : "--"))
    .replace(/\s+/g, " ")
    .trim();
}

// euler1740summis: last name, year, first real word of the title.
export function keyFor(e: BibEntry, taken: readonly string[]): string {
  const letters = (s: string) => bibPlain(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss").replace(/ø/g, "o").replace(/ł/g, "l").replace(/æ/g, "ae");
  const who = letters(bibAuthors({ ...e, fields: { author: (e.fields.author || e.fields.editor || "").split(/\s+and\s+/i)[0] } })).replace(/[^a-z]/g, "") || "anon";
  const word = letters(e.fields.title ?? "").split(/[^a-z]+/).find((w) => w.length > 3 && !["with", "from", "that", "this", "into"].includes(w)) ?? "";
  const key = `${who}${/\d{4}/.exec(e.fields.year ?? "")?.[0] ?? ""}${word}`;
  let out = key;
  for (let n = 2; taken.some((t) => t.toLowerCase() === out.toLowerCase()); n++) out = `${key}${n}`;
  return out;
}

export const writeEntry = (e: Pick<BibEntry, "key" | "type" | "fields">) => `@${e.type}{${e.key},\n${Object.entries(e.fields).map(([name, value]) => `  ${name} = {${value}}`).join(",\n")}\n}`;

// What a registry sent, tidied. null: nothing in it to cite.
export function tidyEntry(raw: string, taken: readonly string[] = []): string | null {
  const e = parseBibtex(raw.trim()).entries[0];
  if (!e?.fields.title) return null;
  const fields: Record<string, string> = {};
  for (const name of KEEP) if (e.fields[name]) fields[name] = name === "doi" ? e.fields.doi : forTex(e.fields[name]);
  const arxiv = /^10\.48550\/arxiv\.(.+)$/i.exec(fields.doi ?? "")?.[1];
  if (arxiv) {
    fields.howpublished = `arXiv:${arxiv}`; // (a plain style prints this, and no publisher)
    delete fields.publisher;
  }
  const tidy = { ...e, fields };
  return writeEntry({ key: keyFor(tidy, taken), type: e.type, fields });
}

// The list with more in it. What's there already (the same key, DOI or title) isn't added twice.
export function addEntries(references: string, more: string): { text: string; added: string[]; had: string[] } {
  const now = parseBibtex(references).entries;
  const same = (a: BibEntry, b: BibEntry) => {
    const plain = (e: BibEntry) => bibPlain(e.fields.title ?? "").toLowerCase();
    return (!!a.fields.doi && a.fields.doi.toLowerCase() === b.fields.doi?.toLowerCase()) || (plain(a) !== "" && plain(a) === plain(b) && a.fields.year === b.fields.year);
  };
  const added: string[] = [];
  const had: string[] = [];
  const pieces: string[] = [];
  for (const e of parseBibtex(more).entries) {
    const there = now.find((o) => o.key.toLowerCase() === e.key.toLowerCase() || same(o, e));
    if (there) had.push(there.key);
    else {
      added.push(e.key);
      pieces.push(more.slice(e.start, e.end));
    }
  }
  const strings = [...more.matchAll(/@(?:string|preamble)\s*\{[^\n]*\}/gi)].map((m) => m[0]).filter((s) => !references.includes(s));
  const text = [references.trim(), ...(added.length ? strings : []), ...pieces].filter(Boolean).join("\n\n");
  return { text: added.length ? `${text}\n` : references, added, had };
}

export function withoutEntry(references: string, e: BibEntry): string {
  return `${references.slice(0, e.start).trimEnd()}\n\n${references.slice(e.end).trimStart()}`.trim() + (references.trim() ? "\n" : "");
}
