// Turns statistics series into the two basic kinds (function, data) that GraphView and pgf draw.
// Both call this, so the site and the PDF always match.
import { DISTRIBUTIONS, boxStats, distributionProblem, histogram, linearFit, pdf, pmf } from "./stats";
import { evaluate, parse } from "./expr";
import type {
  BasicSeries,
  BoxPlotSeries,
  DistributionSeries,
  GraphSpec,
  HistogramSeries,
  ParametricSeries,
  PiecewiseSeries,
  PolarSeries,
  Series,
  VectorFieldSeries,
  SeriesStyle,
} from "./types";

// Drawing hints. Only expandGraph sets these (they are never stored).
export type DrawHints = {
  slot: number; // which of the author's series this came from: decides its default color
  quiet?: boolean; // no legend entry (helper pieces: shading, box parts)
  closed?: boolean; // fill the shape itself (a box), not down to the x axis
  noLine?: boolean; // fill only, no outline (shading)
  fillOpacity?: number; // default 0.12
  domain?: [number, number]; // formulas: draw only for x in [a, b] (piecewise)
  vectors?: [number, number, number, number][]; // vector field arrows: start (x, y) and change (dx, dy), in graph units
  flow?: { fx: string; fy: string }; // vector fields: the field itself, so points graphs can follow it (lib/graphs/points.ts)
  fit?: boolean; // a trend line worked out from data: points graphs draw it as a fine dotted trail
};
export type ExpandedSeries = BasicSeries & DrawHints;
export type ExpandedGraph = Omit<GraphSpec, "series"> & { series: ExpandedSeries[]; categories?: string[] };

const SAMPLES = 200; // a curve = 201 points
const MAX_BARS = 500;

// Short number text for formulas: 2.500000 → "2.5".
export const fmt = (n: number) => String(Number(n.toFixed(6)));

// Only the look settings, never the statistics fields.
function styleOf(s: Series): SeriesStyle {
  const { color, width, dash, fill, marker, markerSize, pointColors, spectrum } = s;
  return { color, width, dash, fill, marker, markerSize, pointColors, spectrum };
}

function sample(s: DistributionSeries, a: number, b: number, n: number) {
  const points: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n;
    const y = pdf(s.dist, s.params, x);
    if (Number.isFinite(y)) points.push([x, y]); // skips spots where the curve shoots to infinity
  }
  return points;
}

function expandDistribution(s: DistributionSeries, slot: number, xMin: number, xMax: number): ExpandedSeries[] {
  const base = { ...styleOf(s), kind: "data" as const, label: s.label, slot };
  if (distributionProblem(s.dist, s.params)) return [{ ...base, style: "line", points: [] }]; // bad settings: draw nothing
  if (DISTRIBUTIONS[s.dist].discrete) {
    const points: [number, number][] = [];
    for (let k = Math.max(0, Math.ceil(xMin)); k <= xMax && points.length < MAX_BARS; k++) {
      const y = pmf(s.dist, s.params, k);
      if (Number.isFinite(y)) points.push([k, y]);
    }
    return [{ ...base, style: "bar", points }];
  }
  const out: ExpandedSeries[] = [{ ...base, style: "line", marker: "none", fill: s.fill !== false, points: sample(s, xMin, xMax, SAMPLES) }];
  if (s.shade) {
    const a = Math.max(Math.min(s.shade.from, s.shade.to), xMin);
    const b = Math.min(Math.max(s.shade.from, s.shade.to), xMax);
    if (b > a) {
      out.push({ ...base, label: "", style: "line", marker: "none", fill: true, points: sample(s, a, b, 100), quiet: true, noLine: true, fillOpacity: 0.4 });
    }
  }
  return out;
}

function expandHistogram(s: HistogramSeries, slot: number): ExpandedSeries {
  const h = histogram(s.values, s.binWidth, s.density === true);
  const points = h ? h.centers.map((c, i) => [c, h.heights[i]] as [number, number]) : [];
  return { ...styleOf(s), kind: "data", style: "bar", points, barWidth: h?.width, label: s.label, slot };
}

// The k-th of m box-plot series: one box per group, around x = 1, 2, 3, …
function expandBoxes(s: BoxPlotSeries, slot: number, k: number, m: number): ExpandedSeries[] {
  const half = 0.32 / m;
  const out: ExpandedSeries[] = [];
  const piece = (style: "line" | "scatter", points: [number, number][], extra: Partial<ExpandedSeries> = {}) =>
    out.push({ ...styleOf(s), pointColors: undefined, kind: "data", style, points, marker: "none", label: out.length === 0 ? s.label : "", slot, quiet: out.length > 0, ...extra } as ExpandedSeries);
  s.groups.forEach((g, j) => {
    const st = boxStats(g.values);
    if (!st) return;
    const x = j + 1 + (k - (m - 1) / 2) * (0.8 / m);
    piece("line", [[x - half, st.q1], [x + half, st.q1], [x + half, st.q3], [x - half, st.q3], [x - half, st.q1]], { fill: true, closed: true, fillOpacity: 0.22 }); // the box: Q1 to Q3
    piece("line", [[x - half, st.median], [x + half, st.median]]); // median
    piece("line", [[x, st.q3], [x, st.high]]); // upper whisker
    piece("line", [[x, st.q1], [x, st.low]]); // lower whisker
    piece("line", [[x - half / 2, st.high], [x + half / 2, st.high]]); // whisker caps
    piece("line", [[x - half / 2, st.low], [x + half / 2, st.low]]);
    if (st.outliers.length) piece("scatter", st.outliers.map((y) => [x, y] as [number, number]), { marker: s.marker === "none" ? "circle" : s.marker });
  });
  return out;
}

const CURVE_SAMPLES = 400; // parametric and polar curves bend a lot, so more points

// Any curve given by a parameter: point(value) → [x, y], or null where it's undefined.
function trace(from: number, to: number, point: (v: number) => [number, number]) {
  const points: [number, number][] = [];
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const [x, y] = point(from + ((to - from) * i) / CURVE_SAMPLES);
    if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
  }
  return points;
}

// x(t), y(t). A formula that doesn't parse draws nothing (the editor shows why).
function expandParametric(s: ParametricSeries, slot: number): ExpandedSeries {
  const base = { ...styleOf(s), kind: "data" as const, style: "line" as const, marker: "none" as const, fill: false, label: s.label, slot };
  try {
    const fx = parse(s.xExpr, ["t"]);
    const fy = parse(s.yExpr, ["t"]);
    return { ...base, points: trace(s.tMin, s.tMax, (t) => [evaluate(fx, t), evaluate(fy, t)]) };
  } catch {
    return { ...base, points: [] };
  }
}

// r(θ):  x = r cos θ,  y = r sin θ.
function expandPolar(s: PolarSeries, slot: number): ExpandedSeries {
  const base = { ...styleOf(s), kind: "data" as const, style: "line" as const, marker: "none" as const, fill: false, label: s.label, slot };
  try {
    const fr = parse(s.expr, ["theta", "t"]);
    return {
      ...base,
      points: trace(s.thetaMin, s.thetaMax, (th) => {
        const r = evaluate(fr, th);
        return [r * Math.cos(th), r * Math.sin(th)];
      }),
    };
  } catch {
    return { ...base, points: [] };
  }
}

// One formula per piece, each drawn only on its own stretch of x.
function expandPiecewise(s: PiecewiseSeries, slot: number, xMin: number, xMax: number): ExpandedSeries[] {
  const out: ExpandedSeries[] = [];
  for (const pc of s.pieces) {
    const a = Math.max(Math.min(pc.from, pc.to), xMin);
    const b = Math.min(Math.max(pc.from, pc.to), xMax);
    if (!(b > a)) continue; // piece is off-screen
    try {
      parse(pc.expr);
    } catch {
      continue; // broken piece: skipped (the editor shows why)
    }
    out.push({ ...styleOf(s), pointColors: undefined, kind: "function", expr: pc.expr, label: out.length === 0 ? s.label : "", slot, quiet: out.length > 0, domain: [a, b] });
  }
  return out;
}

// F = (fx, fy) on an n × n grid. Arrow length ∝ |F| (longest = 85% of a cell), or all equal when normalize is on.
function expandVectorField(s: VectorFieldSeries, slot: number, g: GraphSpec, xMin: number, xMax: number): ExpandedSeries {
  const base = { ...styleOf(s), pointColors: undefined, kind: "data" as const, style: "scatter" as const, marker: "none" as const, label: s.label, slot, quiet: true, flow: { fx: s.fx, fy: s.fy } };
  const span = xMax - xMin;
  const yLo = g.yMin ?? (g.yMax !== undefined ? g.yMax - span : xMin); // blank y: a square window, same width as x
  const yHi = g.yMax ?? yLo + span;
  let fx, fy;
  try {
    fx = parse(s.fx, ["x"], ["y"]);
    fy = parse(s.fy, ["x"], ["y"]);
  } catch {
    return { ...base, points: [], vectors: [] }; // the editor shows why
  }
  if (!(yHi > yLo)) return { ...base, points: [], vectors: [] };
  const n = Math.max(4, Math.min(25, Math.round(s.density)));
  const hx = span / n;
  const hy = (yHi - yLo) / n;
  const raw: [number, number, number, number][] = [];
  let maxLen = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = xMin + (i + 0.5) * hx; // cell centers
      const y = yLo + (j + 0.5) * hy;
      const u = evaluate(fx, x, y);
      const v = evaluate(fy, x, y);
      const len = Math.hypot(u, v);
      if (!Number.isFinite(len) || len === 0) continue;
      maxLen = Math.max(maxLen, len);
      raw.push([x, y, u, v]);
    }
  }
  const cell = 0.85 * Math.min(hx, hy);
  const vectors = raw.map(([x, y, u, v]): [number, number, number, number] => {
    const k = s.normalize ? cell / Math.hypot(u, v) : cell / maxLen;
    return [x - (u * k) / 2, y - (v * k) / 2, u * k, v * k]; // centered on its grid point
  });
  const points = vectors.flatMap(([x, y, dx, dy]): [number, number][] => [[x, y], [x + dx, y + dy]]); // so the y-range fits the arrows
  return { ...base, points, vectors };
}

export function expandGraph(g: GraphSpec): ExpandedGraph {
  const boxSeries = g.series.filter((s): s is BoxPlotSeries => s.kind === "boxplot");
  let { xMin, xMax } = g;
  let categories: string[] | undefined;
  if (boxSeries.length > 0) {
    // box plots: one slot per group, labelled with the group names
    const n = Math.max(1, ...boxSeries.map((b) => b.groups.length));
    xMin = 0.5;
    xMax = n + 0.5;
    categories = Array.from({ length: n }, (_, j) => boxSeries.find((b) => b.groups[j])?.groups[j].name ?? "");
  }

  const series: ExpandedSeries[] = [];
  const trends: ExpandedSeries[] = [];
  let boxIndex = 0;
  g.series.forEach((s, slot) => {
    if (s.kind === "distribution") series.push(...expandDistribution(s, slot, xMin, xMax));
    else if (s.kind === "histogram") series.push(expandHistogram(s, slot));
    else if (s.kind === "boxplot") series.push(...expandBoxes(s, slot, boxIndex++, boxSeries.length));
    else if (s.kind === "parametric") series.push(expandParametric(s, slot));
    else if (s.kind === "polar") series.push(expandPolar(s, slot));
    else if (s.kind === "piecewise") series.push(...expandPiecewise(s, slot, xMin, xMax));
    else if (s.kind === "vectorfield") series.push(expandVectorField(s, slot, g, xMin, xMax));
    else if (s.kind === "surface" || s.kind === "curve3d") return; // 3D: drawn by Graph3D, not here
    else if (s.kind === "data" && s.trend === "linear") {
      series.push({ ...s, trend: undefined, slot });
      const fit = linearFit(s.points);
      if (fit) {
        trends.push({
          kind: "function",
          expr: `${fmt(fit.slope)}*x + (${fmt(fit.intercept)})`,
          label: `linear fit ($R^2 = ${fit.r2.toFixed(3)}$)`, // LaTeX math: only the PDF shows legends
          color: s.color,
          width: 2,
          dash: "dashed",
          fill: false,
          slot,
          fit: true,
        });
      }
    } else series.push({ ...s, slot });
  });
  return { ...g, xMin, xMax, categories, series: [...series, ...trends] };
}
