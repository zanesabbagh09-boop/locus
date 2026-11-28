import type { GraphSpec } from "./types";
import { parse, toPgf } from "./expr";
import { expandGraph } from "./expand";

// Lines the paper needs once, before \begin{document}, to draw graphs.
export const PGFPLOTS_PREAMBLE = "\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}";

const escapeText = (s: string) => s.replace(/([&%#])/g, "\\$1"); // characters that break LaTeX in plain text
const num = (n: number) => String(Math.round(n * 1e6) / 1e6); // no 0.30000000000000004 in the PDF
const hex = (c: unknown) => (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c.slice(1).toUpperCase() : null);
const MARKS = { circle: "*", square: "square*", triangle: "triangle*", none: "none" } as const;

// GraphSpec → a LaTeX figure (pgfplots). Formulas must already be valid (parse() throws otherwise).
// Colors the author picked are used; series left on "default" use pgfplots' usual print colors.
export function graphToLatex(g: GraphSpec): string {
  // Each picked color gets a name like lcg3k9x0, defined once with \definecolor.
  const colorNames = new Map<string, string>();
  const colorName = (c: unknown) => {
    const h = hex(c);
    if (!h) return null;
    if (!colorNames.has(h)) colorNames.set(h, `lc${g.id}${colorNames.size}`);
    return colorNames.get(h)!;
  };

  const series = expandGraph(g).series; // statistics series → plain lines and bars
  const hasLegend = series.some((s) => s.label.trim() !== "");
  const plots: string[] = [];
  for (const s of series) {
    const c = colorName(s.color);
    const line = [
      c ? `color=${c}` : "",
      typeof s.width === "number" ? `line width=${num(Math.min(6, Math.max(1, s.width)) * 0.6)}pt` : "thick",
      s.dash === "dashed" ? "dashed" : s.dash === "dotted" ? "dotted" : "",
    ].filter(Boolean);
    const markSize = `mark size=${num((Math.min(12, Math.max(2, s.markerSize ?? 6)) / 2) * 0.75)}pt`;
    const perPoint = s.kind === "data" && Array.isArray(s.pointColors) && s.pointColors.some((pc) => hex(pc));
    let first = true;
    const add = (opts: string[], body: string) => {
      plots.push(`      \\addplot[${[...opts, first ? "" : "forget plot"].filter(Boolean).join(", ")}] ${body};`);
      first = false;
    };

    if (s.kind === "function") {
      const fill = s.fill !== false;
      add([...line, `domain=${num(g.xMin)}:${num(g.xMax)}`, "samples=200", ...(fill ? ["fill", "fill opacity=0.12"] : [])], `{${toPgf(parse(s.expr))}}${fill ? " \\closedcycle" : ""}`);
    } else if (s.style === "bar") {
      const bw = s.barWidth ? [`bar width=${num(s.barWidth)}`] : []; // histograms: bars exactly one bin wide (x units)
      if (perPoint) {
        s.points.forEach(([x, y], j) => {
          const pc = colorName(s.pointColors?.[j]) ?? c;
          add(["ybar", "bar shift=0pt", ...bw, ...(pc ? [`fill=${pc}`, `draw=${pc}`] : ["fill"])], `coordinates {(${num(x)},${num(y)})}`);
        });
      } else {
        add(["ybar", "bar shift=0pt", ...bw, ...(c ? [`fill=${c}`, `draw=${c}`] : ["fill"])], `coordinates {${s.points.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ")}}`);
      }
    } else {
      const mark = MARKS[s.marker ?? "circle"];
      const coords = `coordinates {${s.points.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ")}}`;
      if (perPoint) {
        if (s.style === "line") add([...line, "mark=none"], coords);
        s.points.forEach(([x, y], j) => {
          const pc = colorName(s.pointColors?.[j]) ?? c;
          add(["only marks", `mark=${mark}`, markSize, ...(pc ? [`color=${pc}`] : [])], `coordinates {(${num(x)},${num(y)})}`);
        });
      } else if (s.style === "line") {
        const fill = s.fill === true; // distribution curves: soft fill down to the axis
        add([...line, `mark=${mark}`, markSize, ...(fill ? ["fill", "fill opacity=0.12"] : [])], fill ? `${coords} \\closedcycle` : coords);
      } else {
        add(["only marks", `mark=${mark}`, markSize, ...(c ? [`color=${c}`] : [])], coords);
      }
    }
    if (hasLegend) plots.push(`      \\addlegendentry{${escapeText(s.label)}}`);
  }

  const lines = [
    "\\begin{figure}[h]",
    "  \\centering",
    ...[...colorNames].map(([h, name]) => `  \\definecolor{${name}}{HTML}{${h}}`),
    "  \\begin{tikzpicture}",
    "    \\begin{axis}[",
    "      width=0.8\\linewidth, height=6cm,",
    "      label style={font=\\large}, tick label style={font=\\normalsize},", // bigger axis text, in the paper's own font
    ...(yLabelUpright(g) ? ["      ylabel style={rotate=-90},"] : []), // short y labels stand upright, halfway up, left of the numbers
    `      xlabel={${escapeText(g.xLabel)}}, ylabel={${escapeText(g.yLabel)}},`,
    `      xmin=${num(g.xMin)}, xmax=${num(g.xMax)},`,
    ...(typeof g.yMin === "number" ? [`      ymin=${num(g.yMin)},`] : []),
    ...(typeof g.yMax === "number" ? [`      ymax=${num(g.yMax)},`] : []),
    ...(hasLegend ? ["      legend pos=outer north east,"] : []),
    "    ]",
    ...plots,
    "    \\end{axis}",
    "  \\end{tikzpicture}",
  ];
  if (g.title.trim()) lines.push(`  \\caption{${escapeText(g.title)}}`);
  lines.push(`  \\label{fig:${g.id}}`, "\\end{figure}");
  return lines.join("\n");
}

// Short y labels ($y$, $f(x)$, N) stand upright beside the axis; longer ones are rotated, the usual way.
// "Auto" counts what you'd see: $ signs dropped, each \command (like \theta) as one character.
export function yLabelUpright(g: GraphSpec): boolean {
  const dir = g.yLabelDir ?? "auto";
  if (dir !== "auto") return dir === "upright";
  return g.yLabel.replace(/\$/g, "").replace(/\\[a-zA-Z]+/g, "x").trim().length <= 4;
}
