// Words in a paper's body (between \begin{document} and \end{document} when it has them), counted the way the
// editor's status bar counts them: no comments, a formula is one word, commands and braces aren't words.
export function countWords(source: string): number {
  const start = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  const body = source.slice(Math.max(0, start), end >= 0 ? end : undefined);
  const text = body
    .replace(/%.*$/gm, " ")
    .replace(/\\begin\{(tikzpicture|circuitikz|pgfpicture)\}[\s\S]*?\\end\{\1\}/g, " ") // drawing code (graphs, diagrams) isn't prose
    .replace(/\\(?:label|ref|eqref|autoref|cite|citep|citet|includegraphics|definecolor|usepackage)\*?(?:\[[^\]]*\])?(?:\{[^}]*\})+/g, " ") // keys, file names, colors
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$]*\$/g, " x ")
    .replace(/\\(?:begin|end)\{[^}]*\}/g, " ")
    .replace(/\\[a-zA-Z@]+\*?/g, " ")
    .replace(/[{}[\]\\&~^_]/g, " ");
  return (text.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9'’-]*/g) ?? []).length;
}

// How long it takes to read, in minutes: 200 words a minute (a formula counts as a word, and takes about as long).
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 200));
