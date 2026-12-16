// Words in a paper's body (between \begin{document} and \end{document} when it has them), counted the way the
// editor's status bar counts them: no comments, a formula is one word, commands and braces aren't words.
export function countWords(source: string): number {
  const start = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  const body = source.slice(Math.max(0, start), end >= 0 ? end : undefined);
  const text = body
    .replace(/%.*$/gm, " ")
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$]*\$/g, " x ")
    .replace(/\\(?:begin|end)\{[^}]*\}/g, " ")
    .replace(/\\[a-zA-Z@]+\*?/g, " ")
    .replace(/[{}[\]\\&~^_]/g, " ");
  return (text.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9'’-]*/g) ?? []).length;
}
