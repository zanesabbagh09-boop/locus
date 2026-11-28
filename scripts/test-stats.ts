import { histogram, linearFit, pdf, pmf } from "../lib/graphs/stats";
import { expandGraph } from "../lib/graphs/expand";
import { graphToLatex } from "../lib/graphs/pgf";
import type { GraphSpec } from "../lib/graphs/types";

let failed = 0;
const near = (name: string, got: number | undefined, want: number, tol = 1e-5) => {
  const ok = got !== undefined && Math.abs(got - want) < tol;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: got ${got}, want ${want}`);
};
// total area under a curve, by thin trapezoids
const area = (f: (x: number) => number, a: number, b: number, n = 20000) => {
  let sum = 0;
  const h = (b - a) / n;
  for (let i = 0; i < n; i++) sum += ((f(a + i * h) + f(a + (i + 1) * h)) / 2) * h;
  return sum;
};

near("normal peak = 1/sqrt(2pi)", pdf("normal", { mu: 0, sigma: 1 }, 0), 1 / Math.sqrt(2 * Math.PI));
near("gamma(2,1) at 1 = 1/e", pdf("gamma", { k: 2, theta: 1 }, 1), Math.exp(-1));
near("binomial(10,0.5) P(5) = 252/1024", pmf("binomial", { n: 10, p: 0.5 }, 5), 252 / 1024);
near("poisson(4) P(4) = 256e^-4/24", pmf("poisson", { lambda: 4 }, 4), (256 * Math.exp(-4)) / 24);
near("skew-normal with alpha=0 = normal", pdf("skew-normal", { xi: 0, omega: 1, alpha: 0 }, 0.7), pdf("normal", { mu: 0, sigma: 1 }, 0.7));
near("t(5) total area = 1", area((x) => pdf("t", { nu: 5 }, x), -200, 200), 1, 1e-3);
near("beta(2,5) total area = 1", area((x) => pdf("beta", { a: 2, b: 5 }, x), 0, 1), 1, 1e-4);
const fit = linearFit([[0, 1], [1, 3], [2, 5], [3, 7]]);
near("fit of y=2x+1: slope", fit?.slope, 2);
near("fit of y=2x+1: intercept", fit?.intercept, 1);
near("fit of y=2x+1: R^2", fit?.r2, 1);
const counts = histogram([1, 2, 2, 3, 3, 3], 3, false)?.heights.join(",");
if (counts !== "1,2,3") failed++;
console.log(`${counts === "1,2,3" ? "PASS" : "FAIL"}  histogram counts: got ${counts}, want 1,2,3`);
const d = histogram([1, 2, 2, 3, 3, 3], 3, true);
near("density bars: total area = 1", d ? d.heights.reduce((a, b) => a + b, 0) * d.width : undefined, 1);

const g: GraphSpec = {
  id: "s1", title: "Stats test", xLabel: "$x$", yLabel: "density", xMin: -4, xMax: 4,
  series: [
    { kind: "histogram", values: [-2.1, -1.4, -1.1, -0.8, -0.6, -0.3, -0.2, 0, 0.1, 0.3, 0.4, 0.7, 0.9, 1.2, 1.6, 2.3], bins: 8, density: true, label: "" },
    { kind: "distribution", dist: "normal", params: { mu: 0, sigma: 1 }, label: "" },
    { kind: "data", style: "scatter", points: [[-3, 0.05], [-1, 0.15], [1, 0.25], [3, 0.35]], trend: "linear", label: "" },
  ],
};
console.log("\nexpanded:", expandGraph(g).series.map((s) => (s.kind === "data" ? `data/${s.style}(${s.points.length})` : `function(${s.expr})`)).join("  "));
console.log(failed === 0 ? "ALL PASS\n" : `${failed} FAILED\n`);
console.log(graphToLatex(g));
