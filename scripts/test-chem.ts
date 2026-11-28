import katex from "katex";
import "katex/contrib/mhchem";
import { EXAMPLE_REACTION, reactionProblem, reactionToCe, reactionToLatex, type Reaction } from "../lib/chem/reaction";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};
const r = (patch: Partial<Reaction>): Reaction => ({ ...EXAMPLE_REACTION, ...patch });

check("numbered equation", reactionToLatex(EXAMPLE_REACTION) === "\\begin{equation}\n  \\ce{2H2 + O2 -> 2H2O}\n\\end{equation}", reactionToLatex(EXAMPLE_REACTION));
check("heat above the arrow", reactionToCe(r({ reactants: "CaCO3", products: "CaO + CO2", above: "\\Delta" })) === "\\ce{CaCO3 ->[{\\Delta}] CaO + CO2}");
check("above and below", reactionToCe(r({ arrow: "<=>", above: "\\Delta", below: "Pt" })) === "\\ce{2H2 + O2 <=>[{\\Delta}][{Pt}] 2H2O}");
check("inline has no equation wrapper", reactionToLatex(r({ layout: "inline" })) === "\\ce{2H2 + O2 -> 2H2O}");
check("unclosed { is caught", reactionProblem(r({ products: "H2{O" })) !== null);
check("\\input is blocked", reactionProblem(r({ above: "\\input{x}" })) !== null);
check("% is blocked", reactionProblem(r({ reactants: "H2 % O2" })) !== null);
check("Greek letters are fine", reactionProblem(r({ above: "\\Delta" })) === null);

// The site's renderer (KaTeX + mhchem) must understand everything we generate.
for (const arrow of ["->", "<=>", "<=>>", "<<=>", "<->", "<-"] as const) {
  const ce = reactionToCe(r({ arrow, above: "\\Delta", below: "cat." }));
  let ok = true;
  try { katex.renderToString(ce, { throwOnError: true }); } catch (e) { ok = false; console.log(String(e)); }
  check(`KaTeX renders ${arrow}`, ok);
}
check("KaTeX renders charges and states", (() => { try { katex.renderToString("\\ce{Ag+(aq) + Cl-(aq) -> AgCl v}", { throwOnError: true }); return true; } catch { return false; } })());
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
