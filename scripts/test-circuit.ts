import { CIRCUIT_GALLERY, EXAMPLE_CIRCUIT, circuitProblem, circuitToLatex, findCircuitsInSource } from "../lib/physics/circuit";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};

check("every gallery circuit passes the checks", CIRCUIT_GALLERY.every((g) => circuitProblem({ code: g.code, caption: g.name }) === null),
  CIRCUIT_GALLERY.map((g) => `${g.name}: ${circuitProblem({ code: g.code, caption: g.name })}`).join("; "));
const latex = circuitToLatex({ code: "\\draw (0,0) to[R] (2,0);\n\n\n\\draw (2,0) to[C] (4,0);", caption: "Two parts" });
check("blank lines removed, code indented", latex.includes("  \\begin{circuitikz}\n    \\draw (0,0) to[R] (2,0);\n    \\draw (2,0) to[C] (4,0);\n  \\end{circuitikz}"), latex);
check("\\input is blocked", circuitProblem({ code: "\\input{secret}", caption: "" }) !== null);
check("\\end{circuitikz} is blocked", circuitProblem({ code: "\\draw (0,0); \\end{circuitikz}", caption: "" }) !== null);
check("unbalanced ( caught", circuitProblem({ code: "\\draw (0,0 -- (1,1);", caption: "" }) !== null);
const op = CIRCUIT_GALLERY.find((g) => g.name === "Inverting op-amp")!;
const src = `Intro.\n\n${circuitToLatex(EXAMPLE_CIRCUIT)}\n\n${circuitToLatex({ code: op.code, caption: "" })}\n\nEnd.`;
const found = findCircuitsInSource(src);
check("finds both circuits", found.length === 2, String(found.length));
check("round trip: code and caption come back", found[0]?.code === EXAMPLE_CIRCUIT.code && found[0]?.caption === EXAMPLE_CIRCUIT.caption, JSON.stringify(found[0]));
check("round trip: multi-line op-amp comes back exactly", found[1]?.code === op.code && found[1]?.caption === "");
check("block = the whole figure", src.slice(found[0].blockStart, found[0].blockEnd).startsWith("\\begin{figure}") && src.slice(found[0].blockStart, found[0].blockEnd).endsWith("\\end{figure}"));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
