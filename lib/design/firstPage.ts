import { texToPlain } from "@/lib/tex/plain";

// The words of a paper's first page, for the small pages in \design: near enough to know it by (LaTeX sets the real one).
export type Piece = { kind: "head" | "text" | "math"; text: string };
const ENOUGH = 5000; // letters: more than any page holds

export function firstPage(source: string): Piece[] {
  const from = source.indexOf("\\begin{document}");
  const body = (from === -1 ? source : source.slice(from + 16))
    .replace(/^% cover: generated[\s\S]*?^% cover: end.*$/m, "")
    .replace(/(^|[^\\])%.*$/gm, "$1")
    .replace(/\\end\{document\}[\s\S]*/, "")
    .replace(/\\begin\{(figure|table|tikzpicture|abstract|titlepage)\*?\}[\s\S]*?\\end\{\1\*?\}/g, "\n\n")
    .replace(/\\(?:begin|end)\{(?!equation|align|gather|multline)[a-z]+\*?\}(?:\[[^\]]*\])?/g, "\n\n")
    .replace(/\\(?:maketitle|tableofcontents|clearpage|newpage|item)\b/g, "\n\n");
  const out: Piece[] = [];
  let sections = 0;
  let letters = 0;
  const add = (kind: Piece["kind"], tex: string) => {
    const text = texToPlain(tex).replace(/\s+/g, " ").trim();
    if (!text) return;
    letters += text.length;
    out.push({ kind, text });
  };
  const parts = /\\(sub)*section(\*?)\s*\{((?:[^{}]|\{[^{}]*\})*)\}|\\\[([\s\S]*?)\\\]|\\begin\{((?:equation|align|gather|multline)\*?)\}([\s\S]*?)\\end\{\5\}/g;
  let at = 0;
  const words = (tex: string) => tex.split(/\n\s*\n/).forEach((p) => add("text", p));
  for (let m = parts.exec(body); m && letters < ENOUGH; m = parts.exec(body)) {
    words(body.slice(at, m.index));
    if (m[3] !== undefined) add("head", m[1] || m[2] ? m[3] : `${++sections}  ${m[3]}`);
    else add("math", `$${m[4] ?? m[6]}$`);
    at = m.index + m[0].length;
  }
  if (letters < ENOUGH) words(body.slice(at));
  return out;
}
