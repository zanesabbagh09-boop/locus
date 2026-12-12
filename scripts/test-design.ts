// npx -y tsx scripts/test-design.ts: the design file's text color reaches floats and footnotes, graphs draw their
// axes in it, and a paper with cross-references tells the engine to run a second pass.
import { buildCompileInput } from "../lib/design/buildCompileInput";
import { DEFAULT_DESIGN } from "../lib/documents/defaults";
import { graphToLatex } from "../lib/graphs/pgf";
import type { GraphSpec } from "../lib/graphs/types";

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
};
const meta = { title: "", author: "", abstract: "" };
const red = { ...DEFAULT_DESIGN, backgroundColor: "#B3261E", textColor: "#FFFFFF" };
const doc = (body: string) => `\\documentclass{article}\n\\begin{document}\n${body}\n\\end{document}\n`;

const sty = buildCompileInput(doc("x"), red, meta).files["theorem-design.sty"] as string;
check("locustext is the panel's text color", sty.includes("\\definecolor{locustext}{HTML}{FFFFFF}"));
check("\\normalcolor is the text color (floats, footnotes)", sty.includes("\\renewcommand{\\normalcolor}{\\color{locustext}}\\normalcolor"));

const main = (body: string) => buildCompileInput(doc(body), DEFAULT_DESIGN, meta).files["main.tex"] as string;
check("a \\ref asks for a second pass", /% passes: \\label\{\}/.test(main("see~\\ref{a}")));
check("a \\cite asks for a second pass", /% passes:/.test(main("\\cite{k}")));
check("a table of contents asks for a third", /% passes: \\tableofcontents/.test(main("\\tableofcontents")));
check("no references: one pass", !/% passes:/.test(main("plain text")));
check("the hint sits after the aux cache key line", main("\\label{a}").split("\n")[0].startsWith("% aux cache key"));

const g2 = graphToLatex({ id: "t2", title: "", xLabel: "$x$", yLabel: "$y$", xMin: 0, xMax: 10, series: [{ kind: "function", expr: "sin(x)", label: "wave" }] } as GraphSpec);
check("graphs: the legend has no fill, its text in locustext", g2.includes("legend style={draw=locustext, fill=none, text=locustext}"));
check("graphs: locustext provided (black without the design file)", g2.includes("\\providecolor{locustext}{HTML}{000000}"));
check("graphs: axes, ticks and labels in locustext", /axis line style=\{draw=locustext\}.*tick style=\{draw=locustext\}.*label style=\{text=locustext\}/.test(g2));

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
