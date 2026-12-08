import Link from "next/link";
import type { CSSProperties } from "react";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import { fieldColor } from "@/lib/fields";
import { UPRIGHT } from "@/lib/publications/book";
import type { CardData } from "@/app/p/[slug]/card/[n]/load";

// One statement from inside a paper, as a card: paper-colored whatever the theme, set the way the paper sets
// it, sealed with its author's crest. Drawn on the card's own page and inside embeds on other sites
// (`outside`: its links open in a new tab, so they leave the frame).
export default function TheoremCard({ card, outside = false }: { card: CardData; outside?: boolean }) {
  const { paper, fragment } = card;
  const year = new Date(paper.publishedAt).getUTCFullYear();
  const away = outside ? { target: "_blank", rel: "noopener" } : {};
  return (
    <article
      className="locus-rise mx-auto max-w-[720px] bg-[#fdf6e3] text-[#073642] shadow-[0_18px_60px_rgba(0,0,0,0.5)]"
      style={{ "--field": fieldColor(paper.field) } as CSSProperties}
    >
      <div className="h-1.5 bg-[var(--field)]" />
      <div className="px-6 pb-6 pt-5 sm:px-11 sm:pb-9 sm:pt-6">
        <p className="flex flex-wrap justify-between gap-x-4 font-mono text-[11px] uppercase tracking-[0.24em] text-[#93a1a1]">
          <span>
            locus · <span className="text-[var(--field)]">{paper.field}</span>
          </span>
          <span>{year}</span>
        </p>
        {card.named && <p className="mt-6 font-mono text-[12.5px] text-[#b58900]">★ {card.label}</p>}
        {fragment.kind === "theorem" ? (
          <p className={`${card.named ? "mt-2" : "mt-6"} text-[21px] leading-[1.6] sm:text-[26px] [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden`}>
            <b>{fragment.env}</b>
            {fragment.title && (
              <>
                {" "}
                (<MathText inline text={fragment.title} />)
              </>
            )}
            <b>.</b> <MathText inline text={fragment.tex} className={UPRIGHT.has(fragment.env) ? undefined : "italic"} />
          </p>
        ) : (
          <MathText text={`$$${fragment.tex}$$`} className="mt-6 overflow-x-auto overflow-y-hidden text-[22px] sm:text-[28px] [&_.katex-display]:my-3" />
        )}
        <div className="mt-8 flex items-center gap-3.5 border-t border-[#e4dcc4] pt-5">
          <CrestMark seed={paper.authorId} size={42} />
          <p className="min-w-0 text-[16.5px] leading-snug">
            <Link href={`/u/${paper.authorId}`} {...away} className="underline-offset-4 hover:underline">
              {paper.authorName}
            </Link>
            <span className="block truncate italic text-[#586e75]">
              in{" "}
              <Link href={`/p/${paper.slug}`} {...away} className="underline-offset-4 hover:underline">
                <MathText inline text={paper.title || "Untitled"} />
              </Link>
            </span>
          </p>
          <span aria-hidden="true" className="ml-auto text-[24px] leading-none">
            ∎
          </span>
        </div>
      </div>
    </article>
  );
}
