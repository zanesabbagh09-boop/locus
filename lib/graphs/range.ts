// What the screen (GraphView) and the PDF (pgf) must agree on, worked out once for both:
// where each formula is drawn (broken at asymptotes), the y window when the author left it blank,
// and whether x and y share one scale (so circles stay round).
import { expandGraph, type ExpandedGraph, type ExpandedSeries } from "./expand";
import { evaluate, parse, sampleFunction, type Node } from "./expr";
import type { GraphSpec } from "./types";

export type PreparedSeries = {
  s: ExpandedSeries;
  segments: [number, number][][]; // formulas: the pieces of line to draw; filled data lines: their outline
  points: [number, number][]; // data: the points that can be shown (log axes skip values ≤ 0)
  breaks: boolean; // a formula in more than one piece (tan x, 1/x, √(x²−1)): no fill under it, and the PDF breaks it in the same places
};

export type PreparedGraph = {
  eg: ExpandedGraph;
  xMin: number;
  xMax: number;
  xLog: boolean;
  yLog: boolean;
  yMin: number;
  yMax: number;
  series: PreparedSeries[];
  equal: boolean; // one unit is as long across as it is up
};

// Like sampleFunction, but evenly spaced in log10(x), so curves stay smooth on a log x axis.
export function sampleLog(node: Node, a: number, b: number, n: number): ([number, number] | null)[] {
  const la = Math.log10(a);
  const lb = Math.log10(b);
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = 10 ** (la + ((lb - la) * i) / n);
    const y = evaluate(node, x);
    return Number.isFinite(y) ? ([x, y] as [number, number]) : null;
  });
}

export function prepareGraph(graph: GraphSpec, samples = 200): PreparedGraph {
  const eg = expandGraph(graph); // statistics series → plain lines and bars (box plots also set the x window)
  const { xMin, xMax } = eg;
  // Log axes need positive ranges; values ≤ 0 can't be shown on them and are skipped.
  const xLog = graph.xLog === true && xMin > 0;
  const yLog = graph.yLog === true && !(typeof graph.yMin === "number" && graph.yMin <= 0);
  const ok = (x: number, y: number) => (!xLog || x > 0) && (!yLog || y > 0);
  const sampleOn = (node: Node, a: number, b: number) => (xLog ? sampleLog(node, a, b, samples) : sampleFunction(node, a, b, samples));

  // 1) Every series as drawable points, collecting the y-values that size the y axis.
  const series: PreparedSeries[] = [];
  const runsOf = new Map<PreparedSeries, { pts: [number, number][]; gap: number }[]>(); // formulas: stretches between undefined spots
  const curveYs: number[] = []; // formula samples: a spike may be trimmed (see 2)
  const dataYs: number[] = []; // data, bars and error bars: always kept in view
  let hasBar = false;
  for (const s of eg.series) {
    if (s.kind === "function") {
      let node: Node;
      try {
        node = parse(s.expr);
      } catch {
        continue; // an invalid formula is simply not drawn
      }
      // Undefined spots (√x below 0, 1/x at 0) split the samples into runs; gap = how many samples were skipped before a run.
      const runs: { pts: [number, number][]; gap: number }[] = [];
      let skipped = 0;
      const [d0, d1] = s.domain ?? [xMin, xMax]; // piecewise: only this piece's stretch
      for (const p of sampleOn(node, d0, d1)) {
        if (p && ok(p[0], p[1])) {
          if (runs.length === 0 || skipped > 0) runs.push({ pts: [], gap: runs.length === 0 ? 0 : skipped });
          runs[runs.length - 1].pts.push(p);
          curveYs.push(p[1]);
          skipped = 0;
        } else skipped++;
      }
      const prepared: PreparedSeries = { s, segments: [], points: [], breaks: false };
      runsOf.set(prepared, runs);
      series.push(prepared);
    } else {
      const points = s.points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && ok(x, y));
      if (s.style === "bar") hasBar = true;
      points.forEach(([, y], j) => {
        dataYs.push(y);
        const e = s.errors?.[j];
        if (e) dataYs.push(...[y - e[0], y + e[1]].filter((v) => !yLog || v > 0)); // room for error bars
      });
      const filled = s.style === "line" && s.fill === true && points.length > 1; // distribution curves, boxes
      series.push({ s, segments: filled ? [points] : [], points, breaks: false });
    }
  }

  // 2) The y window. Formulas show their full height, unless one spike (1/x near 0) would flatten everything:
  //    then the middle 96% of their values. Data always fits.
  let yMin = 0;
  let yMax = 1;
  if (curveYs.length + dataYs.length > 0) {
    let lo = Infinity;
    let hi = -Infinity;
    if (curveYs.length > 0) {
      const sorted = [...curveYs].sort((a, b) => a - b);
      const n = sorted.length;
      const midLo = sorted[Math.floor(n * 0.02)];
      const midHi = sorted[Math.ceil(n * 0.98) - 1];
      const spiky = sorted[n - 1] - sorted[0] > 3 * (midHi - midLo);
      lo = spiky ? midLo : sorted[0];
      hi = spiky ? midHi : sorted[n - 1];
    }
    for (const y of dataYs) {
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    yMin = lo;
    yMax = hi;
  }
  if (yLog) {
    // log y: breathing room is a slice of a power of 10, not a fixed amount
    if (!(yMin > 0)) {
      yMin = 1;
      yMax = 10;
    }
    if (yMax / yMin < 1.0001) {
      yMin /= 10;
      yMax *= 10;
    }
    const m = (Math.log10(yMax) - Math.log10(yMin)) * 0.1;
    yMin = 10 ** (Math.log10(yMin) - m);
    yMax = 10 ** (Math.log10(yMax) + m);
  } else {
    if (hasBar) {
      yMin = Math.min(yMin, 0); // bars start at 0
      yMax = Math.max(yMax, 0);
    }
    if (yMax - yMin < 1e-9) {
      yMin -= 1;
      yMax += 1;
    }
    const margin = (yMax - yMin) * 0.1; // breathing room above and below
    yMin -= margin;
    yMax += margin;
  }
  // A y window the author typed wins over the automatic one (each end separately).
  if (typeof graph.yMin === "number") yMin = graph.yMin;
  if (typeof graph.yMax === "number") yMax = graph.yMax;
  if (!(yMax > yMin)) yMax = yMin + 1;

  // 3) Each formula's pieces of line, now that the window is known.
  const span = yMax - yMin;
  const far = (y: number) => Math.min(yMax + 5 * span, Math.max(yMin - 5 * span, y)); // 10^15 near an asymptote: drawn as "far off-screen"
  for (const [p, runs] of runsOf) {
    // a) One missing sample that hides nothing is joined over, the way pgfplots does: sin(x)/x at 0,
    //    or both neighbours off the same edge (1/x² at 0). Any other gap stays a gap.
    const joined: [number, number][][] = [];
    for (const r of runs) {
      const prev = joined[joined.length - 1];
      if (prev && r.gap === 1) {
        const a = prev[prev.length - 1][1];
        const b = r.pts[0][1];
        if (Math.abs(b - a) <= 0.1 * span || (a > yMax && b > yMax) || (a < yMin && b < yMin)) {
          prev.push(...r.pts);
          continue;
        }
      }
      joined.push([...r.pts]);
    }
    // b) Asymptotes: where the line leaps from above the window to below it (or back) between two samples (tan x),
    //    break it there instead of drawing a wall across the graph.
    const pieces: [number, number][][] = [];
    for (const seg of joined) {
      let piece: [number, number][] = [seg[0]];
      for (let k = 1; k < seg.length; k++) {
        const a = seg[k - 1][1];
        const b = seg[k][1];
        if ((a > yMax && b < yMin) || (a < yMin && b > yMax)) {
          pieces.push(piece);
          piece = [];
        }
        piece.push(seg[k]);
      }
      pieces.push(piece);
    }
    p.segments = pieces.filter((seg) => seg.length > 1).map((seg) => seg.map(([x, y]): [number, number] => [x, yLog ? y : far(y)]));
    p.breaks = p.segments.length > 1;
  }

  // 4) One scale for x and y when asked, and on its own for polar, parametric and vector fields
  //    (circles stay round, arrows point the right way), unless that would squeeze the graph into a strip.
  const ratio = (xMax - xMin) / (yMax - yMin);
  const curvy = graph.series.some((s) => s.kind === "polar" || s.kind === "parametric" || s.kind === "vectorfield");
  const possible = !xLog && !yLog && !eg.categories;
  const equal = possible && (graph.scale === "equal" || (graph.scale === undefined && curvy && ratio >= 1 / 3 && ratio <= 5));

  return { eg, xMin, xMax, xLog, yLog, yMin, yMax, series, equal };
}

const tidy = (v: number) => Number(v.toPrecision(12)); // 0.30000000000000004 → 0.3

// A tidy window around [lo, hi]: a little room on each side, ends on round numbers (1.5…4.5 → 1…5).
export function fitRange(lo: number, hi: number, log = false): [number, number] {
  if (log && lo > 0) {
    const a = 10 ** Math.floor(Math.log10(lo) + 1e-9);
    const b = 10 ** Math.ceil(Math.log10(hi) - 1e-9);
    return [tidy(a), tidy(b > a ? b : a * 10)];
  }
  const span = hi - lo || Math.abs(lo) || 1;
  const raw = span / 5;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const r = raw / mag;
  const step = (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * mag;
  const pad = span * 0.05;
  return [tidy(Math.floor((lo - pad) / step) * step), tidy(Math.ceil((hi + pad) / step) * step)];
}

// How far across the author's own numbers reach: data points, histogram bars, parametric and polar curves.
// (Formulas, distributions and vector fields simply fill whatever x window they're given.)
export function dataXRange(g: GraphSpec): [number, number] | null {
  const eg = expandGraph(g);
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of eg.series) {
    const kind = g.series[s.slot]?.kind;
    if (s.kind !== "data" || s.vectors || !(kind === "data" || kind === "histogram" || kind === "parametric" || kind === "polar")) continue;
    const half = s.barWidth ? s.barWidth / 2 : 0;
    for (const [x] of s.points) {
      if (!Number.isFinite(x)) continue;
      lo = Math.min(lo, x - half);
      hi = Math.max(hi, x + half);
    }
  }
  return hi >= lo ? [lo, hi] : null;
}
