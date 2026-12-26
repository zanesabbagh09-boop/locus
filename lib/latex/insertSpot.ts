import { uncomment } from "@/lib/tex/source";

// Where a figure goes when it's inserted: after the line the cursor is on, moved on to the nearest place a figure
// can stand (not in the preamble, the title, an equation, a table, another figure, or half-way through a {…}).

// Environments a figure can't go inside, and what to call them.
const BLOCKS: Record<string, string> = {
  abstract: "the abstract", titlepage: "the title", thebibliography: "the references",
  figure: "a figure", wrapfigure: "a figure", subfigure: "a figure", tikzpicture: "a figure", circuitikz: "a figure", picture: "a figure",
  table: "a table", wraptable: "a table", tabular: "a table", tabularx: "a table", tabulary: "a table", longtable: "a table", array: "a table",
  equation: "an equation", align: "an equation", alignat: "an equation", flalign: "an equation", gather: "an equation", multline: "an equation", eqnarray: "an equation",
  displaymath: "an equation", math: "an equation", dmath: "an equation", subequations: "an equation",
  verbatim: "a code block", lstlisting: "a code block", minted: "a code block",
  minipage: "a box", algorithm: "an algorithm", algorithmic: "an algorithm",
};
const BEGIN = "\\begin{document}";

export type InsertSpot = {
  at: number; // offset in the source
  line: number; // the line it goes after
  section: string; // the section that's in ("" before the first)
  moved: string; // what the cursor is inside of, when it can't go right there ("the preamble", "an equation"); else ""
  end: boolean; // the cursor was never put anywhere: the end of the paper
};

type Range = { start: number; end: number; name: string };

// The parts of the body a figure can't go inside, outermost only. (Comments are blanked out, so places stay the same.)
function closedRanges(text: string, from: number, to: number): Range[] {
  const found: Range[] = [];
  const token = /\\begin\s*\{([a-zA-Z]+)(\*?)\}|\\\[|\\\(|\\[\s\S]|\$\$?|\{/g;
  token.lastIndex = from;
  for (let m = token.exec(text); m && m.index < to; m = token.exec(text)) {
    const start = m.index;
    let end = -1;
    let name = "";
    if (m[1]) {
      name = BLOCKS[m[1]] ?? "";
      if (!name) continue;
      const pair = new RegExp(`\\\\(begin|end)\\s*\\{${m[1]}${m[2] ? "\\*" : ""}\\}`, "g");
      pair.lastIndex = start;
      let depth = 0;
      for (let p = pair.exec(text); p; p = pair.exec(text)) {
        depth += p[1] === "begin" ? 1 : -1;
        if (depth === 0) {
          end = pair.lastIndex;
          break;
        }
      }
    } else if (m[0] === "\\[" || m[0] === "\\(" || m[0][0] === "$") {
      name = "an equation";
      const close = m[0] === "\\[" ? "\\]" : m[0] === "\\(" ? "\\)" : m[0];
      const stop = text.slice(start + m[0].length).search(/\n[ \t]*\n/); // no equation goes over a blank line: a lone $ is a typo
      const limit = stop === -1 ? text.length : start + m[0].length + stop;
      for (let i = start + m[0].length; i < limit; i++) {
        if (text.startsWith(close, i)) {
          end = i + close.length;
          break;
        }
        if (text[i] === "\\") i++;
      }
    } else if (m[0] === "{") {
      name = "a command";
      let depth = 0;
      for (let i = start; i < to; i++) {
        if (text[i] === "\\") i++;
        else if (text[i] === "{") depth++;
        else if (text[i] === "}" && --depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end === -1 || end > to) continue; // never closed: being typed
    found.push({ start, end, name });
    token.lastIndex = end;
  }
  return found;
}

const HEADING = /\\(?:part|chapter|section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g;
const plain = (tex: string) => tex.replace(/\\label\s*\{[^}]*\}/g, "").replace(/\\[a-zA-Z@]+\*?\s*/g, "").replace(/[{}$]/g, "").replace(/~/g, " ").replace(/\s+/g, " ").trim();

export function insertSpot(source: string, cursor: number | null): InsertSpot {
  const text = source.replace(/[^\n]+/g, (line) => uncomment(line).padEnd(line.length));
  const begin = text.indexOf(BEGIN);
  const from = begin === -1 ? 0 : begin + BEGIN.length;
  const last = text.lastIndexOf("\\end{document}");
  const to = last < from ? source.length : last;
  const ranges = closedRanges(text, from, to);

  let at = Math.min(cursor ?? to, to);
  let moved = "";
  // The preamble, and the title and abstract at the top: a figure's first place is under them.
  let top = from;
  if (begin !== -1) {
    const title = /\\maketitle\b/.exec(text.slice(from, to));
    const abstract = ranges.find((r) => r.name === "the abstract");
    if (title) top = from + title.index + title[0].length;
    if (abstract && !text.slice(top, abstract.start).trim()) top = abstract.end;
  }
  const inside = ranges.find((r) => r.start < at && at < r.end);
  if (at < top) {
    moved = at < from ? "the preamble" : (inside?.name === "the abstract" ? inside.name : "the title");
    at = top;
  } else if (inside) moved = inside.name;

  const lineEnd = (i: number) => {
    const n = source.indexOf("\n", i);
    return n === -1 || n > to ? to : n;
  };
  // On to the end of the line; and if that's inside something, past it.
  const wanted = lineEnd(at);
  const inTop = at === top && moved !== "";
  at = wanted;
  for (let r = ranges.find((r) => r.start < at && at < r.end); r; r = ranges.find((r) => r.start < at && at < r.end)) {
    moved ||= r.name;
    at = lineEnd(r.end);
  }
  if (at === wanted && !inTop) moved = ""; // (in $x$ in a sentence: after its line, like anywhere)

  const lineStart = source.lastIndexOf("\n", at - 1) + 1;
  const line = source.slice(0, at).split("\n").length - (at === to && to !== source.length && !source.slice(lineStart, at).trim() ? 1 : 0);
  const section = plain([...text.slice(from, at).matchAll(HEADING)].at(-1)?.[1] ?? "");
  return { at, line: Math.max(1, line), section, moved, end: cursor === null };
}

// "% goes after line 42, in 'The rule'"
export function spotNote(s: InsertSpot): string {
  const where = `goes after line ${s.line}${s.section ? `, in '${s.section.length > 40 ? `${s.section.slice(0, 39).trimEnd()}…` : s.section}'` : ""}`;
  if (s.end) return `% ${where}, at the end of the paper`;
  return `% ${where}${s.moved ? ` (your cursor is in ${s.moved})` : ""}`;
}

// The same line for something that goes inside a sentence: exactly at the cursor (or the end of the paper, when the
// cursor isn't in its text: see insertSnippet in the editor).
export function inlineNote(source: string, cursor: number | null): string {
  const begin = source.indexOf(BEGIN);
  const end = source.lastIndexOf("\\end{document}");
  if (cursor === null || begin === -1 || cursor < begin + BEGIN.length || (end !== -1 && cursor > end)) return "% goes at the end of the paper";
  const { section } = insertSpot(source, cursor);
  return `% goes at your cursor, in line ${source.slice(0, cursor).split("\n").length}${section ? `, in '${section}'` : ""}`;
}
export const whereNote = (source: string, cursor: number | null, inline = false) => (inline ? inlineNote(source, cursor) : spotNote(insertSpot(source, cursor)));
