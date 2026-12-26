"use client";

import { useEffect, useRef, useState } from "react";
import CleanGraph from "@/components/CleanGraph";
import { FONT_STACK } from "@/components/DesignPanel";
import GraphView from "@/components/GraphView";
import PdfPicture from "@/components/PdfPicture";
import { BUTTON, CODE, Choice, ERROR, HINT, INPUT, LABEL, PRIMARY, chip } from "@/components/panelUi";
import { engineShouldWait } from "@/lib/compiler";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { inSource, withSource } from "@/lib/design/inSource";
import { axisError, bareExpr, CLEAN_COLORS, cleanColor, cleanReady, curveError, isClean } from "@/lib/graphs/clean";
import { evaluate, MAX_EXPR_LENGTH, parse } from "@/lib/graphs/expr";
import { figureNumber, previewFigure, previewSource, type FigurePreview } from "@/lib/graphs/figurePreview";
import { findGraphInSource } from "@/lib/graphs/paper";
import { graphToLatex } from "@/lib/graphs/pgf";
import { GRAPH_LIMITS, type DocumentGraphs, type FunctionSeries, type GraphSpec } from "@/lib/graphs/types";
import { insertSpot, spotNote } from "@/lib/latex/insertSpot";
import { useMenu } from "@/lib/keyboard";
import { spellOut } from "@/lib/tex/macros";

const newId = () => "g" + Math.random().toString(36).slice(2, 8);
const curve = (expr: string, i: number): FunctionSeries => ({ kind: "function", expr, label: "", color: CLEAN_COLORS[i % CLEAN_COLORS.length] });
const example = (): GraphSpec => ({ id: newId(), style: "clean", title: "", xLabel: "$x$", yLabel: "$y$", xMin: 0, xMax: 5, series: [curve("x^2", 0)] });

// ---------- the preview ----------

const POINTS: Record<string, number> = { in: 72.27, cm: 28.4528, mm: 2.84528, pt: 1 };
const inPoints = (length: string) => {
  const m = /^([\d.]+)\s*(in|cm|mm|pt)$/.exec(length);
  return m ? Number(m[1]) * POINTS[m[2]] : NaN;
};
// How long the paper's lines are, and how big its letters, in points.
function pageOf(design: DesignSettings, source: string) {
  const own = inSource(source);
  const d = withSource(design, own);
  const [w, h] = d.paperSize === "a4paper" ? [597.5, 845] : [614.3, 795];
  const across = (d.pageOrientation === "landscape" ? h : w) - 2 * inPoints(d.pageMargin);
  return { line: across > 100 && own.margins !== "by hand" ? across : 468, type: parseFloat(d.fontSize) || 12 };
}

// Half a formula, or an axis that ends before it starts: what was there before stays until it's whole. Everything
// else in the graph shows as it is.
function whole(now: GraphSpec, before: GraphSpec): GraphSpec {
  const series = now.series.map((s, i) => {
    if (s.kind !== "function" || curveError(s.expr) === null) return s;
    const was = before.series[i];
    const same = was?.kind === "function" && was.color === s.color && curveError(was.expr) === null;
    return { ...s, expr: same ? was.expr : "" };
  });
  const { xMin, xMax, yMin, yMax, xLog, yLog } = axisError(now) === null ? now : before;
  return { ...now, series, xMin, xMax, yMin, yMax, xLog, yLog };
}

// The figure as it will be in the paper. What's shown is the PDF; the drawing that stands in while TeX sets it is
// the same picture (components/CleanGraph.tsx), so typing shows at once.
function Preview({ graph, source, cursor, design }: { graph: GraphSpec; source: string; cursor: number | null; design: DesignSettings }) {
  const [seen, setSeen] = useState(graph);
  const [shown, setShown] = useState(() => whole(graph, graph));
  if (seen !== graph) {
    setSeen(graph);
    setShown(whole(graph, shown));
  }

  const figure = figureNumber(source, graph.id, cursor);
  const key = cleanReady(shown) ? previewSource(shown, source, figure) + JSON.stringify(design) : "";
  const [made, setMade] = useState<{ key: string; result: FigurePreview } | null>(null);
  const [drawn, setDrawn] = useState("");
  useEffect(() => {
    if (!key || engineShouldWait()) return;
    let over = false;
    const timer = setTimeout(() => {
      previewFigure(shown, source, figure, design).then((result) => !over && setMade({ key, result }), () => {});
    }, 350);
    return () => {
      over = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key is all of it
  }, [key]);

  const url = made?.result.ok ? made.result.pdfUrl : null;
  const isPdf = made?.key === key && url !== null && drawn === url;
  const { line, type } = pageOf(design, source);
  const words = { ...shown, title: spellOut(shown.title, source), xLabel: spellOut(shown.xLabel, source), yLabel: spellOut(shown.yLabel, source), series: shown.series.map((s) => ({ ...s, label: spellOut(s.label, source) })) };
  return (
    <div>
      <figure className="relative border border-rule px-[6%] py-5" style={{ background: design.backgroundColor, color: design.textColor }} data-preview={isPdf ? "pdf" : "drawing"}>
        <div className={isPdf ? "invisible absolute inset-x-[6%] top-5" : ""} aria-hidden={isPdf}>
          <CleanGraph graph={words} line={line} type={type} figure={figure} font={FONT_STACK[design.fontFamily]} />
        </div>
        {url && (
          <div className={isPdf ? "" : "invisible absolute inset-x-[6%] top-5"}>
            <PdfPicture url={url} maxWidth={1400} maxHeight={4000} onDrawn={() => setDrawn(url)} />
          </div>
        )}
      </figure>
      {made?.key === key && !made.result.ok && made.result.error && <p className={`mt-2 ${ERROR}`}>{made.result.error}</p>}
    </div>
  );
}

// ---------- the boxes ----------

// A number, or a sum that comes to one (2pi). onChange gets undefined for an empty box, and nothing until it can be read.
function NumberBox({ label, value, blank, onChange }: { label: string; value: number | undefined; blank: string; onChange: (n: number | undefined) => void }) {
  const [text, setText] = useState(value === undefined ? "" : String(Number(value.toPrecision(8))));
  const read = (t: string): number | undefined | null => {
    if (!t.trim()) return undefined;
    try {
      const n = evaluate(parse(t, []), 0);
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  };
  return (
    <input
      aria-label={label}
      aria-invalid={read(text) === null || undefined}
      value={text}
      placeholder={blank}
      maxLength={40}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      onChange={(e) => {
        setText(e.target.value);
        const n = read(e.target.value);
        if (n !== null) onChange(n);
      }}
      className={`${CODE} w-20! aria-invalid:border-error`}
    />
  );
}

function Swatch({ color, name, onPick }: { color: string; name: string; onPick: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useMenu(ref, open, () => setOpen(false));
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" aria-label={`Color of ${name}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-10 w-8 items-center justify-center">
        <span className="h-4 w-4" style={{ background: color }} />
      </button>
      {open && (
        <div data-menu className="absolute left-0 top-full z-20 flex @md:left-auto @md:right-0 border border-rule bg-panel px-1">
          {CLEAN_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${i + 1}`}
              aria-pressed={c === color}
              onClick={() => {
                onPick(c);
                setOpen(false);
              }}
              className="flex h-9 w-7 items-center justify-center"
            >
              <span className={`h-4 w-4 ${c === color ? "outline outline-1 outline-offset-2 outline-paper" : ""}`} style={{ background: c }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Editor({ graph, onChange }: { graph: GraphSpec; onChange: (g: GraphSpec) => void }) {
  const set = (patch: Partial<GraphSpec>) => onChange({ ...graph, ...patch });
  const curves = graph.series.filter((s): s is FunctionSeries => s.kind === "function");
  const setCurve = (i: number, patch: Partial<FunctionSeries>) => set({ series: curves.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const goTo = useRef<number | null>(null); // the row to type in next, once it's there
  useEffect(() => {
    if (goTo.current === null) return;
    boxes.current[goTo.current]?.focus();
    goTo.current = null;
  });
  const full = curves.length >= GRAPH_LIMITS.series;
  const add = () => {
    if (full) return;
    // The first color no other curve has.
    const color = CLEAN_COLORS.find((c) => !curves.some((o, i) => cleanColor(o, i) === c)) ?? CLEAN_COLORS[curves.length % CLEAN_COLORS.length];
    goTo.current = curves.length;
    set({ series: [...curves, { ...curve("", curves.length), color }] });
  };
  const remove = (i: number) => {
    const rest = curves.filter((_, j) => j !== i);
    goTo.current = Math.min(i, Math.max(0, rest.length - 1));
    set({ series: rest.length ? rest : [curve("", 0)] });
  };
  const problem = axisError(graph);

  const axis = (a: "x" | "y") => {
    const [min, max, log, label] = a === "x" ? (["xMin", "xMax", "xLog", "xLabel"] as const) : (["yMin", "yMax", "yLog", "yLabel"] as const);
    const isLog = graph[log] === true;
    const toggle = () => {
      if (isLog) return set({ [log]: undefined });
      // A log axis can't start at 0 or below: x starts two powers of ten under its end instead, y goes back to automatic.
      const low = graph[min] !== undefined && !(graph[min]! > 0);
      const top = graph[max] !== undefined && graph[max]! > 0 ? graph[max]! : 100;
      const patch = !low ? {} : a === "x" ? { xMin: 10 ** Math.floor(Math.log10(top / 100) + 1e-9), xMax: top } : { yMin: undefined, ...(top === graph.yMax ? {} : { yMax: undefined }) };
      set({ [log]: true, ...patch });
    };
    return (
      <div className="flex flex-wrap items-center gap-2" key={a}>
        <span className="w-4 font-mono text-[13px] text-soft">{a}</span>
        <NumberBox key={`${a}from${isLog}`} label={`${a} from`} value={graph[min]} blank={a === "x" ? (isLog ? "0.1" : "0") : "auto"} onChange={(n) => set({ [min]: n ?? (a === "x" ? (isLog ? 0.1 : 0) : undefined) })} />
        <span className="font-mono text-[12px] text-muted">to</span>
        <NumberBox key={`${a}to${isLog}`} label={`${a} to`} value={graph[max]} blank={a === "x" ? (isLog ? "100" : "5") : "auto"} onChange={(n) => set({ [max]: n ?? (a === "x" ? (isLog ? 100 : 5) : undefined) })} />
        <button type="button" aria-pressed={isLog} aria-label={`Log ${a} axis`} onClick={toggle} className={`${chip(isLog)} h-[38px]`}>
          log
        </button>
        <input aria-label={`${a} label`} value={graph[label]} maxLength={GRAPH_LIMITS.labelLength} placeholder={`${a} label`} onChange={(e) => set({ [label]: e.target.value })} className={`${INPUT} min-w-40 flex-1`} />
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Curves">
        <div className="flex flex-col gap-2">
          {curves.map((c, i) => {
            const error = curveError(c.expr);
            return (
              <div key={i}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <label className="flex min-w-0 basis-full items-center border border-rule transition-colors focus-within:border-accent has-[[aria-invalid]]:border-error @md:flex-[3] @md:basis-0">
                    <span className="shrink-0 pl-3 font-mono text-sm text-muted">y =</span>
                    <input
                      ref={(el) => {
                        boxes.current[i] = el;
                      }}
                      aria-label={`Curve ${i + 1}`}
                      aria-invalid={error !== null || undefined}
                      value={c.expr}
                      maxLength={MAX_EXPR_LENGTH}
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      onChange={(e) => setCurve(i, { expr: e.target.value })}
                      onBlur={() => bareExpr(c.expr) !== c.expr.trim() && setCurve(i, { expr: bareExpr(c.expr) })}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                        e.preventDefault();
                        if (i < curves.length - 1) boxes.current[i + 1]?.focus();
                        else add();
                      }}
                      className="min-w-0 flex-1 bg-transparent px-2 py-2 font-mono text-sm text-paper outline-none"
                    />
                  </label>
                  <Swatch color={cleanColor(c, i)} name={`curve ${i + 1}`} onPick={(color) => setCurve(i, { color })} />
                  <input aria-label={`Name of curve ${i + 1}`} value={c.label} maxLength={GRAPH_LIMITS.labelLength} placeholder="name in the legend" onChange={(e) => setCurve(i, { label: e.target.value })} className={`${INPUT} min-w-0 flex-1 @md:flex-[2]`} />
                  <button type="button" aria-label={`Remove curve ${i + 1}`} onClick={() => remove(i)} className="h-10 w-7 shrink-0 font-mono text-[15px] text-muted transition-colors hover:text-paper">
                    ×
                  </button>
                </div>
                {error && <p className={`mt-1 ${ERROR}`}>{error}</p>}
              </div>
            );
          })}
        </div>
        <button type="button" disabled={full} onClick={add} className={`${BUTTON} mt-2 w-full`}>
          {full ? `% max ${GRAPH_LIMITS.series} lines` : "+ add a line"}
        </button>
        <p className={`mt-2 ${HINT}`}>x^2, 3sin(2x), exp(-x/5), ln(x), sqrt(x). enter adds a line</p>
      </section>

      <section aria-label="Axes" className="flex flex-col gap-2">
        {axis("x")}
        {axis("y")}
        {problem && <p className={ERROR}>{problem}</p>}
      </section>

      <div className="flex items-center gap-3">
        <span className={`${LABEL} mb-0!`}>legend</span>
        <Choice options={[{ value: "under", label: "under" }, { value: "none", label: "none" }]} value={graph.legend ?? "under"} onPick={(legend) => set({ legend: legend === "none" ? "none" : undefined })} />
      </div>

      <label className="block">
        <span className={LABEL}>caption</span>
        <textarea rows={2} value={graph.title} maxLength={GRAPH_LIMITS.caption} onChange={(e) => set({ title: e.target.value.replace(/\n+/g, " ") })} className={`${INPUT} field-sizing-content min-h-16 resize-none leading-6`} />
      </label>
    </div>
  );
}

// ---------- the tab ----------

export default function GraphsPanel({
  graphs,
  color,
  onChange,
  onInsert,
  source,
  cursor,
  design,
  onUpdateInPaper,
}: {
  graphs: DocumentGraphs;
  color: string; // the document's field color (graphs made before the one style use it)
  onChange: (g: DocumentGraphs) => void;
  onInsert: (latex: string) => void;
  source: string; // the paper's LaTeX, to know which graphs are in it
  cursor: number | null; // where in it you were writing
  design: DesignSettings;
  onUpdateInPaper: (id: string, latex: string) => void;
}) {
  const [fresh, setFresh] = useState(example); // the next graph: kept here, not in the paper's own, until you change something
  const at = (g: GraphSpec) => findGraphInSource(source, g.id);
  const waiting = graphs.list.filter((g) => isClean(g) && !at(g)); // made, and not in the paper (or taken out of it)
  // In the paper's order; then the one you're making. (Older graphs that never went in are still shown.)
  const placed = graphs.list.filter((g) => !isClean(g) || at(g)).sort((a, b) => (at(a)?.start ?? Infinity) - (at(b)?.start ?? Infinity));
  const next = waiting.at(-1) ?? fresh;
  const all = [...placed, next];

  // First the figure the cursor is in, else the one you were making, else the last one in the paper.
  const [selectedId, setSelectedId] = useState(() => {
    const here = placed.find((g) => cursor !== null && at(g) && at(g)!.start <= cursor && cursor <= at(g)!.end);
    return (here ?? waiting.at(-1) ?? placed.filter(isClean).at(-1) ?? next).id;
  });
  const graph = all.find((g) => g.id === selectedId) ?? next;

  const save = (g: GraphSpec): DocumentGraphs => {
    if (graphs.list.some((old) => old.id === g.id)) return { ...graphs, list: graphs.list.map((old) => (old.id === g.id ? g : old)) };
    // No room left: the oldest one that isn't in the paper makes way.
    const drop = graphs.list.length >= GRAPH_LIMITS.graphs ? waiting[0]?.id : undefined;
    return { ...graphs, list: [...graphs.list.filter((old) => old.id !== drop), g] };
  };
  const change = (g: GraphSpec) => {
    setSelectedId(g.id);
    onChange(save(g));
  };

  const spot = at(graph);
  const goesTo = insertSpot(source, cursor);
  const ready = isClean(graph) && cleanReady(graph);
  const latex = ready ? graphToLatex(graph) : "";
  const upToDate = spot !== null && source.slice(spot.start, spot.end) === latex;
  const insert = () => {
    const kept = save(graph);
    // The paper's first graph is the one drawn beside it on discover.
    onChange({ ...kept, featuredId: kept.featuredId ?? (placed.length === 0 ? graph.id : null) });
    setFresh(example());
    onInsert(latex);
  };
  const full = placed.length >= GRAPH_LIMITS.graphs;

  return (
    <div className="flex h-full flex-col">
    <div className="@container min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto flex max-w-[720px] flex-col gap-6">
        {placed.length > 0 && (
          <nav aria-label="Graphs in this paper" className="flex flex-wrap gap-1.5">
            {all.map((g) =>
              g === next && full ? null : (
                <button key={g.id} type="button" aria-pressed={g.id === graph.id} onClick={() => setSelectedId(g.id)} className={chip(g.id === graph.id)}>
                  {g === next ? "+ new" : at(g) ? `figure ${figureNumber(source, g.id, null)}` : g.title.trim().slice(0, 30) || "not in the paper"}
                </button>
              ),
            )}
          </nav>
        )}
        {isClean(graph) ? (
          <>
            <Preview key={`preview ${graph.id}`} graph={graph} source={source} cursor={goesTo.at} design={design} />
            <Editor key={graph.id} graph={graph} onChange={change} />
          </>
        ) : (
          <>
            <div className="locus-ground border border-rule px-4 py-5">
              <GraphView graph={graph} color={color} />
            </div>
            <p className={HINT}>% made with an older version; edit it in the latex</p>
          </>
        )}
      </div>
    </div>
    {isClean(graph) && (
      <div className="shrink-0 border-t border-rule px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-[720px]">
          <button type="button" disabled={!ready || upToDate} onClick={() => (spot ? onUpdateInPaper(graph.id, latex) : insert())} className={`${PRIMARY} w-full`}>
            {spot ? "\\update" : "\\insert"}
          </button>
          <p className={`mt-2 ${HINT}`} data-goes>
            {spot ? `% ${upToDate ? "is" : "stays"} at line ${source.slice(0, spot.start).split("\n").length}` : spotNote(goesTo)}
          </p>
        </div>
      </div>
    )}
    </div>
  );
}
