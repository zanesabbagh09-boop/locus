import { EXAMPLE_STRUCTURE, findStructuresInSource, structureProblem, structureToLatex } from "../lib/chem/structure";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};

const fig = structureToLatex({ code: "*6(-=-=(-OH)-=)", caption: "Phenol", layout: "figure" });
check("figure LaTeX", fig === "\\begin{figure}[!htbp]\n  \\centering\n  \\chemfig{*6(-=-=(-OH)-=)}\n  \\caption{Phenol}\n\\end{figure}", fig);
check("inline LaTeX", structureToLatex({ ...EXAMPLE_STRUCTURE, layout: "inline" }) === "\\chemfig{*6(-=-=-=)}");
check("unbalanced { caught", structureProblem({ ...EXAMPLE_STRUCTURE, code: "A-{B" }) !== null);
check("\\input blocked", structureProblem({ ...EXAMPLE_STRUCTURE, code: "\\input{x}" }) !== null);
check("$\\oplus$ allowed", structureProblem({ ...EXAMPLE_STRUCTURE, code: "N(-[2]H)$\\oplus$" }) === null);
check("odd $ caught", structureProblem({ ...EXAMPLE_STRUCTURE, code: "N$\\oplus" }) !== null);

const graph = "\\begin{figure}[!htbp]\n  \\centering\n  \\begin{tikzpicture}\\end{tikzpicture}\n  \\chemfig{A-B}\n\\end{figure}";
const src = `Ethanol \\chemfig{H_3C-CH_2-OH} is common.\n\n${fig}\n\n${graph}\n`;
const found = findStructuresInSource(src);
check("finds 3 structures", found.length === 3, String(found.length));
check("1st is in a sentence", found[0].layout === "inline" && src.slice(found[0].blockStart, found[0].blockEnd) === "\\chemfig{H_3C-CH_2-OH}");
check("2nd takes its whole figure, caption read back", found[1].layout === "figure" && src.slice(found[1].blockStart, found[1].blockEnd) === fig && found[1].caption === "Phenol");
check("3rd shares a figure with a plot: only the \\chemfig itself", found[2].layout === "inline");
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
