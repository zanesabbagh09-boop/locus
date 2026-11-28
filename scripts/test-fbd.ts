import { PRESETS, fbdShapes, fbdToLatex, findFbdsInSource, labelProblem } from "../lib/physics/fbd";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const arrows = (i: number) => fbdShapes(PRESETS[i].body).filter((s) => s.t === "arrow");

const table = arrows(0)[0];
check("table: N leaves the top edge at (0, 0.5)", table.t === "arrow" && near(table.from[0], 0) && near(table.from[1], 0.5), JSON.stringify(table));
check("table: N ends at (0, 1.8)", table.t === "arrow" && near(table.to[1], 1.8));
const incline = arrows(2)[0];
check("incline 30°: N starts at 0.5(cos120°, sin120°)", incline.t === "arrow" && near(incline.from[0], -0.25) && near(incline.from[1], 0.5 * Math.sin((120 * Math.PI) / 180)), JSON.stringify(incline));
check("incline draws the slope and the θ arc", fbdShapes(PRESETS[2].body).some((s) => s.t === "arc"));

const latex = fbdToLatex(PRESETS[0].body);
check("PDF: N arrow with its label above the tip", latex.includes("\\draw[-stealth, very thick] (0,0.5) -- (0,1.8) node[anchor=270, inner sep=2pt] {$\\vec{N}$};"), latex);
check("PDF: settings hidden in a comment", latex.includes("% locus-fbd: {"));
const back = findFbdsInSource(`Text.\n\n${latex}\n\nMore.`);
const same = (a: typeof PRESETS[0]["body"], b: typeof PRESETS[0]["body"]) =>
  a.shape === b.shape && a.name === b.name && a.incline === b.incline && a.caption === b.caption && JSON.stringify(a.forces) === JSON.stringify(b.forces);
check("round trip: the same diagram comes back", back.length === 1 && same(back[0].body, PRESETS[0].body), `found ${back.length}`);
const tampered = latex.replace("$\\\\vec{N}$", "\\\\input{x}");
check("tampered comment is rejected", findFbdsInSource(tampered).length === 0, String(tampered.includes("input")));
check("labels: $\\vec{N}$ ok, \\input blocked", labelProblem("$\\vec{N}$") === null && labelProblem("\\input{x}") !== null);
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
