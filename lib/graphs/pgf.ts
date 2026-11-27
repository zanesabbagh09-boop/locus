import type { GraphSpec } from "./types";
import { parse, toPgf } from "./expr";

// Lines the paper needs once, before \begin{document}, to draw graphs.
export const PGFPLOTS_PREAMBLE = "\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}";

const escapeText = (s: string) => s.replace(/([&%#])/g, "\\$1"); // characters that break LaTeX in plain text
const num = (n: number) => String(Math.round(n * 1e6) / 1e6); // no 0.30000000000000004 in the PDF

// GraphSpec → a LaTeX figure (pgfplots). Formulas must already be valid (parse() throws otherwise).
export function graphToLatex(g: GraphSpec): string {
  const hasLegend = g.series.some((s) => s.label.trim() !== "");
  const lines = [
    "\\begin{figure}[h]",
    "  \\centering",
    "  \\begin{tikzpicture}",
    "    \\begin{axis}[",
    "      width=0.8\\linewidth, height=6cm, grid=major,",
    `      xlabel={${escapeText(g.xLabel)}}, ylabel={${escapeText(g.yLabel)}},`,
    `      xmin=${num(g.xMin)}, xmax=${num(g.xMax)},`,
    ...(hasLegend ? ["      legend pos=outer north east,"] : []),
    "    ]",
  ];
  for (const s of g.series) {
    if (s.kind === "function") {
      lines.push(`      \\addplot[domain=${num(g.xMin)}:${num(g.xMax)}, samples=200, thick] {${toPgf(parse(s.expr))}};`);
    } else {
      const coords = s.points.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ");
      const style = s.style === "scatter" ? "only marks" : s.style === "bar" ? "ybar" : "thick, mark=*";
      lines.push(`      \\addplot[${style}] coordinates {${coords}};`);
    }
    if (hasLegend) lines.push(`      \\addlegendentry{${escapeText(s.label)}}`);
  }
  lines.push("    \\end{axis}", "  \\end{tikzpicture}");
  if (g.title.trim()) lines.push(`  \\caption{${escapeText(g.title)}}`);
  lines.push(`  \\label{fig:${g.id}}`, "\\end{figure}");
  return lines.join("\n");
}
