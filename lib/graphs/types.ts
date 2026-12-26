// One graph, as built in the editor's GRAPHS tab.
// The same object becomes pgfplots code (for the PDF) and is drawn live on Discover.

// Optional look settings for one series. Missing = the default look.
export type SeriesStyle = {
  color?: string; // "#RRGGBB"
  width?: number; // line thickness, 1–6
  dash?: "solid" | "dashed" | "dotted";
  fill?: boolean; // formulas & distributions: soft fill under the curve (default on)
  marker?: "circle" | "square" | "triangle" | "none"; // data dots
  markerSize?: number; // 2–12
  pointColors?: string[]; // data: one color per point/bar (overrides color)
  spectrum?: boolean; // the line, its fill, dots and points run through the Solarized accents, left to right (lib/graphs/colors.ts: SPECTRUM), on screen and in the PDF
};

export type FunctionSeries = { kind: "function"; expr: string; label: string } & SeriesStyle; // e.g. "x^2"
export type DataSeries = {
  kind: "data";
  style: "line" | "scatter" | "bar";
  points: [number, number][]; // (x, y) pairs
  label: string;
  trend?: "none" | "linear"; // also draw a least-squares line through the points
  errors?: [number, number][]; // error bars, one per point: [how far down, how far up]
  barWidth?: number; // bars: width in x units (only set by histograms, so the bars touch)
} & SeriesStyle;

// Statistics series. Before drawing, expandGraph() turns these into basic series.
export type DistributionName =
  | "normal" | "skew-normal" | "gamma" | "exponential" | "lognormal" | "t"
  | "chi-square" | "beta" | "uniform" | "binomial" | "poisson";
export type DistributionSeries = {
  kind: "distribution";
  dist: DistributionName;
  params: Record<string, number>; // e.g. { mu: 0, sigma: 1 }
  shade?: { from: number; to: number }; // shaded area under the curve, with P(from < X < to)
  label: string;
} & SeriesStyle;
export type HistogramSeries = {
  kind: "histogram";
  values: number[]; // raw measurements
  binWidth?: number; // each bar's width in x units; missing = automatic
  bins?: number; // older graphs stored a bar count: no longer used (bars now line up with round numbers)
  density?: boolean; // true: total bar area = 1 (so a curve can be laid on top)
  label: string;
} & SeriesStyle;

export type BoxPlotSeries = {
  kind: "boxplot";
  groups: { name: string; values: number[] }[]; // one box per group, left to right
  label: string;
} & SeriesStyle;

export type BasicSeries = FunctionSeries | DataSeries; // what the drawing code understands
// Curves that aren't y = f(x). Before drawing, expandGraph() turns these into basic series too.
export type ParametricSeries = { kind: "parametric"; xExpr: string; yExpr: string; tMin: number; tMax: number; label: string } & SeriesStyle; // x(t), y(t)
export type PolarSeries = { kind: "polar"; expr: string; thetaMin: number; thetaMax: number; label: string } & SeriesStyle; // r(θ)
export type PiecewiseSeries = { kind: "piecewise"; pieces: { expr: string; from: number; to: number }[]; label: string } & SeriesStyle;

// Arrows on a grid: at each point (x, y) an arrow in the direction of F = (fx, fy).
export type VectorFieldSeries = {
  kind: "vectorfield";
  fx: string; // F_x(x, y), e.g. "-y"
  fy: string; // F_y(x, y), e.g. "x"
  density: number; // arrows per side, 4–25
  normalize?: boolean; // true: every arrow the same length (direction only)
  label: string;
} & SeriesStyle;

// 3D. A graph holding one of these is a 3D graph: you can drag it around on screen, and the PDF is drawn
// from the view you leave it at (lib/graphs/three.ts).
export type SurfaceSeries = {
  kind: "surface";
  expr: string; // z = f(x, y), e.g. "sin(x) cos(y)"
  look?: "height" | "solid" | "wire"; // colored by height (the default), one color, or just the mesh
  label: string;
} & SeriesStyle;
export type Curve3DSeries = { kind: "curve3d"; xExpr: string; yExpr: string; zExpr: string; tMin: number; tMax: number; label: string } & SeriesStyle; // x(t), y(t), z(t)

export type Series =
  | BasicSeries
  | DistributionSeries
  | HistogramSeries
  | BoxPlotSeries
  | ParametricSeries
  | PolarSeries
  | PiecewiseSeries
  | VectorFieldSeries
  | SurfaceSeries
  | Curve3DSeries;

// Text on the graph at (x, y), with an optional arrow pointing to "to".
export type GraphNote = { x: number; y: number; text: string; to?: [number, number] };

export type GraphSpec = {
  id: string; // short letters/digits, used for \label{fig:<id>}
  title: string; // becomes the figure caption
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  yMin?: number; // blank = automatic (3D: blank = the same as x)
  yMax?: number;
  zLabel?: string; // 3D graphs only
  zMin?: number; // blank = automatic
  zMax?: number;
  view?: { az: number; el: number }; // 3D: the angle it's seen from, in degrees (pgfplots' view={az}{el})
  yLabelDir?: "auto" | "upright" | "rotated"; // y label: auto = upright if short
  xLog?: boolean; // logarithmic x axis (ticks 1, 10, 100, …)
  yLog?: boolean;
  notes?: GraphNote[];
  glow?: boolean; // on screen: lines and dots glow (off unless turned on)
  motion?: { from: number; to: number; seconds: number }; // the graph moves: the letter a in its formulas sweeps from → to and back (lib/graphs/motion.ts)
  spin?: boolean; // 3D, on screen: it turns slowly by itself until you take hold of it (points graphs turn unless this is false)
  style?: "clean" | "points" | "lines"; // clean: the one style new graphs have (lib/graphs/clean.ts). The others are graphs made before it: thousands of small points (lib/graphs/points.ts), or solid lines (also when missing)
  legend?: "under" | "none"; // clean graphs: the names under the plot (missing = under)
  image?: boolean; // in the PDF: a 300 dpi picture instead of pgfplots (for very heavy graphs: compiles at once, but blurs when zoomed)
  look?: "blueprint"; // the old blueprint look, gone: kept only so stored graphs keep their data; drawn plain everywhere
  scale?: "equal" | "free"; // equal: one unit as long on x as on y; free: each axis fills the space; missing = automatic
  axes?: Axes; // what's drawn of the axes, on screen and in the PDF; missing = full (graphs made before the choice)
  series: Series[];
};

// full: axes, ticks, numbers and labels. minimal: just the axis lines through the origin (x and y; 3D adds z), no
// ticks, numbers or box. off: nothing but what's plotted. Only what's drawn changes: never the window, the scale or
// the room the graph takes, so switching never makes it jump.
export type Axes = "full" | "minimal" | "off";
export const axesOf = (g: Pick<GraphSpec, "axes">): Axes => (g.axes === "minimal" || g.axes === "off" ? g.axes : "full");
// Where an axis line through the origin goes: at 0, or at the nearer edge when 0 is outside the window (a log
// axis has no 0: its low edge).
export const originIn = (min: number, max: number, log = false) => (log ? min : Math.min(max, Math.max(min, 0)));

// Keeps graphs small enough to store and draw quickly.
export const GRAPH_LIMITS = { graphs: 12, series: 6, points: 500, labelLength: 80, caption: 600, values: 5000, groups: 12, pieces: 8, notes: 10 };

// All of a document's graphs, plus which one (if any) is ★ featured on Discover.
export type DocumentGraphs = { list: GraphSpec[]; featuredId: string | null };
export const EMPTY_GRAPHS: DocumentGraphs = { list: [], featuredId: null };
