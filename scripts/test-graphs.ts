// Run with:  npx -y tsx scripts/test-graphs.ts
import { parse, evaluate, toPgf } from "../lib/graphs/expr";
import { graphToLatex } from "../lib/graphs/pgf";
import { createHash } from "node:crypto";
import { cleanLayout, cleanReady } from "../lib/graphs/clean";
import { sanitizeGraph } from "../lib/graphs/sanitize";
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

// The one style (lib/graphs/clean.ts): the window, the ticks and what they say, and the LaTeX.
{
  const clean = (p: Partial<GraphSpec>, ...exprs: string[]): GraphSpec => ({ id: "c1", style: "clean", title: "", xLabel: "", yLabel: "", xMin: 0, xMax: 5, series: exprs.map((expr) => ({ kind: "function", expr, label: "" })), ...p });
  const says = (ticks: { text: string; sup?: string }[]) => ticks.map((t) => t.text + (t.sup ? `^${t.sup}` : "")).join(" ");
  const first = cleanLayout(clean({}, "x^2"));
  check("clean: x^2 from 0 to 5 starts on the axis, its ticks 0 to 25", first.y.min === 0 && says(first.y.ticks) === "0 5 10 15 20 25" && says(first.x.ticks) === "0 1 2 3 4 5");
  check("clean: the axes go on past the last tick, for their arrows", first.x.max > 5 && first.y.max > 25);
  const percent = cleanLayout(clean({ xMax: 365, yLog: true, yLabel: "% better per day" }, "100ln(1.01)", "0.0129+0*x"));
  check("clean: a log axis of percents says 0.01% 0.1% 1%", says(percent.y.ticks) === "0.01% 0.1% 1%" && percent.y.minor.length === 16);
  check("clean: a year of days is cut in quarters", says(percent.x.ticks) === "0 90 180 270 365");
  check("clean: millions over one power of ten", says(cleanLayout(clean({ xMax: 1e7 }, "x")).x.ticks) === "0 2×10^6 4×10^6 6×10^6 8×10^6 10×10^6");
  check("clean: a log axis with less than a power of ten in it still has numbers", cleanLayout(clean({ yLog: true, yMin: 2, yMax: 8 }, "x+2")).y.ticks.length >= 2);
  const walls = graphToLatex(clean({ xMin: -5 }, "tan(x)"));
  check("clean: tan x is in pieces, with no wall", walls.includes("empty line=jump") && cleanLayout(clean({ xMin: -5 }, "tan(x)")).curves[0].segments.length > 2);
  const two = clean({ title: "50% of $x_1$", yLabel: "a & b" }, "y = x", "2x", "");
  two.series.forEach((s, i) => (s.label = ["one", "two", ""][i]));
  const tex = graphToLatex(two);
  check("clean: the legend is under the plot, in two columns, with no border", /legend style=\{at=\{\(0\.5,0\)\}, yshift=-[\d.]+em, anchor=north, draw=none[^\n]*legend columns=2/.test(tex));
  check("clean: legend none has none", !/legend/.test(graphToLatex({ ...two, legend: "none" })));
  check("clean: an empty row draws nothing, \"y = x\" reads as x", (tex.match(/\\addplot/g) ?? []).length === 2 && tex.includes("{x};"));
  check("clean: % and & in the words are escaped, math is kept", tex.includes("\\caption{50\\% of $x_1$}") && tex.includes("ylabel={a \\& b}"));
  check("clean: no box, grid, fill or marks", /axis lines=left/.test(tex) && !/grid|fill opacity|only marks/.test(tex));
  check("clean: everything drawn is inside the one tikzpicture", tex.indexOf("legend") > tex.indexOf("\\begin{tikzpicture}") && tex.lastIndexOf("addlegendentry") < tex.indexOf("\\end{tikzpicture}"));
  const stored = sanitizeGraph(JSON.parse(JSON.stringify({ ...two, title: "c".repeat(300), legend: "none" })));
  check("clean: the style, the legend and a long caption survive being stored", stored?.style === "clean" && stored.legend === "none" && stored.title.length === 300);
  check("clean: ready with an empty row; not with a typo, an empty graph or an upside-down axis", cleanReady(two) && !cleanReady(clean({}, "x+")) && !cleanReady(clean({}, "")) && !cleanReady(clean({ xMin: 6 }, "x")));
}

// Graphs made before the one style: their LaTeX is what it always was, to the byte. (The fingerprints were taken with the
// code as it was before it, on dec 26 2026. A change here changes figures in papers people have already written.)
{
  const old = { title: "50% of a", xLabel: "$x$", yLabel: "$y$", xMin: -3, xMax: 3 };
  const graphs: [string, GraphSpec][] = [
    ["lines", { id: "o1", ...old, series: [{ kind: "function", expr: "x^2-1", label: "a" }, { kind: "function", expr: "tan(x)", label: "", color: "#cb4b16", dash: "dashed" }] }],
    ["points", { id: "o2", ...old, style: "points", series: [{ kind: "function", expr: "sin(x)", label: "s", spectrum: true }] }],
    ["a distribution", { id: "o3", ...old, series: [{ kind: "distribution", dist: "normal", params: { mu: 0, sigma: 1 }, shade: { from: -1, to: 1 }, label: "n" }] }],
    ["a vector field", { id: "o4", ...old, series: [{ kind: "vectorfield", fx: "-y", fy: "x", density: 8, label: "" }] }],
    ["a surface", { id: "o5", ...old, series: [{ kind: "surface", expr: "sin(x)cos(y)", label: "" }] }],
  ];
  const print = graphs.map(([, g]) => createHash("sha256").update(graphToLatex(g)).digest("hex").slice(0, 12));
  const WAS = ["863402cf33fe", "fee8a52117bc", "02a97fd30980", "75a0c81c8a38", "f7662bd52dff"];
  graphs.forEach(([name], i) => check(`older graphs: ${name}, the same bytes as before`, print[i] === WAS[i] || (console.log("     now", print[i]), false)));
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
