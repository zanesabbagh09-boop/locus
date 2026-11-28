import { DISTRIBUTIONS } from "./stats";
import { GRAPH_LIMITS, type DistributionName, type GraphSpec, type Series, type SeriesStyle } from "./types";

// Published graphs come from other people. Anything malformed is dropped and sizes are capped,
// so one broken graph can never break Discover for everyone.
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const str = (v: unknown, max: number = GRAPH_LIMITS.labelLength) => (typeof v === "string" ? v.slice(0, max) : "");

export function sanitizeGraph(raw: unknown): GraphSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const g = raw as Record<string, unknown>;
  const xMin = num(g.xMin);
  const xMax = num(g.xMax);
  if (xMin === undefined || xMax === undefined || !(xMax > xMin) || !Array.isArray(g.series)) return null;

  const series: Series[] = [];
  for (const s of g.series.slice(0, GRAPH_LIMITS.series)) {
    if (!s || typeof s !== "object") continue;
    const r = s as Record<string, unknown>;
    const style: SeriesStyle = {
      color: typeof r.color === "string" ? r.color : undefined, // only #RRGGBB is ever drawn (checked when drawing)
      width: num(r.width),
      markerSize: num(r.markerSize),
      dash: r.dash === "dashed" || r.dash === "dotted" ? r.dash : undefined,
      fill: typeof r.fill === "boolean" ? r.fill : undefined,
      marker: r.marker === "square" || r.marker === "triangle" || r.marker === "none" ? r.marker : undefined,
      pointColors: Array.isArray(r.pointColors)
        ? r.pointColors.filter((c): c is string => typeof c === "string").slice(0, GRAPH_LIMITS.points)
        : undefined,
    };
    if (r.kind === "function" && typeof r.expr === "string") {
      series.push({ kind: "function", expr: r.expr.slice(0, 200), label: str(r.label), ...style });
    } else if (r.kind === "data" && Array.isArray(r.points) && (r.style === "line" || r.style === "scatter" || r.style === "bar")) {
      const points = r.points
        .filter((p): p is [number, number] => Array.isArray(p) && num(p[0]) !== undefined && num(p[1]) !== undefined)
        .slice(0, GRAPH_LIMITS.points)
        .map((p) => [p[0], p[1]] as [number, number]);
      const trend = r.trend === "linear" ? "linear" : undefined;
      // error bars: one [down, up] pair per point, both made positive
      const errors = Array.isArray(r.errors)
        ? r.errors
            .slice(0, points.length)
            .map((e): [number, number] => (Array.isArray(e) ? [Math.abs(num(e[0]) ?? 0), Math.abs(num(e[1]) ?? 0)] : [0, 0]))
        : undefined;
      series.push({ kind: "data", style: r.style, points, label: str(r.label), trend, errors, ...style }); // barWidth never stored
    } else if (r.kind === "distribution" && typeof r.dist === "string" && Object.hasOwn(DISTRIBUTIONS, r.dist)) {
      const dist = r.dist as DistributionName;
      const given = r.params && typeof r.params === "object" ? (r.params as Record<string, unknown>) : {};
      const params: Record<string, number> = {};
      for (const p of DISTRIBUTIONS[dist].params) {
        const v = num(given[p.key]); // keep only the settings this curve actually has
        if (v !== undefined) params[p.key] = v;
      }
      const sh = r.shade && typeof r.shade === "object" ? (r.shade as Record<string, unknown>) : null;
      const from = num(sh?.from);
      const to = num(sh?.to);
      const shade = from !== undefined && to !== undefined ? { from, to } : undefined;
      series.push({ kind: "distribution", dist, params, shade, label: str(r.label), ...style });
    } else if (r.kind === "histogram" && Array.isArray(r.values)) {
      const values = r.values.filter((v): v is number => num(v) !== undefined).slice(0, GRAPH_LIMITS.values);
      const bins = Math.max(1, Math.min(50, Math.round(num(r.bins) ?? 10)));
      series.push({ kind: "histogram", values, bins, density: r.density === true ? true : undefined, label: str(r.label), ...style });
    } else if (r.kind === "boxplot" && Array.isArray(r.groups)) {
      const groups = r.groups
        .filter((gr): gr is Record<string, unknown> => !!gr && typeof gr === "object")
        .slice(0, GRAPH_LIMITS.groups)
        .map((gr) => ({
          name: str(gr.name, 40),
          values: Array.isArray(gr.values) ? gr.values.filter((v): v is number => num(v) !== undefined).slice(0, GRAPH_LIMITS.points) : [],
        }));
      series.push({ kind: "boxplot", groups, label: str(r.label), ...style });
    }
  }

  return {
    id: str(g.id, 20),
    title: str(g.title),
    xLabel: str(g.xLabel),
    yLabel: str(g.yLabel),
    xMin,
    xMax,
    yMin: num(g.yMin),
    yMax: num(g.yMax),
    yLabelDir: g.yLabelDir === "upright" || g.yLabelDir === "rotated" ? g.yLabelDir : undefined,
    series,
  };
}
