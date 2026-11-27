// Run with:  npx -y tsx scripts/test-graphs.ts
import { parse, evaluate, toPgf } from "../lib/graphs/expr";
import { graphToLatex } from "../lib/graphs/pgf";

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
