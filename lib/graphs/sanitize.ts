import { DISTRIBUTIONS } from "./stats";
import { GRAPH_LIMITS, type DistributionName, type GraphNote, type GraphSpec, type Series, type SeriesStyle } from "./types";

// Published graphs come from other people. Anything malformed is dropped and sizes are capped,
// so one broken graph can never break Discover for everyone.
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
// A moving graph's sweep: two different numbers and how long it takes (1–30 seconds).
function motionOf(m: unknown): { from: number; to: number; seconds: number } | undefined {
  if (!m || typeof m !== "object") return undefined;
  const { from, to, seconds } = m as Record<string, unknown>;
  const [f, t, s] = [num(from), num(to), num(seconds)];
  if (f === undefined || t === undefined || s === undefined || f === t || Math.abs(f) > 1e6 || Math.abs(t) > 1e6) return undefined;
  return { from: f, to: t, seconds: Math.min(30, Math.max(1, s)) };
}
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
      spectrum: r.spectrum === true ? true : undefined,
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
      const binWidth = num(r.binWidth);
      series.push({ kind: "histogram", values, binWidth: binWidth !== undefined && binWidth > 0 ? binWidth : undefined, density: r.density === true ? true : undefined, label: str(r.label), ...style });
    } else if (r.kind === "boxplot" && Array.isArray(r.groups)) {
      const groups = r.groups
        .filter((gr): gr is Record<string, unknown> => !!gr && typeof gr === "object")
        .slice(0, GRAPH_LIMITS.groups)
        .map((gr) => ({
          name: str(gr.name, 40),
          values: Array.isArray(gr.values) ? gr.values.filter((v): v is number => num(v) !== undefined).slice(0, GRAPH_LIMITS.points) : [],
        }));
      series.push({ kind: "boxplot", groups, label: str(r.label), ...style });
    } else if (r.kind === "parametric" && typeof r.xExpr === "string" && typeof r.yExpr === "string") {
      const tMin = num(r.tMin) ?? 0;
      const tMax = num(r.tMax) ?? 2 * Math.PI;
      series.push({ kind: "parametric", xExpr: r.xExpr.slice(0, 200), yExpr: r.yExpr.slice(0, 200), tMin, tMax, label: str(r.label), ...style });
    } else if (r.kind === "polar" && typeof r.expr === "string") {
      const thetaMin = num(r.thetaMin) ?? 0;
      const thetaMax = num(r.thetaMax) ?? 2 * Math.PI;
      series.push({ kind: "polar", expr: r.expr.slice(0, 200), thetaMin, thetaMax, label: str(r.label), ...style });
    } else if (r.kind === "piecewise" && Array.isArray(r.pieces)) {
      const pieces = r.pieces
        .filter((pc): pc is Record<string, unknown> => !!pc && typeof pc === "object")
        .slice(0, GRAPH_LIMITS.pieces)
        .map((pc) => ({ expr: typeof pc.expr === "string" ? pc.expr.slice(0, 200) : "", from: num(pc.from) ?? 0, to: num(pc.to) ?? 1 }));
      series.push({ kind: "piecewise", pieces, label: str(r.label), ...style });
    } else if (r.kind === "vectorfield" && typeof r.fx === "string" && typeof r.fy === "string") {
      const density = Math.max(4, Math.min(25, Math.round(num(r.density) ?? 12)));
      series.push({ kind: "vectorfield", fx: r.fx.slice(0, 200), fy: r.fy.slice(0, 200), density, normalize: r.normalize === true ? true : undefined, label: str(r.label), ...style });
    } else if (r.kind === "surface" && typeof r.expr === "string") {
      series.push({ kind: "surface", expr: r.expr.slice(0, 200), look: r.look === "solid" || r.look === "wire" ? r.look : undefined, label: str(r.label), ...style });
    } else if (r.kind === "curve3d" && typeof r.xExpr === "string" && typeof r.yExpr === "string" && typeof r.zExpr === "string") {
      const tMin = num(r.tMin) ?? 0;
      const tMax = num(r.tMax) ?? 2 * Math.PI;
      series.push({ kind: "curve3d", xExpr: r.xExpr.slice(0, 200), yExpr: r.yExpr.slice(0, 200), zExpr: r.zExpr.slice(0, 200), tMin, tMax, label: str(r.label), ...style });
    }
  }

  const view = g.view && typeof g.view === "object" ? (g.view as Record<string, unknown>) : null; // 3D: the angle it's seen from

  // notes: text at (x, y), optional arrow to a point
  const notes = Array.isArray(g.notes)
    ? g.notes
        .flatMap((n): GraphNote[] => {
          if (!n || typeof n !== "object") return [];
          const o = n as Record<string, unknown>;
          const x = num(o.x);
          const y = num(o.y);
          if (x === undefined || y === undefined) return [];
          const to = Array.isArray(o.to) && num(o.to[0]) !== undefined && num(o.to[1]) !== undefined ? ([o.to[0], o.to[1]] as [number, number]) : undefined;
          return [{ x, y, text: str(o.text), to }];
        })
        .slice(0, GRAPH_LIMITS.notes)
    : undefined;

  return {
    id: str(g.id, 20),
    zLabel: typeof g.zLabel === "string" ? str(g.zLabel) : undefined,
    zMin: num(g.zMin),
    zMax: num(g.zMax),
    view: view && num(view.az) !== undefined && num(view.el) !== undefined ? { az: view.az as number, el: view.el as number } : undefined,
    title: str(g.title, g.style === "clean" ? GRAPH_LIMITS.caption : undefined),
    xLabel: str(g.xLabel),
    yLabel: str(g.yLabel),
    xMin,
    xMax,
    yMin: num(g.yMin),
    yMax: num(g.yMax),
    yLabelDir: g.yLabelDir === "upright" || g.yLabelDir === "rotated" ? g.yLabelDir : undefined,
    xLog: g.xLog === true ? true : undefined,
    yLog: g.yLog === true ? true : undefined,
    notes,
    glow: g.glow === true ? true : undefined,
    look: g.look === "blueprint" ? "blueprint" : undefined, // (kept as stored; nothing draws it)
    motion: motionOf(g.motion),
    spin: typeof g.spin === "boolean" ? g.spin : undefined,
    style: g.style === "clean" || g.style === "points" || g.style === "lines" ? g.style : undefined,
    legend: g.legend === "none" ? "none" : undefined,
    image: g.image === true ? true : undefined,
    scale: g.scale === "equal" || g.scale === "free" ? g.scale : undefined,
    axes: g.axes === "full" || g.axes === "minimal" || g.axes === "off" ? g.axes : undefined,
    series,
  };
}
