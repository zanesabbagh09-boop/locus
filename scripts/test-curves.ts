import { evaluate, parse } from "../lib/graphs/expr";
import { expandGraph } from "../lib/graphs/expand";
import { graphToLatex } from "../lib/graphs/pgf";
import type { GraphSpec } from "../lib/graphs/types";

let failed = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const throws = (f: () => unknown) => { try { f(); return false; } catch { return true; } };

check("cos(3t) at t=0 is 1", near(evaluate(parse("cos(3t)", ["t"]), 0), 1));
check("2theta at 1 is 2", near(evaluate(parse("2theta", ["theta", "t"]), 1), 2));
check("typed θ works: 2θ at 1 is 2", near(evaluate(parse("2θ", ["theta"]), 1), 2));
check("x is rejected when the variable is t", throws(() => parse("x + 1", ["t"])));
check("plain formulas still use x", near(evaluate(parse("x^2"), 3), 9));

const base = { title: "", xLabel: "$x$", yLabel: "$y$", xMin: -5, xMax: 5 };
const circle = expandGraph({ ...base, id: "c", series: [{ kind: "parametric", xExpr: "cos(t)", yExpr: "sin(t)", tMin: 0, tMax: 2 * Math.PI, label: "" }] }).series[0];
check("parametric circle: 401 points, all at distance 1", circle.kind === "data" && circle.points.length === 401 && circle.points.every(([x, y]) => near(Math.hypot(x, y), 1)));
const cardioid = expandGraph({ ...base, id: "p", series: [{ kind: "polar", expr: "1 + cos(theta)", thetaMin: 0, thetaMax: 2 * Math.PI, label: "" }] }).series[0];
check("cardioid starts at (2, 0)", cardioid.kind === "data" && near(cardioid.points[0][0], 2) && near(cardioid.points[0][1], 0));

const pw: GraphSpec = { ...base, id: "w", series: [{ kind: "piecewise", pieces: [{ expr: "x^2", from: -5, to: 0 }, { expr: "sqrt(x)", from: 0, to: 5 }], label: "" }] };
const pwLatex = graphToLatex(pw);
check("piecewise: each piece gets its own domain", pwLatex.includes("domain=-5:0") && pwLatex.includes("domain=0:5"));

const logged: GraphSpec = { ...base, id: "l", xMin: 1, xMax: 1000, xLog: true, yLog: true, series: [{ kind: "function", expr: "x^2", label: "" }],
  notes: [{ x: 10, y: 1000, text: "slope 2", to: [100, 10000] }] };
const logLatex = graphToLatex(logged);
check("log axes in LaTeX", logLatex.includes("xmode=log") && logLatex.includes("ymode=log"));
check("log y: no fill under the curve", !logLatex.includes("closedcycle"));
check("note and arrow in LaTeX", logLatex.includes("\\node[font=\\small") && logLatex.includes("\\draw[->, thick]"));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
