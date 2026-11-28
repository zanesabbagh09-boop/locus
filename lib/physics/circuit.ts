// Circuits with circuitikz. The code is the inside of a circuitikz environment, e.g.
//   \draw (0,0) to[battery1, l=$V$] (0,3) to[R, l=$R$] (3,3) -- (3,0) -- (0,0);
// The PDF draws it (there's no circuitikz renderer for the browser), so the preview is the PDF itself.

export const CIRCUITIKZ_PREAMBLE = "\\usepackage[american]{circuitikz}"; // US-style zigzag resistors
export const HAS_CIRCUITIKZ = /\\usepackage(\[[^\]]*\])?\{[^}]*circuitikz/;

export type Circuit = { code: string; caption: string };

// Each one checked in a real compile.
const lines = (...l: string[]) => l.join("\n");
export const CIRCUIT_GALLERY: { name: string; code: string }[] = [
  { name: "Series RC", code: "\\draw (0,0) to[battery1, l=$V$] (0,3) to[R, l=$R$] (3,3) to[C, l=$C$] (3,0) -- (0,0);" },
  { name: "Series RLC (AC)", code: "\\draw (0,0) to[sV, l=$V(t)$] (0,3) to[R, l=$R$] (3,3) to[L, l=$L$] (6,3) to[C, l=$C$] (6,0) -- (0,0);" },
  {
    name: "Voltage divider",
    code: lines("\\draw (0,0) to[V, l=$V_{in}$] (0,4) -- (2,4) to[R, l=$R_1$, -*] (2,2) to[R, l=$R_2$] (2,0) -- (0,0);", "\\draw (2,2) to[short, -o] (4,2) node[right] {$V_{out}$};"),
  },
  { name: "Parallel resistors", code: lines("\\draw (0,0) to[battery1, l=$V$] (0,3) -- (4,3) to[R, l=$R_2$] (4,0) -- (0,0);", "\\draw (2,3) to[R, l=$R_1$, *-*] (2,0);") },
  { name: "LED + resistor", code: "\\draw (0,0) to[battery1, l=$V$] (0,3) to[R, l=$R$] (3,3) to[leD, l=LED] (3,0) -- (0,0);" },
  {
    name: "Inverting op-amp",
    code: lines(
      "\\draw (0,0) node[op amp] (A) {};",
      "\\draw (A.-) to[R, l_=$R_1$, -o] ++(-2.5,0) node[left] {$V_{in}$};",
      "\\draw (A.-) -- ++(0,1.5) coordinate (top) to[R, l=$R_f$] (A.out |- top) -- (A.out);",
      "\\draw (A.+) -- ++(0,-0.6) node[ground] {};",
      "\\draw (A.out) to[short, -o] ++(1,0) node[right] {$V_{out}$};",
    ),
  },
  { name: "Ammeter + voltmeter", code: lines("\\draw (0,0) to[battery1, l=$V$] (0,3) to[ammeter] (3,3) to[R, l=$R$] (3,0) -- (0,0);", "\\draw (3,3) -- (5,3) to[voltmeter] (5,0) -- (3,0);") },
  { name: "RC with a switch", code: "\\draw (0,0) to[battery1, l=$V$] (0,3) to[nos, l=$S$] (3,3) to[R, l=$R$] (6,3) to[C, l=$C$] (6,0) -- (0,0);" },
];
export const EXAMPLE_CIRCUIT: Circuit = { code: CIRCUIT_GALLERY[0].code, caption: "A series RC circuit" };

// Anything that could reach outside the drawing, or outside the document.
// Two kinds: \begin{…}/\end{…} matched exactly (they end in "}", where \b can't match), and words that must end there (\input, not \inputs).
const BLOCKED = /\\(?:(end\{circuitikz\}|begin\{document\}|end\{document\})|(input|include|usepackage|RequirePackage|documentclass|def|edef|gdef|xdef|let|newcommand|renewcommand|providecommand|write|immediate|openout|openin|read|catcode|csname|makeatletter|special)\b)/;

function balanced(text: string, open: string, close: string) {
  let depth = 0;
  for (const c of text) {
    if (c === open) depth++;
    else if (c === close && --depth < 0) return false;
  }
  return depth === 0;
}

export function circuitProblem(c: Circuit): string | null {
  const code = c.code.trim();
  if (!code) return "Type a circuit, or pick one from the gallery";
  const blocked = BLOCKED.exec(code);
  if (blocked) return `\\${blocked[1] ?? blocked[2]} can't be used inside a circuit`;
  if (!balanced(code, "{", "}")) return "The { and } don't pair up";
  if (!balanced(code, "[", "]")) return "The [ and ] don't pair up";
  if (!balanced(code, "(", ")")) return "The ( and ) don't pair up";
  if (/[%#&]/.test(c.caption)) return "The caption can't use % # &";
  if (!balanced(c.caption, "{", "}")) return "The caption's { and } don't pair up";
  return null;
}

const MARK = "% locus-circuit"; // marks figures this tab made, so Edit and Delete can find them

export function circuitToLatex(c: Circuit): string {
  const body = c.code
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "") // no blank lines inside the drawing
    .map((l) => `    ${l}`);
  const out = ["\\begin{figure}[!htbp]", "  \\centering", `  ${MARK}`, "  \\begin{circuitikz}", ...body, "  \\end{circuitikz}"];
  if (c.caption.trim()) out.push(`  \\caption{${c.caption.trim()}}`);
  out.push("\\end{figure}");
  return out.join("\n");
}

// The text inside {…} starting at `open` (the "{"), braces matched.
function group(text: string, open: number) {
  let depth = 0;
  for (let j = open; j < text.length; j++) {
    if (text[j] === "{") depth++;
    else if (text[j] === "}" && --depth === 0) return text.slice(open + 1, j);
  }
  return "";
}

export type FoundCircuit = Circuit & { blockStart: number; blockEnd: number };

export function findCircuitsInSource(source: string): FoundCircuit[] {
  const out: FoundCircuit[] = [];
  let i = source.indexOf(MARK);
  while (i !== -1 && out.length < 50) {
    const b = source.lastIndexOf("\\begin{figure}", i);
    const e = source.indexOf("\\end{figure}", i);
    if (b !== -1 && e !== -1 && source.indexOf("\\end{figure}", b) === e) {
      const fig = source.slice(b, e + "\\end{figure}".length);
      const open = fig.indexOf("\\begin{circuitikz}");
      const close = fig.indexOf("\\end{circuitikz}");
      if (open !== -1 && close > open) {
        const code = fig
          .slice(open + "\\begin{circuitikz}".length, close)
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l !== "")
          .join("\n");
        const c = fig.indexOf("\\caption{");
        out.push({ code, caption: c === -1 ? "" : group(fig, c + 8), blockStart: b, blockEnd: e + "\\end{figure}".length });
      }
    }
    i = source.indexOf(MARK, i + MARK.length);
  }
  return out;
}
