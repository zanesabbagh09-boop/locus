import type { ReactNode } from "react";
import katex from "katex";
import "katex/contrib/mhchem"; // adds \ce{…} (chemistry) to KaTeX
import "katex/dist/katex.min.css";
import { fieldColor } from "@/lib/fields";
import { fieldsSaid } from "@/lib/fieldWords";

// Splits text into plain parts and math parts:
//   $$ ... $$  → display math (its own centered line)
//   $ ... $    → inline math
const MATH = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

const URL = /(https?:\/\/[^\s<>"]*[^\s<>"'.,;:!?)\]}])/g;
// Plain words, with the addresses in them pressable (somebody else's link: not vouched for, and in a new tab).
const linked = (text: string): ReactNode =>
  text.split(URL).map((bit, i) =>
    i % 2 ? (
      <a key={i} href={bit} target="_blank" rel="nofollow ugc noopener noreferrer" className="underline underline-offset-4 hover:text-paper">
        {bit}
      </a>
    ) : (
      bit
    ),
  );

// Plain words, with the fields they name in those fields' colors.
const named = (text: string): ReactNode => {
  const said = fieldsSaid(text);
  if (!said.length) return text;
  return [
    ...said.flatMap((w, i) => [
      text.slice(said[i - 1]?.to ?? 0, w.from),
      <span key={i} style={{ color: fieldColor(w.field) }}>
        {text.slice(w.from, w.to)}
      </span>,
    ]),
    text.slice(said[said.length - 1].to),
  ];
};

// said: a field named in it is in its color (ideas).
// links: addresses in it can be pressed (comments, reports).
// inline: render as a <span> inside running text (line breaks fold into spaces).
export default function MathText({ text, className, inline, links, said }: { text: string; className?: string; inline?: boolean; links?: boolean; said?: boolean }) {
  const parts = text.split(MATH);
  const Tag = inline ? "span" : "div";

  return (
    <Tag className={inline ? className : `whitespace-pre-wrap [overflow-wrap:anywhere] ${className ?? ""}`}>
      {parts.map((part, i) => {
        const display = part.startsWith("$$") && part.endsWith("$$") && part.length > 4;
        const inline = !display && part.startsWith("$") && part.endsWith("$") && part.length > 2;

        if (!display && !inline) return <span key={i}>{links ? linked(part) : said ? named(part) : part}</span>; // plain text (React escapes it safely)

        const tex = display ? part.slice(2, -2) : part.slice(1, -1);
        // throwOnError: false → a typo shows red LaTeX instead of crashing the page.
        // Everything people write (titles, abstracts, comments, ideas, margin notes) reaches the page here or as
        // plain React text. trust: false (said out loud, not left to the default) renders no \href, \url, \includegraphics
        // or raw HTML, so math can't carry a link or a script; maxExpand stops a macro that grows forever.
        const html = katex.renderToString(tex, { displayMode: display, throwOnError: false, trust: false, maxExpand: 1000 });
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </Tag>
  );
}