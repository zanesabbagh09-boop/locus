import Link from "next/link";
import type { CSSProperties } from "react";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import { FIELD_COLORS, fieldColor } from "@/lib/fields";
import { dayText } from "@/lib/locus/dayColor";
import { UPRIGHT } from "@/lib/publications/named";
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
      className="mx-auto w-full max-w-[720px] bg-white text-[#073642] shadow-[0_18px_60px_rgba(0,0,0,0.5)]"
      style={{ "--field": fieldColor(paper.field) } as CSSProperties}
    >
      <div className="h-1.5 bg-[var(--field)]" />
      <div className="px-6 pb-6 pt-5 sm:px-11 sm:pb-9 sm:pt-6">
        <p className="flex flex-wrap justify-between gap-x-4 font-mono text-[11px] uppercase tracking-[0.24em] text-[#586e75]">
          <span>
            locus, <span style={{ color: dayText(FIELD_COLORS[paper.field] ?? FIELD_COLORS.Other) }}>{paper.field}</span>
          </span>
          <span>{year}</span>
        </p>
        {card.named && <p className="mt-6 font-mono text-[12.5px] text-[#7a5d00]">★ {card.label}</p>}
        {/* wider than the card (a long display), the statement scrolls sideways: a region the keyboard can reach */}
        {fragment.kind === "theorem" ? (
          <p tabIndex={0} role="region" aria-label="the statement" className={`${card.named ? "mt-2" : "mt-6"} overflow-x-auto overflow-y-hidden text-[21px] leading-[1.6] outline-offset-4 sm:text-[26px]`}>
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
          <div tabIndex={0} role="region" aria-label="the equation" className="mt-6 overflow-x-auto overflow-y-hidden outline-offset-4">
            <MathText text={`$$${fragment.tex}$$`} className="text-[22px] sm:text-[28px] [&_.katex-display]:my-3" />
          </div>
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
