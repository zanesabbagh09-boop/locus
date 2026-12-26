// Graphs compiled once. A graph's pgfplots figure is the slow part of a compile (thousands of points), and it was
// typeset again on every keystroke anywhere in the paper. Now each graph in the paper is compiled on its own, once,
// into a small PDF page, and the paper includes that page (\includegraphics, still vector). A graph is compiled
// again only when its figure changes, or the preamble or \design does (they set its fonts and its width); editing
// text compiles the paper alone, as fast as a paper without graphs.
//
// Graphs that need compiling are done together, in one extra compile, in the background once the editor is idle:
// the paper's own preamble and design file, the preview package cropping each tikzpicture to a page of its own.
// Until then a points graph is drawn inline with a quarter of its points (a draft), so the first compile is quick;
// publishing and downloading wait for the full figures. Only the editor's compile input changes: the paper's
// LaTeX, the .tex download and the source a publication keeps are untouched, and the PDF that's published or
// downloaded has the same figures, with every point.
import { compiler } from "./index";
import { getEngineStatus } from "./engineStatus";
import { findGraphInSource } from "@/lib/graphs/paper";
import { graphToLatex, PGFPLOTS_PREAMBLE } from "@/lib/graphs/pgf";
import { isPoints } from "@/lib/graphs/points";
import type { GraphSpec } from "@/lib/graphs/types";
import { buildCompileInput, type DesignSettings, type DocumentMetadata } from "@/lib/design/buildCompileInput";

const PREVIEW = "\\usepackage[active,tightpage]{preview}\\PreviewEnvironment{tikzpicture}\\setlength\\PreviewBorder{0pt}\n";
const KEEP = 60; // graphs remembered (old versions of a graph fall out first)

type Kept = { file: string; page: number } | "failed"; // failed: left in the paper as it is (its error shows there)
const kept = new Map<string, Kept>();
const pdfs = new Map<string, Uint8Array>(); // file name → one compile's pages

// A short fingerprint of a string (cyrb53).
function hash(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// start/end: from the line after \begin{figure} to the end of the tikzpicture (its colors, then the picture).
type Figure = { start: number; end: number; key: string; head: string; picture: string; graph: GraphSpec; figure: [number, number] };

// Each graph's tikzpicture in the paper, with the lines before it in its figure (the colors it defines).
function figuresIn(code: string, graphs: GraphSpec[], context: string): Figure[] {
  const out: Figure[] = [];
  for (const graph of graphs) {
    const span = findGraphInSource(code, graph.id);
    if (!span) continue;
    const figure = code.slice(span.start, span.end);
    const a = figure.indexOf("\\begin{tikzpicture}");
    const b = figure.lastIndexOf("\\end{tikzpicture}");
    if (a === -1 || b < a) continue; // (a graph exported as a picture has no tikzpicture)
    const head = figure.slice(figure.indexOf("\n") + 1, a);
    const picture = figure.slice(a, b + "\\end{tikzpicture}".length);
    const from = span.start + figure.indexOf("\n") + 1;
    out.push({ start: from, end: span.start + b + "\\end{tikzpicture}".length, key: hash(context + "\0" + head + picture), head, picture, graph, figure: [span.start, span.end] });
  }
  return out.sort((x, y) => x.start - y.start);
}

// The pages TeX wrote, from its log ("Output written on main.pdf (3 pages, …)"): the PDF's own page objects are
// packed in compressed streams.
const pageCount = (log: string) => Number(/Output written on [^(]*\((\d+) pages?/.exec(log)?.[1] ?? -1);

// Compile these graphs together; each gets a page, in order. A compile that fails is tried one graph at a time,
// so one broken figure doesn't keep the others inline.
async function build(preamble: string, figures: Figure[], design: DesignSettings, meta: DocumentMetadata): Promise<void> {
  const body = figures.map((f) => `\\begingroup\n${f.head}\n${f.picture}\n\\endgroup`).join("\n");
  const source = `${preamble}${PREVIEW}\\begin{document}\n${body}\n\\end{document}\n`;
  const result = await compiler.compile(buildCompileInput(source, design, meta));
  let pdf: Uint8Array | null = null;
  if (result.ok) {
    pdf = new Uint8Array(await (await fetch(result.pdfUrl)).arrayBuffer());
    URL.revokeObjectURL(result.pdfUrl);
    if (pageCount(result.log) !== figures.length) pdf = null; // (something else printed a page: don't guess which is which)
  }
  if (!pdf) {
    if (getEngineStatus().phase === "failed") return; // (TeX itself isn't there: nothing is wrong with the graphs)
    if (figures.length > 1) {
      for (const f of figures) await build(preamble, [f], design, meta);
    } else kept.set(figures[0].key, "failed");
    return;
  }
  const file = `locus-graphs-${hash(figures.map((f) => f.key).join())}.pdf`;
  pdfs.set(file, pdf);
  figures.forEach((f, i) => kept.set(f.key, { file, page: i + 1 }));
  // Forget the oldest, and any compile's pages nothing points at any more.
  for (const key of kept.keys()) if (kept.size > KEEP) kept.delete(key);
  const used = new Set([...kept.values()].flatMap((k) => (k === "failed" ? [] : [k.file])));
  for (const name of pdfs.keys()) if (!used.has(name)) pdfs.delete(name);
}

export type Prepared = {
  source: string; // the paper's LaTeX for this compile
  files: Record<string, Uint8Array>; // the compiled graphs' pages it includes
  drafts: number; // points graphs drawn as drafts (a quarter of their points): the PDF isn't the one to publish yet
  waiting: number; // graphs not compiled yet (finishGraphs does them)
};

const context = (code: string, design: DesignSettings, meta: DocumentMetadata) => {
  const begin = code.indexOf("\\begin{document}");
  return begin === -1 ? null : { preamble: code.slice(0, begin), salt: code.slice(0, begin) + JSON.stringify(design) + (meta.fieldColor ?? "") };
};

// The paper's LaTeX for a compile: each graph compiled already goes in as its page; one that isn't is drawn in
// place, a points graph as a draft when its figure is exactly what the graph exports (a figure edited by hand is
// left as it is). Nothing is compiled here.
export function prepareGraphs(code: string, graphs: GraphSpec[], design: DesignSettings, meta: DocumentMetadata): Prepared {
  const ctx = context(code, design, meta);
  if (!ctx || graphs.length === 0) return { source: code, files: {}, drafts: 0, waiting: 0 };
  const figures = figuresIn(code, graphs, ctx.salt);
  let source = code;
  const files: Record<string, Uint8Array> = {};
  let drafts = 0;
  let waiting = 0;
  let inline = false; // a graph still drawn by pgfplots in the paper
  for (const f of [...figures].reverse()) {
    const k = kept.get(f.key);
    if (k && k !== "failed") {
      // (as many lines as before, so SyncTeX's line numbers after it are still the paper's)
      const lines = source.slice(f.start, f.end).split("\n").length - 2;
      source = `${source.slice(0, f.start)}  \\centering\n${"%\n".repeat(Math.max(0, lines))}  \\includegraphics[page=${k.page}]{${k.file}}${source.slice(f.end)}`;
      files[k.file] = pdfs.get(k.file)!;
      continue;
    }
    inline = true;
    if (k === "failed") continue;
    waiting++;
    if (isPoints(f.graph) && !f.graph.image) {
      const full = graphToLatex(f.graph);
      if (code.slice(f.figure[0], f.figure[1]) === full) {
        source = source.slice(0, f.figure[0]) + graphToLatex(f.graph, { draft: true }) + source.slice(f.figure[1]);
        drafts++;
      }
    }
  }
  // Every graph went in as a page, and nothing else in the paper draws with pgfplots: don't load it (half a
  // second a compile). Only the lines the editor itself adds are taken out, and graphicx (which it loaded) is kept.
  const begin = source.indexOf("\\begin{document}");
  const body = source.slice(begin);
  const ours = PGFPLOTS_PREAMBLE.split("\n");
  if (!inline && figures.length && !/\\(?:begin\{(?:tikzpicture|axis)\}|tikz|addplot|pgf)/.test(body) && ours.every((l) => source.slice(0, begin).includes(l))) {
    let preamble = source.slice(0, begin);
    ours.forEach((l, j) => (preamble = preamble.replace(l, j === 0 ? "\\usepackage{graphicx}" : "")));
    if (!/pgfplots|tikz|\\pgf/.test(preamble)) source = preamble + body;
  }
  return { source, files, drafts, waiting };
}

// Compile the graphs that aren't compiled yet (all together, once). True when something new is ready, so the
// paper should be compiled again to show it.
export async function finishGraphs(code: string, graphs: GraphSpec[], design: DesignSettings, meta: DocumentMetadata): Promise<boolean> {
  const ctx = context(code, design, meta);
  if (!ctx || graphs.length === 0) return false;
  const missing = [...new Map(figuresIn(code, graphs, ctx.salt).filter((f) => !kept.has(f.key)).map((f) => [f.key, f])).values()];
  if (missing.length === 0) return false;
  await build(ctx.preamble, missing, design, meta);
  return missing.some((f) => { const k = kept.get(f.key); return k !== undefined && k !== "failed"; });
}
