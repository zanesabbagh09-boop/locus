// Things in a paper that compile but probably aren't what was meant: LaTeX does them without a word, so the editor
// says them (a mark under the text, and a line in the status bar). Kept to what's nearly always a mistake.
export type TexNote = { line: number; from: number; to: number; text: string }; // line from 1; from, to: columns from 1

const PLAIN = /\\begin\{(verbatim|lstlisting|minted|comment|tikzpicture|axis)\*?\}/;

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
    // a list typed with dashes comes out as one paragraph
    if (/^\s*[-*•]\s+\S/.test(line)) {
      if (++dashes === 1) first = i;
      else if (dashes === 2) notes.push({ line: first + 1, from: 1, to: lines[first].length + 1, text: "a list needs \\begin{itemize}, then \\item before each line, then \\end{itemize}" });
    } else if (line.trim()) dashes = 0;
  });
  // what LaTeX itself could only print as ??
  for (const [, kind, key] of log.replace(/\n/g, "").matchAll(/LaTeX Warning: (Reference|Citation) `([^']+)'/g)) {
    const at = lines.findIndex((l) => l.includes(`{${key}}`) && /\\[a-zA-Z]*(ref|cite)/i.test(l));
    if (at < 0 || notes.some((n) => n.line === at + 1 && n.text.includes(`“${key}”`))) continue;
    const from = lines[at].indexOf(key) + 1;
    notes.push({ line: at + 1, from, to: from + key.length, text: kind === "Reference" ? `nothing is labelled “${key}”, so this prints as ??` : `there's no “${key}” in \\references, so this prints as [?]` });
  }
  return notes.sort((a, b) => a.line - b.line);
}
