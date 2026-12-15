import "katex/dist/katex.min.css";
import { drawPreview } from "@/lib/tex/draw";

// A paper's abstract or excerpt on a card or a row (Discover and its search, a field's page, profiles, the library,
// the embed): the words with their LaTeX turned into characters, and inline math drawn by KaTeX from the math's own
// source (lib/tex/draw.ts). Inline only: a card has no room for display math.
export default function TexPreview({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className}>
      {drawPreview(text).map((p, i) => {
        if (!p.math) return <span key={i}>{p.text}</span>;
        // math and the punctuation right after it stay on one line
        return (
          <span key={i} className="whitespace-nowrap">
            {p.html ? <span dangerouslySetInnerHTML={{ __html: p.html }} /> : p.text}
            {p.after}
          </span>
        );
      })}
    </span>
  );
}
