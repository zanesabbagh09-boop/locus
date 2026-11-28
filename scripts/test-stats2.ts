import { boxStats, probabilityBetween } from "../lib/graphs/stats";
import { expandGraph } from "../lib/graphs/expand";
import { graphToLatex } from "../lib/graphs/pgf";
import type { GraphSpec } from "../lib/graphs/types";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `: ${detail}` : ""}`);
};
const near = (name: string, got: number, want: number) => check(name, Math.abs(got - want) < 1e-4, `got ${got.toFixed(6)}, want ${want.toFixed(6)}`);

const b1 = boxStats([1, 2, 3, 4, 5, 6, 7, 8, 9]);
check("box 1..9: Q1, median, Q3 = 3, 5, 7", b1?.q1 === 3 && b1.median === 5 && b1.q3 === 7);
const b2 = boxStats([1, 2, 3, 4, 5, 6, 7, 8, 100]);
check("box with 100: whisker stops at 8, 100 is an outlier", b2?.high === 8 && b2.outliers.join() === "100");
near("normal P(-1 < Z < 1)", probabilityBetween("normal", { mu: 0, sigma: 1 }, -1, 1), 0.682689);
near("normal P(-1.96 < Z < 1.96)", probabilityBetween("normal", { mu: 0, sigma: 1 }, -1.96, 1.96), 0.950004);
near("exponential(1) P(0 < X < 1) = 1 - 1/e", probabilityBetween("exponential", { lambda: 1 }, 0, 1), 1 - Math.exp(-1));
near("binomial(10, 0.5) P(X <= 5) = 638/1024", probabilityBetween("binomial", { n: 10, p: 0.5 }, 0, 5), 638 / 1024);

const box: GraphSpec = {
  id: "bx", title: "", xLabel: "Group", yLabel: "Value", xMin: -5, xMax: 5,
  series: [{ kind: "boxplot", groups: [{ name: "Control", values: [1, 2, 3, 4, 5, 6, 7, 8, 100] }, { name: "Drug A", values: [4, 5, 6, 7, 8] }], label: "" }],
};
const eb = expandGraph(box);
check("box plot x window = 0.5 to 2.5", eb.xMin === 0.5 && eb.xMax === 2.5);
check("box plot tick names", eb.categories?.join("|") === "Control|Drug A");
check("box plot LaTeX has group names", graphToLatex(box).includes("xticklabels={{Control},{Drug A}}"));

const bars: GraphSpec = {
  id: "eb", title: "", xLabel: "", yLabel: "", xMin: 0, xMax: 3,
  series: [{ kind: "data", style: "bar", points: [[1, 5], [2, 7]], errors: [[0.5, 0.5], [0.3, 0.8]], label: "" }],
};
check("error bars in LaTeX", graphToLatex(bars).includes("(2,7) += (0,0.8) -= (0,0.3)"));
const shaded: GraphSpec = {
  id: "sh", title: "", xLabel: "", yLabel: "", xMin: -4, xMax: 4,
  series: [{ kind: "distribution", dist: "normal", params: { mu: 0, sigma: 1 }, shade: { from: -1, to: 1 }, label: "" }],
};
check("shading in LaTeX", graphToLatex(shaded).includes("draw=none"));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
