// Structural formulas with chemfig: "*6(-=-=-=)" is benzene, "H_3C-CH_2-OH" is ethanol.
// The PDF draws them; the site can't (KaTeX has no chemfig), so the editor's preview is the PDF itself.

export const CHEMFIG_PREAMBLE = "\\usepackage{chemfig}";
export const HAS_CHEMFIG = /\\usepackage(\[[^\]]*\])?\{[^}]*chemfig/;

export type StructureLayout = "figure" | "inline";
export type Structure = { code: string; caption: string; layout: StructureLayout };

// Starters, each checked in a real compile. formula is for the site's preview (mhchem).
export const GALLERY: { name: string; formula: string; code: string }[] = [
  { name: "Benzene", formula: "C6H6", code: "*6(-=-=-=)" },
  { name: "Cyclohexane", formula: "C6H12", code: "*6(------)" },
  { name: "Toluene", formula: "C7H8", code: "*6(-=-=(-CH_3)-=)" },
  { name: "Phenol", formula: "C6H5OH", code: "*6(-=-=(-OH)-=)" },
  { name: "Pyridine", formula: "C5H5N", code: "*6(=N-=-=-)" },
  { name: "Naphthalene", formula: "C10H8", code: "*6(-=*6(-=-=-)-=-=)" },
  { name: "Acetone", formula: "C3H6O", code: "CH_3-C(=[2]O)-CH_3" },
  { name: "Ethene", formula: "C2H4", code: "H_2C=CH_2" },
  { name: "Ethyne", formula: "C2H2", code: "HC~CH" },
  { name: "Carbon dioxide", formula: "CO2", code: "O=C=O" },
  { name: "Water", formula: "H2O", code: "O(-[5]H)-[7]H" },
  { name: "Methane", formula: "CH4", code: "C(-[2]H)(-[4]H)(-[6]H)-H" },
  { name: "Glycine", formula: "C2H5NO2", code: "H_2N-CH_2-C(=[1]O)-[7]OH" },
];
export const EXAMPLE_STRUCTURE: Structure = { code: GALLERY[0].code, caption: "Benzene", layout: "figure" };

const ALLOWED = new Set([
  "alpha", "beta", "gamma", "delta", "epsilon", "theta", "lambda", "mu", "nu", "pi", "rho", "sigma", "tau", "phi", "chi", "psi", "omega",
  "Gamma", "Delta", "Theta", "Lambda", "Pi", "Sigma", "Phi", "Psi", "Omega",
  "oplus", "ominus", "cdot", "circ", "chemabove", "chembelow", "lewis", "Lewis",
]);

function balanced(text: string, open: string, close: string) {
  let depth = 0;
  for (const c of text) {
    if (c === open) depth++;
    else if (c === close && --depth < 0) return false;
  }
  return depth === 0;
}

export function structureProblem(s: Structure): string | null {
  const code = s.code.trim();
  if (!code) return "Type a structure, or pick one from the gallery";
  if (!balanced(code, "{", "}")) return "The { and } don't pair up";
  if (!balanced(code, "[", "]")) return "The [ and ] don't pair up";
  if ((code.match(/\$/g) ?? []).length % 2 !== 0) return "A $ is never closed";
  if (/[%#&]/.test(code + s.caption)) return "% # & can't be used here";
  for (const m of code.matchAll(/\\([a-zA-Z]+|.)/g)) {
    if (!ALLOWED.has(m[1])) return `\\${m[1]} isn't allowed here`;
  }
  if (!balanced(s.caption, "{", "}")) return "The caption's { and } don't pair up";
  return null;
}

export function structureToLatex(s: Structure): string {
  const chem = `\\chemfig{${s.code.trim()}}`;
  if (s.layout === "inline") return chem;
  const lines = ["\\begin{figure}[!htbp]", "  \\centering", `  ${chem}`];
  if (s.caption.trim()) lines.push(`  \\caption{${s.caption.trim()}}`);
  lines.push("\\end{figure}");
  return lines.join("\n");
}

// The text inside {…} that starts at `open` (the "{"), braces matched; -1 end if it never closes.
function group(text: string, open: number) {
  let depth = 0;
  for (let j = open; j < text.length; j++) {
    if (text[j] === "{") depth++;
    else if (text[j] === "}" && --depth === 0) return { inner: text.slice(open + 1, j), end: j + 1 };
  }
  return { inner: "", end: -1 };
}

export type FoundStructure = { code: string; caption: string; layout: StructureLayout; blockStart: number; blockEnd: number };

// Every \chemfig{…} in the paper. One that sits alone in a figure takes the whole figure with it.
export function findStructuresInSource(source: string): FoundStructure[] {
  const out: FoundStructure[] = [];
  let i = source.indexOf("\\chemfig{");
  while (i !== -1 && out.length < 50) {
    const { inner, end } = group(source, i + 8);
    if (end === -1) break;
    let found: FoundStructure = { code: inner, caption: "", layout: "inline", blockStart: i, blockEnd: end };
    const b = source.lastIndexOf("\\begin{figure}", i);
    const closeBefore = b === -1 ? -1 : source.indexOf("\\end{figure}", b);
    if (b !== -1 && closeBefore > i) {
      const e = closeBefore + "\\end{figure}".length;
      const body = source.slice(b, e);
      const alone = body.split("\\chemfig{").length === 2 && !/\\includegraphics|tikzpicture|\\ce\{/.test(body.replace(source.slice(i, end), ""));
      if (alone) {
        const c = body.indexOf("\\caption{");
        found = { ...found, layout: "figure", caption: c === -1 ? "" : group(body, c + 8).inner, blockStart: b, blockEnd: e };
      }
    }
    out.push(found);
    i = source.indexOf("\\chemfig{", end);
  }
  return out;
}
