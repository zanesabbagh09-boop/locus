// Turns statistics series into the two basic kinds (function, data) that GraphView and pgf draw.
// Both call this, so the site and the PDF always match.
import { DISTRIBUTIONS, distributionProblem, histogram, linearFit, pdf, pmf } from "./stats";
import type { BasicSeries, DataSeries, DistributionSeries, GraphSpec, HistogramSeries, Series, SeriesStyle } from "./types";

export type ExpandedGraph = Omit<GraphSpec, "series"> & { series: BasicSeries[] };

const SAMPLES = 200; // a curve = 201 points
const MAX_BARS = 500;

// Short number text for formulas: 2.500000 → "2.5".
export const fmt = (n: number) => String(Number(n.toFixed(6)));

// Only the look settings, never the statistics fields.
function styleOf(s: Series): SeriesStyle {
  const { color, width, dash, fill, marker, markerSize, pointColors } = s;
  return { color, width, dash, fill, marker, markerSize, pointColors };
}

function expandDistribution(s: DistributionSeries, xMin: number, xMax: number): DataSeries {
  const base = { ...styleOf(s), kind: "data" as const, label: s.label };
  if (distributionProblem(s.dist, s.params)) return { ...base, style: "line", points: [] }; // bad settings: draw nothing

  const points: [number, number][] = [];
  if (DISTRIBUTIONS[s.dist].discrete) {
    // counts: one bar at each whole number 0, 1, 2, … inside the window
    for (let k = Math.max(0, Math.ceil(xMin)); k <= xMax && points.length < MAX_BARS; k++) {
      const y = pmf(s.dist, s.params, k);
      if (Number.isFinite(y)) points.push([k, y]);
    }
    return { ...base, style: "bar", points };
  }
  for (let i = 0; i <= SAMPLES; i++) {
    const x = xMin + ((xMax - xMin) * i) / SAMPLES;
    const y = pdf(s.dist, s.params, x);
    if (Number.isFinite(y)) points.push([x, y]); // skips spots where the curve shoots to infinity
  }
  return { ...base, style: "line", marker: "none", fill: s.fill !== false, points };
}

function expandHistogram(s: HistogramSeries): DataSeries {
  const h = histogram(s.values, s.bins, s.density === true);
  const points = h ? h.centers.map((c, i) => [c, h.heights[i]] as [number, number]) : [];
  return { ...styleOf(s), kind: "data", style: "bar", points, barWidth: h?.width, label: s.label };
}

export function expandGraph(g: GraphSpec): ExpandedGraph {
  const series: BasicSeries[] = [];
  const trends: BasicSeries[] = []; // added last, so default colors of the other series don't shift
  for (const s of g.series) {
    if (s.kind === "distribution") series.push(expandDistribution(s, g.xMin, g.xMax));
    else if (s.kind === "histogram") series.push(expandHistogram(s));
    else if (s.kind === "data" && s.trend === "linear") {
      series.push({ ...s, trend: undefined });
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
        });
      }
    } else series.push(s);
  }
  return { ...g, series: [...series, ...trends] };
}
