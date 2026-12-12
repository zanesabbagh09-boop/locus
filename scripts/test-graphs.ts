// Run with:  npx -y tsx scripts/test-graphs.ts
import { parse, evaluate, toPgf } from "../lib/graphs/expr";
import { graphToLatex } from "../lib/graphs/pgf";
import { SPECTRUM } from "../lib/graphs/colors";
import type { GraphSpec } from "../lib/graphs/types";

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(ok ? "ok  " : "FAIL", name);
  if (!ok) failed++;
};
const val = (src: string, x: number) => evaluate(parse(src), x);
const rejects = (src: string) => {
  try {
    parse(src);
    return false;
  } catch {
    return true;
  }
};

check("x^2 at x=3 is 9", val("x^2", 3) === 9);
check("2x+1 at x=2 is 5", val("2x+1", 2) === 5);
check("-x^2 at x=3 is -9 (power before minus)", val("-x^2", 3) === -9);
check("2^3^2 is 512 (right to left)", val("2^3^2", 0) === 512);
check("x^-1 at x=2 is 0.5", val("x^-1", 2) === 0.5);
check("2(x+1) at x=1 is 4", val("2(x+1)", 1) === 4);
check("3sin(pi/2) is 3", Math.abs(val("3sin(pi/2)", 0) - 3) < 1e-12);
check("sin → degrees for pgfplots", toPgf(parse("sin(x)")) === "sin(deg(x))");
check("rejects alert(1)", rejects("alert(1)"));
check("rejects constructor", rejects("constructor"));
check("rejects x)", rejects("x)"));
check("rejects sin x (no brackets)", rejects("sin x"));

// Spectrum: the PDF draws the screen's colors (it used to drop them for one color). Compiled with our TeX engine
// when this was written; these checks keep the export in the shape that compiled.
{
  const rgb = SPECTRUM.map((h) => `rgb255=(${[1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16)).join(",")})`).join(" ");
  const curve: GraphSpec = { id: "sp", title: "", xLabel: "$x$", yLabel: "$y$", xMin: 0, xMax: 10, series: [
    { kind: "function", expr: "sin(x) + x/4", label: "wave", spectrum: true },
    { kind: "data", style: "scatter", points: [[1, 0.5], [3, 1.2], [9, 2.4]], label: "", spectrum: true },
    { kind: "data", style: "line", points: [[1, 0], [5, 1], [9, 0.5]], label: "", spectrum: true, fill: true },
  ] };
  const tex = graphToLatex(curve);
  const plots = tex.split("\n").filter((l) => l.includes("\\addplot"));
  check("spectrum: the colormap is defined in the figure, with the screen's stops", tex.includes(`\\pgfplotsset{colormap={locusspectrum}{${rgb}}}`));
  check("spectrum: stretched over the plot's x window", tex.includes("point meta min=0, point meta max=10,"));
  const drawn = plots.filter((l) => !l.includes("addlegendimage"));
  check("spectrum: the legend shows a plain line, not the mesh's glyph", tex.includes("\\addlegendimage{thick, mark=none, color=locusspectrummid}") && /\\addlegendimage\{.*\n\s*\\addplot\[[^\]]*forget plot[^\]]*\] coordinates \{\(0,0\)/.test(tex));
  check("spectrum: marks have no dark rim", drawn.filter((l) => l.includes("scatter")).every((l) => l.includes("mark options={draw opacity=0")));
  check("spectrum: every plot is colored by x, none in one color", drawn.length >= 5 && drawn.every((l) => l.includes("point meta=x") && l.includes("colormap name=locusspectrum") && !/(\[|, )color=/.test(l)));
  check("spectrum: the formula's line is a mesh", plots.some((l) => l.includes("mesh,") && l.includes("(0,0)")));
  check("spectrum: its fill is a two-row surface", plots.filter((l) => l.includes("surf, shader=interp") && l.includes("mesh/rows=2")).length === 2);
  check("spectrum: dots are scatter marks", plots.filter((l) => l.includes("scatter, only marks")).length === 2);
  check("spectrum: no optional pgfplots library", !/usepgfplotslibrary|usetikzlibrary/.test(tex));
  const log = graphToLatex({ ...curve, xMin: 0.1, xMax: 100, xLog: true, series: [curve.series[0]] });
  check("spectrum: on log x, stretched over log x (the colors run evenly across)", log.includes(`point meta min=-1, point meta max=2,`));
  const pts = graphToLatex({ ...curve, style: "points" });
  const ptsPlots = pts.split("\n").filter((l) => l.includes("\\addplot") && !l.includes("addlegendimage") && !l.includes("draw=none, mark=none"));
  const bands = ptsPlots.filter((l) => /color=locusspectrum[a-p],/.test(l));
  check("spectrum, points style: the points in a few bands of the colormap, each a plain plot", bands.length >= 8 && bands.length <= 16 * 3 && /\\definecolor\{locusspectruma\}/.test(pts) && bands.every((l) => l.includes("only marks") && !l.includes("scatter")));
  check("spectrum, points style: the data dots still each from the colormap", ptsPlots.some((l) => l.includes("scatter") && l.includes("point meta=x")) && !pts.includes("color=locusink"));
  const plain = graphToLatex({ ...curve, series: curve.series.map((x) => ({ ...x, spectrum: undefined })) });
  check("no spectrum: no colormap, nothing colored by x", !plain.includes("locusspectrum") && !plain.includes("point meta"));
}

console.log("\n--- sample LaTeX ---\n");
console.log(
  graphToLatex({
    id: "g1",
    title: "A parabola and some data",
    xLabel: "$x$",
    yLabel: "$y$",
    xMin: -3,
    xMax: 3,
    series: [
      { kind: "function", expr: "x^2", label: "" },
      { kind: "data", style: "scatter", points: [[0, 1], [1, 2], [2, 3], [3, 2]], label: "" },
    ],
  }),
);
process.exit(failed ? 1 : 0);
