// A list typed the way people type one, a dash or a number before each line, as the list LaTeX wants.
export const LIST_LINE = /^(\s*)([-*•]|\d+[.)])\s+(\S.*)$/;

export const itemize = (items: string[], numbered = false) => {
  const env = numbered ? "enumerate" : "itemize";
  return `\\begin{${env}}\n${items.map((i) => `  \\item ${i}`).join("\n")}\n\\end{${env}}`;
};

// The run of such lines that starts at line `from` (0 is the first), blank lines between them allowed: where it ends,
// and the list it makes. null when the line isn't one.
export function listAt(lines: string[], from: number): { from: number; to: number; latex: string } | null {
  if (!LIST_LINE.test(lines[from] ?? "")) return null;
  const items: string[] = [];
  let to = from;
  for (let i = from; i < lines.length; i++) {
    const m = LIST_LINE.exec(lines[i]);
    if (m) {
      items.push(m[3].trim());
      to = i;
    } else if (lines[i].trim()) break;
  }
  return { from, to, latex: itemize(items, /\d/.test(LIST_LINE.exec(lines[from])![2])) };
}
