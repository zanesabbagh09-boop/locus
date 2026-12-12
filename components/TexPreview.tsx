import katex from "katex";
import "katex/dist/katex.min.css";
import { mathFallback, previewParts, type Part } from "@/lib/tex/abstract";

type Glued = { math: false; text: string } | { math: true; tex: string; damaged?: boolean; after: string };
// Punctuation that follows math moves into the math's part.
function glue(parts: Part[]): Glued[] {
  const out: Glued[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (!p.math) {
      const punct = last?.math ? (/^[.,;:!?)\]]+/.exec(p.text)?.[0] ?? "") : "";
      if (punct && last?.math) last.after += punct;
      const rest = p.text.slice(punct.length);
      if (rest) out.push({ math: false, text: rest });
    } else out.push({ math: true, tex: p.tex, damaged: p.damaged, after: "" });
  }
  return out;
}

function drawn(tex: string, damaged?: boolean) {
  if (damaged) return mathFallback(tex);
  try {
    // trust: false (said out loud): no \\href, \\url or raw HTML from what people write; maxExpand stops runaway macros
    const html = katex.renderToString(tex, { displayMode: false, throwOnError: true, trust: false, maxExpand: 1000 });
    return <span dangerouslySetInnerHTML={{ __html: html }} />;
  } catch {
    return mathFallback(tex);
  }
}

// A paper's abstract or excerpt on a card (Discover and its search, profiles, the library): the words with their
// LaTeX turned into characters, inline math drawn by KaTeX, and math KaTeX can't draw shown as readable text,
// never half-drawn (lib/tex/abstract.ts). Inline only: a card has no room for display math.
export default function TexPreview({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className}>
      {glue(previewParts(text)).map((p, i) => {
        if (!p.math) return <span key={i}>{p.text}</span>;
        // math and the punctuation right after it stay on one line ("37.8." never leaves its period behind)
        return (
          <span key={i} className="whitespace-nowrap">
            {drawn(p.tex, p.damaged)}
            {p.after}
          </span>
        );
      })}
    </span>
  );
}
