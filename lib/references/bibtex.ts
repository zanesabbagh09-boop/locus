// The paper's references, kept as BibTeX (what every journal, Google Scholar and Zotero export).
// The compiler runs real BibTeX on it; this only reads the entries so the editor can list them, offer their
// keys after \cite{, and say which citations in the paper have nothing behind them.

export type BibEntry = { key: string; type: string; fields: Record<string, string>; line: number; start: number; end: number }; // start, end: where it is in the text
export type Bib = { entries: BibEntry[]; problems: string[] };

export const BIB_FILE = "refs"; // \bibliography{refs}: the file the references are handed to the compiler as

// A value: {…} (braces matched), "…", a bare word or number, pieces joined with #.
function readValue(text: string, at: number): { value: string; end: number } | null {
  let value = "";
  let i = at;
  for (;;) {
    while (/\s/.test(text[i] ?? "")) i++;
    const c = text[i];
    if (c === "{") {
      let depth = 1;
      const start = ++i;
      for (; i < text.length && depth > 0; i++) {
        if (text[i] === "\\") i++;
        else if (text[i] === "{") depth++;
        else if (text[i] === "}") depth--;
      }
      if (depth) return null;
      value += text.slice(start, i - 1);
    } else if (c === '"') {
      const start = ++i;
      let depth = 0;
      for (; i < text.length && (text[i] !== '"' || depth > 0); i++) {
        if (text[i] === "\\") i++;
        else if (text[i] === "{") depth++;
        else if (text[i] === "}") depth--;
      }
      if (i >= text.length) return null;
      value += text.slice(start, i++);
    } else {
      const m = /^[A-Za-z0-9_.:+-]+/.exec(text.slice(i));
      if (!m) return null;
      value += m[0];
      i += m[0].length;
    }
    while (/\s/.test(text[i] ?? "")) i++;
    if (text[i] !== "#") return { value, end: i };
    i++;
  }
}

export function parseBibtex(text: string): Bib {
  const entries: BibEntry[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  const lineAt = (i: number) => text.slice(0, i).split("\n").length;
  const head = /@([a-zA-Z]+)\s*[{(]\s*/g;
  for (let m = head.exec(text); m; m = head.exec(text)) {
    const type = m[1].toLowerCase();
    if (type === "comment" || type === "preamble" || type === "string") continue;
    const line = lineAt(m.index);
    let i = m.index + m[0].length;
    const key = /^[^\s,{}()"=#%]+/.exec(text.slice(i))?.[0];
    if (!key) {
      problems.push(`line ${line}: this @${type} has no key (the name you cite it by, right after the brace).`);
      continue;
    }
    i += key.length;
    const fields: Record<string, string> = {};
    let broken = false;
    for (;;) {
      while (/[\s,]/.test(text[i] ?? "")) i++;
      if (i >= text.length || text[i] === "}" || text[i] === ")") break;
      const name = /^[A-Za-z][A-Za-z0-9_-]*/.exec(text.slice(i))?.[0];
      if (!name) {
        broken = true;
        break;
      }
      i += name.length;
      while (/\s/.test(text[i] ?? "")) i++;
      if (text[i] !== "=") {
        broken = true;
        break;
      }
      const read = readValue(text, i + 1);
      if (!read) {
        broken = true;
        break;
      }
      fields[name.toLowerCase()] = read.value.replace(/\s+/g, " ").trim();
      i = read.end;
    }
    if (broken || i >= text.length) {
      problems.push(`line ${line}: ${key} isn't finished: a brace or a quote is left open, or a field has no "=".`);
      continue;
    }
    head.lastIndex = i + 1;
    if (seen.has(key.toLowerCase())) {
      problems.push(`line ${line}: ${key} is here twice. BibTeX needs every key to be different.`);
      continue;
    }
    seen.add(key.toLowerCase());
    entries.push({ key, type, fields, line, start: m.index, end: i + 1 });
  }
  if (text.trim() && entries.length === 0 && problems.length === 0) problems.push("No entries found. A reference starts with @article{key, … or @book{key, …");
  return { entries, problems };
}

// What BibTeX is handed: the text as written, or, while an entry is half-typed or doubled, only the entries
// that are whole (so the paper keeps compiling while you paste and fix).
export function bibForCompile(text: string): string {
  const { entries, problems } = parseBibtex(text);
  if (problems.length === 0) return text;
  return entries.map((e) => `@${e.type}{${e.key},\n${Object.entries(e.fields).map(([name, value]) => `  ${name} = {${value}}`).join(",\n")}\n}`).join("\n\n");
}

const LETTERS: Record<string, string> = { ss: "ß", ae: "æ", AE: "Æ", oe: "œ", OE: "Œ", o: "ø", O: "Ø", l: "ł", L: "Ł", aa: "å", AA: "Å" };
// Braces and the commonest accents out, for reading in a list (the PDF is set by BibTeX itself).
export const bibPlain = (value: string) =>
  value
    .replace(/\\&/g, "&")
    .replace(/\\href\s*\{[^{}]*\}\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\(?:url|path)\s*\{(?:https?:\/\/)?([^{}]*)\}/g, "$1")
    .replace(/\\(?:['"`^~=.]\s*|[uvHckbrd](?![A-Za-z])\s*)\{?\\?([A-Za-z])\}?/g, "$1") // (\u is an accent, \url isn't)
    .replace(/\\(ss|ae|AE|oe|OE|o|O|l|L|aa|AA)(?![A-Za-z])\s*/g, (_, c: string) => LETTERS[c])
    .replace(/\\[A-Za-z]+\s*/g, "") // any other command: its words
    .replace(/[{}]/g, "")
    .replace(/~/g, " ")
    .replace(/--/g, "–")
    .replace(/\s+/g, " ")
    .trim();

// "Lin, Lee and Rivera" from "Lin, Ada and Lee, Jordan and Rivera, Sam"; "Lin et al." past three.
export function bibAuthors(entry: BibEntry): string {
  const raw = entry.fields.author || entry.fields.editor || "";
  const names = raw
    .split(/\s+and\s+/i)
    .map((n) => bibPlain(n.includes(",") ? n.split(",")[0] : (n.trim().split(/\s+/).pop() ?? "")))
    .filter(Boolean);
  if (names.length === 0) return "";
  if (names.length > 3) return `${names[0]} et al.`;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// Every key the paper cites: \cite{a,b}, \citep[p. 3]{c}, \nocite{d}… in the order they first appear.
export function citedKeys(source: string): string[] {
  const out: string[] = [];
  const text = source.replace(/(^|[^\\])%.*$/gm, "$1");
  for (const m of text.matchAll(/\\(?:[a-zA-Z]*cite[a-zA-Z]*\*?)\s*(?:\[[^\]]*\]\s*)*\{([^}]*)\}/g)) {
    for (const key of m[1].split(",").map((k) => k.trim())) if (key && key !== "*" && !out.includes(key)) out.push(key);
  }
  return out;
}

// Does the source place the reference list itself (so the editor shouldn't add one at the end)?
export const placesBibliography = (source: string) => /\\bibliography\s*\{|\\printbibliography|\\begin\s*\{thebibliography\}/.test(source.replace(/(^|[^\\])%.*$/gm, "$1"));
export const namesBibStyle = (source: string) => /\\bibliographystyle\s*\{/.test(source.replace(/(^|[^\\])%.*$/gm, "$1"));

// The lines added to the compile wrapper so the references work without the author writing any plumbing:
// a style when the source names none, the list at the end of the paper when the source doesn't place it, and \url.
export function bibliographyHooks(source: string, references: string): string {
  if (!references.trim()) return "";
  const hooks: string[] = [];
  const places = placesBibliography(source);
  if (!namesBibStyle(source) && !/\\printbibliography|\\begin\s*\{thebibliography\}/.test(source)) hooks.push("\\AddToHook{begindocument/end}{\\bibliographystyle{plain}}");
  if (!places && citedKeys(source).length > 0) hooks.push(`\\AddToHook{enddocument}{\\bibliography{${BIB_FILE}}}`);
  // An address in the references is written \url{…} (every citation copied from here is), which LaTeX doesn't know by itself.
  if (/\\url\b/.test(references) && !/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\b(?:url|hyperref|xurl)\b[^}]*\}/.test(source)) hooks.push("\\AddToHook{begindocument/before}{\\RequirePackage{url}}");
  return hooks.length ? hooks.join("\n") + "\n" : "";
}

// The project with those lines in its wrapper. They're part of what the engine tells one paper's leftovers from
// another's by (the key on the wrapper's first line: lib/design/buildCompileInput.ts): a reference list kept from a
// compile that had \url would stop the next one that doesn't.
export function withBibliography(main: string, source: string, references: string): string {
  const hooks = bibliographyHooks(source, references);
  if (!hooks) return main;
  return main.replace("% aux cache key ", () => `% aux cache key ${hooks.length}-`).replace("\\input{source.tex}", () => `${hooks}\\input{source.tex}`);
}
