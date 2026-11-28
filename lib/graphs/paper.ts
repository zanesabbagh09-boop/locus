// Find, replace or remove a graph's figure in the paper's LaTeX.
// Every inserted figure carries \label{fig:<graph id>}, which is how we find it again.

export function findGraphInSource(source: string, id: string): { start: number; end: number } | null {
  const at = source.indexOf(`\\label{fig:${id}}`);
  if (at === -1) return null;
  const start = source.lastIndexOf("\\begin{figure}", at);
  const endTag = "\\end{figure}";
  const end = source.indexOf(endTag, at);
  if (start === -1 || end === -1) return null;
  return { start, end: end + endTag.length };
}

export function replaceGraphInSource(source: string, id: string, latex: string): string | null {
  const found = findGraphInSource(source, id);
  return found ? source.slice(0, found.start) + latex + source.slice(found.end) : null;
}

export function removeGraphFromSource(source: string, id: string): string | null {
  const found = findGraphInSource(source, id);
  if (!found) return null;
  const after = source[found.end] === "\n" ? found.end + 1 : found.end; // no blank gap left behind
  return source.slice(0, found.start) + source.slice(after);
}
