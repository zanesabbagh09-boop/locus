import { braced, readable, uncomment } from "../tex/source";

// A paper's glyph: its fingerprint as dots (components/dots/DotGlyph.tsx). One row for each section in reading
// order; in a row, one mark for each theorem, display equation, figure and citation in that section, in the order
// they come. It's read straight from the LaTeX, so the same paper always draws the same glyph.

export type Mark = "t" | "e" | "f" | "c"; // theorem-like statement, display equation, figure, citation
export type GlyphRow = { title: string; marks: string; no?: string }; // marks: a string of Mark letters, in order; no: the section's number as LaTeX prints it ("" for a \section*), when the LaTeX was read
export type Glyph = { rows: GlyphRow[]; pages: number | null }; // pages: the PDF's page count, when it's known

export const MARK_NAME: Record<Mark, string> = { t: "statement", e: "equation", f: "figure", c: "citation" };
const MAX_ROWS = 24;
const MAX_MARKS = 160;

// The usual theorem-like environments (lib/publications/extractFragments.ts has the same list), plus the paper's own.
const STATEMENTS = ["theorem", "thm", "lemma", "lem", "proposition", "prop", "corollary", "cor", "definition", "defn", "def", "conjecture", "conj", "claim", "axiom", "postulate", "principle", "law"];
const DISPLAYS = ["equation", "align", "gather", "multline", "eqnarray", "displaymath", "flalign", "alignat", "math"];
const FIGURES = ["figure", "tikzpicture", "wrapfigure", "subfigure"];

const plain = (tex: string) =>
  tex
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]{0,500}\])?/g, " ")
    .replace(/[{}$~]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

export function glyphOf(source: string, pages: number | null = null): Glyph {
  source = readable(source);
  let tex = uncomment(source);
  const start = tex.indexOf("\\begin{document}");
  if (start >= 0) tex = tex.slice(start + 16);
  const end = tex.indexOf("\\end{document}");
  if (end >= 0) tex = tex.slice(0, end);
  // the paper's own statement environments: \newtheorem{name}…
  const own = [...source.matchAll(/\\newtheorem\*?\s{0,20}\{([a-zA-Z]{1,40})\}/g)].map((m) => m[1].toLowerCase());
  const statements = new Set([...STATEMENTS, ...own]);

  const rows: GlyphRow[] = [{ title: "", marks: "" }];
  const put = (mark: Mark, times = 1) => {
    const row = rows[rows.length - 1];
    if (row.marks.length < MAX_MARKS) row.marks += mark.repeat(Math.min(times, MAX_MARKS - row.marks.length));
  };
  // One pass, in reading order: a section, an environment's start or end, \[, $$, a picture, a citation.
  const TOKEN = /\\appendix\b|\\section\*?\s{0,20}(?:\[[^\]]{0,1000}\])?\s{0,20}\{|\\(begin|end)\{([a-zA-Z]+)\*?\}|\\\\|\\\[|\$\$|\\includegraphics|\\(?:[a-zA-Z]{0,12}cite[a-zA-Z]{0,12})\*?(?:\[[^\]]{0,500}\]){0,2}\{([^}]{0,1000})\}/g;
  let inFigure = 0; // inside a figure: its pictures are that figure, not more figures
  let inDisplay = 0; // inside display math: nothing in it is counted again
  let dollars = false;
  let number = 0;
  let appendix = false;
  let quiet = 0; // inside the bibliography or a verbatim block
  for (let m = TOKEN.exec(tex); m; m = TOKEN.exec(tex)) {
    const token = m[0];
    if (token === "\\\\") continue; // (a line break: so that "\\[2pt]" isn't read as display math)
    if (m[1]) {
      const name = m[2].toLowerCase();
      const step = m[1] === "begin" ? 1 : -1;
      if (name === "thebibliography" || name === "verbatim" || name === "lstlisting" || name === "minted") quiet = Math.max(0, quiet + step);
      else if (quiet) continue;
      else if (FIGURES.includes(name)) {
        if (step > 0 && inFigure === 0) put("f");
        inFigure = Math.max(0, inFigure + step);
      } else if (DISPLAYS.includes(name)) {
        if (step > 0 && inDisplay === 0 && !dollars) put("e");
        inDisplay = Math.max(0, inDisplay + step);
      } else if (step > 0 && statements.has(name)) put("t");
      continue;
    }
    if (quiet) continue;
    if (token === "\\appendix") {
      [number, appendix] = [0, true];
    } else if (token.startsWith("\\section")) {
      const no = token.startsWith("\\section*") ? "" : appendix ? String.fromCharCode(64 + ++number) : String(++number);
      if (rows.length < MAX_ROWS) rows.push({ title: plain(braced(tex, m.index + token.length - 1)), marks: "", no });
    } else if (token === "\\[") {
      if (!inDisplay && !dollars) put("e");
    } else if (token === "$$") {
      if (!dollars && !inDisplay) put("e");
      dollars = !dollars;
    } else if (token === "\\includegraphics") {
      if (!inFigure) put("f");
    } else if (m[3] !== undefined) {
      put("c", m[3].split(",").filter((key) => key.trim()).length || 1);
    }
  }
  // (what comes before the first section is a row only if something is in it, or it's all there is)
  const kept = rows.filter((row, i) => i > 0 || row.marks.length > 0 || rows.length === 1);
  return { rows: kept, pages };
}

// How many sections it has: what comes before the first one isn't one.
export const sectionCount = (glyph: Glyph) => glyph.rows.length - (glyph.rows[0]?.title === "" ? 1 : 0);

// When the LaTeX isn't at hand: what the feed already knows about a paper (its section titles and the statements
// taken from it), set out the same way. Less than the real glyph, never more: nothing is made up.
export function glyphOfSummary(sections: string[], fragments: { kind: "theorem" | "equation" }[]): Glyph {
  const rows: GlyphRow[] = (sections.length ? sections : [""]).slice(0, MAX_ROWS).map((title) => ({ title, marks: "" }));
  fragments.forEach((f, i) => {
    const row = rows[Math.min(rows.length - 1, sections.length > 2 ? 1 + (i % (rows.length - 1)) : i % rows.length)];
    row.marks += f.kind === "theorem" ? "t" : "e";
  });
  return { rows, pages: null };
}

export function tally(glyph: Glyph): Record<Mark, number> {
  const n: Record<Mark, number> = { t: 0, e: 0, f: 0, c: 0 };
  for (const row of glyph.rows) for (const mark of row.marks) n[mark as Mark]++;
  return n;
}

// How many pages a PDF has, read from its bytes on the server (app/api/glyph). pdfTeX keeps the page tree in a
// compressed object stream, so each stream is inflated and searched for "/Type /Pages … /Count n"; the largest
// count is the root's. null when it can't be told.
export async function pdfPages(bytes: Uint8Array): Promise<number | null> {
  const { inflateSync } = await import("node:zlib");
  const text = Buffer.from(bytes).toString("latin1");
  let best = 0;
  const look = (chunk: string) => {
    for (const m of chunk.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)) best = Math.max(best, Number(m[1] ?? m[2]));
  };
  look(text);
  const STREAM = /stream\r?\n/g;
  for (let m = STREAM.exec(text); m; m = STREAM.exec(text)) {
    const from = m.index + m[0].length;
    const to = text.indexOf("endstream", from);
    if (to < 0) break;
    if (to - from < 200_000 && /\/Type\s*\/ObjStm/.test(text.slice(Math.max(0, m.index - 300), m.index))) {
      try {
        look(inflateSync(Buffer.from(bytes.subarray(from, to))).toString("latin1"));
      } catch {
        // (not a deflated stream, or cut short: it holds no page tree we can read)
      }
    }
    STREAM.lastIndex = to + 9; // (past "endstream", which itself ends in "stream")
  }
  return best > 0 && best < 5000 ? best : null;
}
