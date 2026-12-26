import katex from "katex";
import "katex/contrib/mhchem"; // \ce{…}, as everywhere else math is drawn (components/MathText.tsx)
import { mathFallback, previewParts } from "./abstract";

// A preview, drawn: the words as text, each piece of math as KaTeX's HTML, made from the math's own LaTeX.
// Nothing is stripped out of math on the way here (previewParts keeps it whole). Math KaTeX can't draw is given as
// readable text instead (≈, ³…), never half-drawn; so is math an old stored excerpt already broke, which only
// happens when the paper's source couldn't be read to cut it again (lib/publications/excerpts.ts).
// `after`: the punctuation that follows the math, kept with it so "37.8." never leaves its period on the next line.
export type Drawn = { math: false; text: string } | { math: true; html: string | null; text: string; after: string };

function katexHtml(tex: string): string | null {
  try {
    // trust: false (said out loud): no \href, \url or raw HTML from what people write; maxExpand stops runaway macros
    return katex.renderToString(tex, { displayMode: false, throwOnError: true, trust: false, maxExpand: 1000 });
  } catch {
    return null;
  }
}

export function drawPreview(text: string): Drawn[] {
  const out: Drawn[] = [];
  for (const part of previewParts(text)) {
    const last = out[out.length - 1];
    if (part.math) {
      out.push({ math: true, html: part.damaged ? null : katexHtml(part.tex), text: mathFallback(part.tex), after: "" });
      continue;
    }
    const punct = last?.math ? (/^[.,;:!?)\]]+/.exec(part.text)?.[0] ?? "") : "";
    if (punct && last?.math) last.after += punct;
    const rest = part.text.slice(punct.length);
    if (rest) out.push({ math: false, text: rest });
  }
  return out;
}
