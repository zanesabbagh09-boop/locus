import { evaluate, parse } from "../lib/graphs/expr";
import { expandGraph } from "../lib/graphs/expand";
import { graphToLatex } from "../lib/graphs/pgf";
import type { GraphSpec } from "../lib/graphs/types";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};
const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) < tol;
const throws = (f: () => unknown) => { try { f(); return false; } catch { return true; } };

check("F = xy at (2, 3) is 6", near(evaluate(parse("x*y", ["x"], ["y"]), 2, 3), 6));
check("y is rejected in one-variable formulas", throws(() => parse("x + y")));

const field = (normalize?: boolean): GraphSpec => ({
  id: "vf", title: "", xLabel: "$x$", yLabel: "$y$", xMin: -2, xMax: 2,
  series: [{ kind: "vectorfield", fx: "-y", fy: "x", density: 4, normalize, label: "" }],
});
const v = expandGraph(field()).series[0].vectors ?? [];
check("4 × 4 grid → 16 arrows", v.length === 16, String(v.length));
check("rotation: every arrow ⟂ its position (r · F = 0)", v.every(([x, y, dx, dy]) => near((x + dx / 2) * dx + (y + dy / 2) * dy, 0)));
const lens = v.map(([, , dx, dy]) => Math.hypot(dx, dy));
check("longest arrow = 0.85 of a cell (cell = 1)", near(Math.max(...lens), 0.85), String(Math.max(...lens)));
const same = (expandGraph(field(true)).series[0].vectors ?? []).map(([, , dx, dy]) => Math.hypot(dx, dy));
check("Same length: all arrows equal", same.every((l) => near(l, 0.85)));

const latex = graphToLatex(field());
check("PDF: \\draw with ONE backslash", latex.includes("\n      \\draw[-stealth") && !latex.includes("\\\\draw"));
check("PDF: invisible dots stretch the axes", latex.includes("\\addplot[draw=none, mark=none, forget plot]"));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
