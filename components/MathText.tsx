import katex from "katex";
import "katex/contrib/mhchem"; // adds \ce{…} (chemistry) to KaTeX
import "katex/dist/katex.min.css";

// Splits text into plain parts and math parts:
//   $$ ... $$  → display math (its own centered line)
//   $ ... $    → inline math
const MATH = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

// inline: render as a <span> inside running text (line breaks fold into spaces).
export default function MathText({ text, className, inline }: { text: string; className?: string; inline?: boolean }) {
  const parts = text.split(MATH);
  const Tag = inline ? "span" : "div";

  return (
    <Tag className={inline ? className : `whitespace-pre-wrap ${className ?? ""}`}>
      {parts.map((part, i) => {
        const display = part.startsWith("$$") && part.endsWith("$$") && part.length > 4;
        const inline = !display && part.startsWith("$") && part.endsWith("$") && part.length > 2;

        if (!display && !inline) return <span key={i}>{part}</span>; // plain text (React escapes it safely)

        const tex = display ? part.slice(2, -2) : part.slice(1, -1);
        // throwOnError: false → a typo shows red LaTeX instead of crashing the page.
        // KaTeX's default "trust: false" blocks links and HTML inside math, so user posts can't inject anything.
        const html = katex.renderToString(tex, { displayMode: display, throwOnError: false });
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </Tag>
  );
}