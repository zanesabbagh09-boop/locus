// The one style every new graph has (style "clean"): two axis lines with a small arrow each, small ticks, one solid
// line per curve, the legend under it. What the PDF (pgfplots) and the screen (components/CleanGraph.tsx) must agree
// on is worked out once, here: the window, where the ticks are and what they say. The PDF is told all of it, and
// left to choose none of it, so the two are the same picture.
// Graphs made before this keep their own style and their own code (lib/graphs/pgf.ts, components/GraphView.tsx).
import { parse, toPgf } from "./expr";
import { prepareGraph } from "./range";
import { texFromText } from "@/lib/tex/plainText";
import type { FunctionSeries, GraphSpec } from "./types";

export const isClean = (g: Pick<GraphSpec, "style">) => g.style === "clean";

// New curves take these in turn.
export const CLEAN_COLORS = ["#e0403a", "#2f7fe0", "#3fa34d", "#e8a317", "#8a5bd6", "#16a0a0", "#d8559b", "#8c8c8c"];

const isHex = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);
export const cleanColor = (s: { color?: string }, i: number) => (isHex(s.color) ? s.color : CLEAN_COLORS[i % CLEAN_COLORS.length]);

// "y = x^2" is typed as often as "x^2".
export const bareExpr = (typed: string) => typed.replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i, "").trim();

// Why a curve can't be drawn, in a few words (null: it can, or its box is still empty).
export function curveError(typed: string): string | null {
  const expr = bareExpr(typed);
  if (!expr) return null;
  try {
    parse(expr);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message.charAt(0).toLowerCase() + e.message.slice(1) : "that isn't a formula";
  }
}

export function axisError(g: GraphSpec): string | null {
  if (!(g.xMax > g.xMin)) return "x to must be more than x from";
  if (g.xLog && !(g.xMin > 0)) return "a log x axis starts above 0";
  if (g.yLog && ((g.yMin !== undefined && !(g.yMin > 0)) || (g.yMax !== undefined && !(g.yMax > 0)))) return "a log y axis starts above 0";
  if (g.yMin !== undefined && g.yMax !== undefined && !(g.yMax > g.yMin)) return "y to must be more than y from";
  return null;
}

type Curve = FunctionSeries & { color: string };
// The curves with a formula in them (an empty row is a row you haven't got to yet), each with its color.
export const curvesOf = (g: GraphSpec): Curve[] =>
  g.series.flatMap((s, i) => (s.kind === "function" && bareExpr(s.expr) ? [{ ...s, expr: bareExpr(s.expr), color: cleanColor(s, i) }] : []));

export const cleanReady = (g: GraphSpec) => curvesOf(g).length > 0 && axisError(g) === null && g.series.every((s) => s.kind === "function" && curveError(s.expr) === null);

// ---------- ticks ----------

// at: where. text: what it says; sup: a raised part after it (10 to a power).
export type Tick = { at: number; text: string; sup?: string };
export type Axis = { log: boolean; from: number; to: number; min: number; max: number; ticks: Tick[]; minor: number[] };

const tidy = (v: number) => Number(v.toPrecision(12));
const sig = (v: number) => String(Number(v.toPrecision(6)));

function niceStep(raw: number) {
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}

function evenTicks(from: number, to: number, percent: boolean): Tick[] {
  const span = to - from;
  // Days of a year and degrees of a turn are cut in quarters, as anyone would by hand.
  const quarters = from === 0 && (to === 365 || to === 360);
  const step = quarters ? 90 : niceStep(span / 5);
  const at: number[] = [];
  for (let k = Math.ceil(from / step - 1e-9); k * step <= to + span * 1e-9 && at.length < 40; k++) at.push(tidy(k * step) || 0);
  if (quarters && to === 365) at[at.length - 1] = 365;
  // Millions and millionths: every number on the axis over the same power of ten.
  const most = Math.max(...at.map(Math.abs), 0);
  let power = most >= 1e5 || (most > 0 && most < 1e-3) ? Math.floor(Math.log10(most) + 1e-9) : 0;
  if (power && most / 10 ** power < 2) power--; // (2, 4, … 10 million, not 0.2, 0.4, … 1)
  return at.map((v) => {
    if (power && v !== 0) return { at: v, text: `${sig(v / 10 ** power)}×10`, sup: String(power) };
    return { at: v, text: `${sig(v)}${percent ? "%" : ""}` };
  });
}

const logText = (v: number, percent: boolean): Omit<Tick, "at"> => {
  if (percent && v >= 1e-6 && v <= 1e6) return { text: `${Number(v.toPrecision(6)).toFixed(Math.max(0, -Math.floor(Math.log10(v) + 1e-9)))}%` };
  if (v >= 1e-4 && v < 1e5) return { text: sig(v) };
  const k = Math.floor(Math.log10(v) + 1e-9);
  const m = tidy(v / 10 ** k);
  return { text: m === 1 ? "10" : `${sig(m)}×10`, sup: String(k) };
};

// Powers of ten, with 2 to 9 of each between them as small ticks. (lo, hi: where the curves are.)
function logTicks(min: number, max: number, lo: number, hi: number, percent: boolean): { ticks: Tick[]; minor: number[] } {
  const inside = (v: number) => v >= min * (1 - 1e-9) && v <= max * (1 + 1e-9);
  const decades: number[] = [];
  for (let k = Math.ceil(Math.log10(min) - 1e-9); k <= Math.floor(Math.log10(max) + 1e-9); k++) decades.push(k);
  const label = (v: number): Tick => ({ at: v, ...logText(v, percent) });
  const all: number[] = [];
  for (let k = Math.floor(Math.log10(min)) - 1; k <= Math.log10(max) + 1; k++) for (let m = 1; m < 10; m++) all.push(tidy(m * 10 ** k));
  if (decades.length > 7) {
    const every = Math.ceil(decades.length / 6);
    return { ticks: decades.filter((k) => k % every === 0).map((k) => label(tidy(10 ** k))), minor: decades.filter((k) => k % every !== 0).map((k) => tidy(10 ** k)) };
  }
  let at = decades.map((k) => tidy(10 ** k));
  if (at.length < 2) at = all.filter((v) => inside(v) && [1, 2, 5].includes(Math.round(v / 10 ** Math.floor(Math.log10(v) + 1e-9))));
  if (at.length < 2) return { ticks: evenTicks(min, max, percent), minor: [] };
  const [a, b] = [Math.min(lo, at[0]), Math.max(hi, at[at.length - 1])];
  return { ticks: at.map(label), minor: all.filter((v) => inside(v) && v >= a * (1 - 1e-9) && v <= b * (1 + 1e-9) && !at.includes(v)) };
}

// ---------- the layout ----------

export type CleanLayout = {
  x: Axis;
  y: Axis;
  curves: { curve: Curve; segments: [number, number][][]; breaks: boolean }[];
};

const isPercent = (label: string) => /%|\bpercent\b/i.test(label);

export function cleanLayout(asked: GraphSpec): CleanLayout {
  const curves = curvesOf(asked).filter((c) => curveError(c.expr) === null);
  const g: GraphSpec = { ...asked, yLabelDir: undefined, scale: "free", series: curves.map((c) => ({ kind: "function", expr: c.expr, label: c.label, fill: false })) };
  const first = prepareGraph(g);
  const [xLog, yLog] = [first.xLog, first.yLog];
  const lg = Math.log10;

  // x: from where you said to where you said, and the line goes on a little so its arrow clears the last tick.
  const [from, to] = [first.xMin, first.xMax];
  const past = (a: number, b: number, share: number, log: boolean) => (log ? 10 ** (lg(b) + (lg(b) - lg(a)) * share) : b + (b - a) * share);
  const x: Axis = { log: xLog, from, to, min: from, max: past(from, to, 0.04, xLog), ticks: [], minor: [] };
  Object.assign(x, xLog ? logTicks(from, to, from, to, isPercent(g.xLabel)) : { ticks: evenTicks(from, to, isPercent(g.xLabel)) });

  // y: where the curves are (prepareGraph leaves a twelfth of the window over each end: taken back off), unless you said.
  const [m0, m1] = [first.yMin, first.yMax];
  const auto = prepareGraph({ ...g, yMin: undefined, yMax: undefined });
  let [lo, hi] = yLog
    ? [10 ** (lg(auto.yMin) + (lg(auto.yMax) - lg(auto.yMin)) / 12), 10 ** (lg(auto.yMax) - (lg(auto.yMax) - lg(auto.yMin)) / 12)]
    : [auto.yMin + (auto.yMax - auto.yMin) / 12, auto.yMax - (auto.yMax - auto.yMin) / 12];
  if (g.yMin !== undefined && m0 === g.yMin) lo = g.yMin;
  if (g.yMax !== undefined && m1 === g.yMax) hi = g.yMax;
  if (!(hi > lo)) hi = yLog ? lo * 10 : lo + 1;
  let [min, max, last] = [lo, hi, hi];
  if (yLog) {
    // An end close to a power of ten goes to it, so the axis starts and stops on a number.
    let first = lo;
    if (g.yMin === undefined && lg(lo) - Math.floor(lg(lo) + 1e-9) < 0.4) first = 10 ** Math.floor(lg(lo) + 1e-9);
    if (g.yMax === undefined && Math.ceil(lg(hi) - 1e-9) - lg(hi) < 0.4) last = 10 ** Math.ceil(lg(hi) - 1e-9);
    if (!(last > first * 1.0001)) last = first * 10;
    const span = lg(last) - lg(first);
    min = g.yMin === undefined ? 10 ** (lg(first) - span * 0.05) : lo;
    max = 10 ** (lg(last) + span * 0.14);
  } else {
    const span = hi - lo;
    if (g.yMin === undefined) min = lo >= -span * 1e-9 && lo <= hi * 0.3 ? 0 : lo - span * 0.06;
    max = hi + (hi - min) * 0.07;
    if (g.yMax === undefined) last = hi + (hi - min) * 0.02;
  }
  const y: Axis = { log: yLog, from: lo, to: hi, min, max, ticks: [], minor: [] };
  Object.assign(y, yLog ? logTicks(min, last, lo, hi, isPercent(g.yLabel)) : { ticks: evenTicks(min, last, isPercent(g.yLabel)) });

  const drawn = prepareGraph({ ...g, yMin: min, yMax: max }, 400);
  return {
    x,
    y,
    curves: drawn.series.flatMap((p) => {
      const curve = curves[p.s.slot];
      return curve ? [{ curve, segments: p.segments, breaks: p.breaks }] : [];
    }),
  };
}

export const legendOf = (g: GraphSpec): { name: string; color: string }[] =>
  g.legend === "none" ? [] : curvesOf(g).flatMap((c) => (c.label.trim() ? [{ name: c.label.trim(), color: c.color }] : []));

// ---------- the PDF ----------

const TEXT = "locustext"; // the paper's text color, from its design file (black in a .tex compiled without it)
const list = (values: number[]) => values.map(sig).join(",");
const tickTex = (t: Tick) => {
  const text = t.text.replace(/^-/, "$-$").replace("%", "\\%");
  if (t.sup === undefined) return text;
  return `$${t.text.replace("×", "\\cdot ")}^{${t.sup}}$`;
};

// How wide the plot is, as a share of the text: the numbers and the label on the left have to fit in the line too.
export function plotShare(y: Axis) {
  const longest = Math.max(0, ...y.ticks.map((t) => t.text.length + (t.sup?.length ?? 0) * 0.7));
  return longest > 5.5 ? 0.92 : longest > 3 ? 0.96 : 0.97;
}

function axisTex(name: "x" | "y", a: Axis): string[] {
  const majors = a.ticks.map((t) => t.at);
  return [
    `      ${a.log ? `${name}mode=log, log basis ${name}=10, ` : ""}${name}min=${sig(a.min)}, ${name}max=${sig(a.max)},`,
    `      ${name}tick={${list(majors)}}, ${name}ticklabels={${a.ticks.map((t) => (/[,=]/.test(tickTex(t)) ? `{${tickTex(t)}}` : tickTex(t))).join(",")}},`,
    ...(a.log ? [`      minor ${name}tick={${list(a.minor)}},`] : []),
  ];
}

// The figure as it goes into the paper. Everything drawn is inside the one tikzpicture (lib/compiler/figures.ts
// compiles that on its own), with its colors defined just before it.
export function cleanToLatex(g: GraphSpec): string {
  const { x, y, curves } = cleanLayout(g);
  const legend = legendOf(g);
  const names = new Map([...new Set(curves.map((c) => c.curve.color.slice(1).toUpperCase()))].map((h, i) => [h, `lc${g.id}${i}`]));
  const span = y.max - y.min;
  const plots = curves.flatMap(({ curve, segments, breaks }) => {
    const named = legend.length > 0 && curve.label.trim() !== "";
    const opts = [names.get(curve.color.slice(1).toUpperCase())!, "very thick", "mark=none", ...(named || legend.length === 0 ? [] : ["forget plot"])];
    // In one piece: the formula itself, easy to read and to change by hand. In pieces (tan x, 1/x): the points, with
    // a gap between the pieces, so there's no wall where it jumps.
    const body = breaks
      ? `coordinates {${segments.map((s) => s.map(([a, b]) => `(${sig(a)},${sig(b)})`).join(" ")).join("\n\n        ")}}`
      : `{${toPgf(parse(curve.expr))}}`;
    if (breaks) opts.push("empty line=jump");
    else opts.push(`domain=${sig(x.from)}:${sig(x.to)}`, "samples=200", ...(y.log ? [] : [`restrict y to domain=${sig(y.min - 5 * span)}:${sig(y.max + 5 * span)}`]));
    return [`      \\addplot[${opts.join(", ")}] ${body};`, ...(named ? [`      \\addlegendentry{${texFromText(curve.label.trim())}}`] : [])];
  });
  // The legend hangs under the axis label: lower when there is one.
  const drop = g.xLabel.trim() ? "2.85em" : "1.65em";
  return [
    "\\begin{figure}[!htbp]",
    "  \\centering",
    `  \\providecolor{${TEXT}}{HTML}{000000}`,
    ...[...names].map(([h, name]) => `  \\definecolor{${name}}{HTML}{${h}}`),
    "  \\begin{tikzpicture}",
    "    \\begin{axis}[",
    `      width=${plotShare(y)}\\linewidth, height=7cm, axis lines=left, scaled ticks=false,`,
    `      axis line style={draw=${TEXT}}, tick style={draw=${TEXT}}, label style={text=${TEXT}}, tick label style={text=${TEXT}},`,
    `      xlabel={${texFromText(g.xLabel.trim())}}, ylabel={${texFromText(g.yLabel.trim())}},`,
    ...axisTex("x", x),
    ...axisTex("y", y),
    ...(legend.length
      ? [`      legend style={at={(0.5,0)}, yshift=-${drop}, anchor=north, draw=none, fill=none, text=${TEXT}, legend columns=${Math.min(2, legend.length)}, /tikz/every even column/.append style={column sep=1em}},`]
      : []),
    "    ]",
    ...plots,
    "    \\end{axis}",
    "  \\end{tikzpicture}",
    ...(g.title.trim() ? [`  \\caption{${texFromText(g.title.trim())}}`] : []),
    `  \\label{fig:${g.id}}`,
    "\\end{figure}",
  ].join("\n");
}
