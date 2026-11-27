// One graph, as built in the editor's GRAPHS tab.
// The same object becomes pgfplots code (for the PDF) and is drawn live on Discover.

export type FunctionSeries = { kind: "function"; expr: string; label: string }; // e.g. "x^2"
export type DataSeries = {
  kind: "data";
  style: "line" | "scatter" | "bar";
  points: [number, number][]; // (x, y) pairs
  label: string;
};
export type Series = FunctionSeries | DataSeries;

export type GraphSpec = {
  id: string; // short letters/digits, used for \label{fig:<id>}
  title: string; // becomes the figure caption
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  series: Series[];
};

// Keeps graphs small enough to store and draw quickly.
export const GRAPH_LIMITS = { series: 6, points: 500, labelLength: 80 };
