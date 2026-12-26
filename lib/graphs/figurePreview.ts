// The graphs tab's preview is the figure itself: the LaTeX that goes into the paper, set by the same TeX, with the
// paper's own preamble, \design and fonts, on a page cropped to it.
import { compiler } from "@/lib/compiler";
import { getEngineStatus } from "@/lib/compiler/engineStatus";
import { readTexLog } from "@/lib/compiler/texErrors";
import { buildCompileInput, type DesignSettings } from "@/lib/design/buildCompileInput";
import { findGraphInSource } from "./paper";
import { graphToLatex, PGFPLOTS_PREAMBLE } from "./pgf";
import type { GraphSpec } from "./types";

export type FigurePreview = { ok: true; pdfUrl: string } | { ok: false; error: string }; // error "": TeX itself isn't here

const PLAIN = "\\documentclass{article}\n\\usepackage{amsmath, amssymb}\n";
const CROP = "\\usepackage[active,tightpage]{preview}\\setlength\\PreviewBorder{0pt}\n";
const preambleOf = (source: string) => {
  const begin = source.indexOf("\\begin{document}");
  return begin !== -1 && source.includes("\\documentclass") ? source.slice(0, begin) : PLAIN;
};

// Which figure of the paper it is, or would be if it went in at the cursor: the ones with a caption before it, and one.
export function figureNumber(source: string, id: string, cursor: number | null): number {
  const begin = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  const inside = cursor !== null && cursor > begin && (end === -1 || cursor <= end);
  const at = findGraphInSource(source, id)?.start ?? (inside ? cursor : end === -1 ? source.length : end);
  return (source.slice(Math.max(0, begin), at).match(/\\begin\{figure\*?\}(?:(?!\\end\{figure)[\s\S])*?\\caption\b/g)?.length ?? 0) + 1;
}

export function previewSource(graph: GraphSpec, source: string, figure: number, preamble = preambleOf(source)): string {
  const inside = graphToLatex(graph).split("\n").slice(1, -1).filter((l) => !l.trim().startsWith("\\label{"));
  return [
    `${preamble}${/\{[^}]*pgfplots[^}]*\}/.test(preamble) ? "" : `${PGFPLOTS_PREAMBLE}\n`}${CROP}\\begin{document}`,
    `\\setcounter{figure}{${figure - 1}}`,
    "\\begin{preview}\\begin{minipage}{\\linewidth}\\makeatletter\\def\\@captype{figure}\\makeatother\\normalcolor",
    ...inside,
    "\\end{minipage}\\end{preview}",
    "\\end{document}\n",
  ].join("\n");
}

let wanted = ""; // the newest figure asked for: one that has been typed past while it waited its turn isn't set at all
let turn: Promise<unknown> = Promise.resolve();
const kept = new Map<string, Promise<FigurePreview>>(); // the same figure again: the same picture, nothing compiled

export function previewFigure(graph: GraphSpec, source: string, figure: number, design: DesignSettings): Promise<FigurePreview> {
  const key = previewSource(graph, source, figure) + JSON.stringify(design);
  wanted = key;
  const had = kept.get(key);
  if (had) return had;
  const run = async (): Promise<FigurePreview> => {
    if (wanted !== key) return { ok: false, error: "" };
    // (a paper whose preamble doesn't compile right now still gets a preview, on a plain page)
    let error = "";
    for (const preamble of new Set([preambleOf(source), PLAIN])) {
      const result = await compiler.compile(buildCompileInput(previewSource(graph, source, figure, preamble), design, { title: "", author: "", abstract: "" }));
      if (result.ok) return { ok: true, pdfUrl: result.pdfUrl };
      if (getEngineStatus().phase === "failed") return { ok: false, error: "" };
      error = readTexLog(result.error, result.log)?.friendly ?? result.error;
    }
    return { ok: false, error };
  };
  const made = turn.then(run);
  turn = made.catch(() => {});
  kept.set(key, made);
  made.then((r) => !r.ok && !r.error && kept.delete(key), () => kept.delete(key));
  if (kept.size > 12) {
    const [oldest, was] = kept.entries().next().value!;
    kept.delete(oldest);
    was.then((r) => r.ok && setTimeout(() => URL.revokeObjectURL(r.pdfUrl), 10_000), () => {});
  }
  return made;
}
