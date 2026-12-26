// Things in a paper that compile but probably aren't what was meant: LaTeX does them without a word, so the editor
// says them (a mark under the text, and a line in the status bar). Kept to what's nearly always a mistake.
import { LIST_LINE } from "@/lib/latex/list";

export type TexNote = { line: number; from: number; to: number; text: string; fix?: "list" }; // line from 1; from, to: columns from 1; fix: the editor can put it right by itself

const PLAIN = /\\begin\{(verbatim|lstlisting|minted|comment|tikzpicture|axis)\*?\}/;

const KEYS = /\\(?:label|ref|eqref|autoref|pageref|cite[a-z]*|url|href|includegraphics|input|texttt|verb)\*?(?:\[[^\]]*\])?(?:\{[^}]*\}|\|[^|]*\|)/g; // names of things: not math
const DRAWS = /\\(?:pgf|draw|addplot|node|def|newcommand|renewcommand|ce\b)/;

export function notesOn(source: string, log = ""): TexNote[] {
  const notes: TexNote[] = [];
  const lines = source.split("\n");
  const start = lines.findIndex((l) => /\\begin\s*\{document\}/.test(l));
  let inside: string | null = null; // in a listing or a drawing: not prose
  let first = -1; // where a run of dash lines began
  let dashes = 0;
  lines.forEach((line, i) => {
    if (i <= start) return;
    const opens = PLAIN.exec(line);
    if (opens) inside = opens[1];
    if (inside) {
      if (new RegExp(`\\\\end\\{${inside}\\*?\\}`).test(line)) inside = null;
      return;
    }
    // "50% of the time": everything after the % is a comment, so it's gone from the paper
    const percent = /(\d)%(?=\s*[a-zA-Z(,.;:)])/.exec(line);
    const comment = line.search(/(?<!\\)%/); // the line's first %: anything after it is hidden already
    if (percent && percent.index + percent[1].length === comment && !/\\[a-zA-Z]+\s*$/.test(line.slice(0, percent.index)))
      notes.push({ line: i + 1, from: comment + 1, to: line.length + 1, text: "a % hides the rest of its line. for a percent sign, write \\%" });
    // "2^(n/3)" and "x^10": only the one character after ^ or _ is raised or lowered
    if (!DRAWS.test(line)) {
      const math = line.replace(KEYS, (m) => " ".repeat(m.length)).replace(/(?<!\\)%.*$/, "");
      const script = /([\^_])(\((?:[^()$]|\([^()$]*\))*\)|\d{2,})/.exec(math);
      if (script)
        notes.push({ line: i + 1, from: script.index + 1, to: script.index + script[0].length + 1, text: `only the “${script[2][0]}” is ${script[1] === "^" ? "raised" : "lowered"}. for all of it: ${script[1]}{${script[2].replace(/^\((.*)\)$/, "$1")}}` });
    }
    // a list typed with dashes comes out as one paragraph
    if (LIST_LINE.test(line)) {
      if (++dashes === 1) first = i;
      else if (dashes === 2) notes.push({ line: first + 1, from: 1, to: lines[first].length + 1, text: "this list comes out as one paragraph", fix: "list" });
    } else if (line.trim()) dashes = 0;
  });
  // what LaTeX itself could only print as ??
  for (const [, kind, key] of log.replace(/\n/g, "").matchAll(/(?:LaTeX|Package natbib) Warning: (Reference|Citation) `([^']+)'/g)) {
    const at = lines.findIndex((l) => [...l.matchAll(/\\[a-zA-Z]*(?:ref|cite)[a-zA-Z]*\*?(?:\[[^\]]*\])*\{([^}]*)\}/gi)].some((m) => m[1].split(",").some((k) => k.trim() === key)));
    if (at < 0 || notes.some((n) => n.line === at + 1 && n.text.includes(`“${key}”`))) continue;
    const from = lines[at].indexOf(key) + 1;
    notes.push({ line: at + 1, from, to: from + key.length, text: kind === "Reference" ? `nothing is labelled “${key}”, so this prints as ??` : `there's no “${key}” in \\references, so this prints as [?]` });
  }
  return notes.sort((a, b) => a.line - b.line);
}
