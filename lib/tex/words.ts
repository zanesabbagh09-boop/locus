import { readable, withoutDisplays, withoutEnvironments } from "./source";

const KEYS = /\\(?:label|ref|eqref|autoref|cite|citep|citet|includegraphics|definecolor|usepackage)\*?(?:\[[^\]]{0,1000}\])?(?:\{[^}]{0,1000}\}){1,4}/g; // keys, file names, colors

// Words in a paper's body (between \begin{document} and \end{document} when it has them), counted the way the
// editor's status bar counts them: no comments, a formula is one word, commands and braces aren't words.
export function countWords(source: string): number {
  const start = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  const body = readable(source.slice(Math.max(0, start), end >= 0 ? end : undefined));
  const prose = withoutEnvironments(body.replace(/%.*$/gm, " "), "tikzpicture|circuitikz|pgfpicture"); // drawing code (graphs, diagrams) isn't prose
  const text = withoutDisplays(prose.replace(KEYS, " "), " x ")
    .replace(/\$[^$]*\$/g, " x ")
    .replace(/\\(?:begin|end)\{[^}]{0,200}\}/g, " ")
    .replace(/\\[a-zA-Z@]+\*?/g, " ")
    .replace(/[{}[\]\\&~^_]/g, " ");
  return (text.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9'’-]*/g) ?? []).length;
}

// How long it takes to read, in minutes: 200 words a minute (a formula counts as a word, and takes about as long).
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 200));

const LONGEST = 60_000; // characters of a paper's text search keeps

// A paper's own words, out of its LaTeX, for search: what's between \begin{document} and \end{document}, without
// comments, drawing code, or the commands that only set things up.
export function proseOf(source: string): string {
  const start = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  const body = readable(source.slice(start < 0 ? 0 : start + 16, end < 0 ? undefined : end)).replace(/(?<!\\)%.*$/gm, "");
  return withoutEnvironments(body, "tikzpicture|circuitikz|pgfpicture")
    .replace(/\\(?:label|ref|eqref|autoref|[cC]ref|pageref|nameref|cite[a-z]{0,12}|bibitem|includegraphics|definecolor|vspace|hspace|setlength|bibliographystyle|thispagestyle)\*?(?:\[[^\]]{0,1000}\])?(?:\{[^}]{0,1000}\}){1,4}/g, " ")
    .replace(/\\begin\{(?:tabular[x*]?|array|thebibliography|longtable)\}(?:\[[^\]]{0,200}\])?(?:\{(?:[^{}]|\{[^{}]{0,200}\}){0,400}\}){0,3}/g, " ") // (a table's columns aren't words)
    .replace(/\\(?:begin|end)\{[^}]{0,200}\}(?:\[[^\]]{0,1000}\])?/g, " ")
    .replace(/\\(?:hline|toprule|midrule|bottomrule)\b|(?<!\\)&|\\\\(?:\[[^\]]{0,100}\])?/g, " ")
    .replace(/\\(?:maketitle|centering|item|newpage|clearpage|noindent|tableofcontents)\b/g, " ")
    .slice(0, LONGEST);
}
