"use client";

import { useState } from "react";
import Link from "next/link";
import MathText from "@/components/MathText";
import { fieldColor, fieldMark } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import { plainSummary } from "@/lib/tex/plain";

// Where a page of a paper cites another paper on locus ("[7]"), the number is a link to it, and pointing at it (or
// tabbing to it) shows what it is: its title, who wrote it, and how it starts. Links the PDF has of its own work too.
export type Spot = { x: number; y: number; w: number; h: number; paper?: PublicationSummary; label?: string; url?: string; to?: { page: number; y: number } }; // px on the page
const CARD = 320;

export default function CitedMarks({ spots, width }: { spots: Spot[]; width: number }) {
  const [shown, setShown] = useState<number | null>(null);
  const on = shown === null ? null : spots[shown];
  return (
    <>
      {spots.map((s, i) => {
        const place = { left: s.x, top: s.y, width: s.w, height: s.h };
        if (s.paper)
          return (
            <Link
              key={i}
              href={`/p/${s.paper.slug}`}
              aria-label={`${s.label}: ${plainSummary(s.paper.title, 120)}, by ${s.paper.authorName}`}
              onPointerEnter={(e) => e.pointerType !== "touch" && setShown(i)}
              onPointerLeave={() => setShown(null)}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && setShown(i)}
              onBlur={() => setShown(null)}
              onKeyDown={(e) => e.key === "Escape" && setShown(null)}
              className="locus-cited"
              style={{ ...place, "--tone": fieldMark(s.paper.field) } as React.CSSProperties}
            />
          );
        if (s.to)
          return (
            <a
              key={i}
              href={`#page-${s.to.page}`}
              aria-label={`to page ${s.to.page}`}
              tabIndex={-1}
              className="locus-cited"
              style={place}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                const page = document.getElementById(`page-${s.to!.page}`);
                if (!page) return;
                e.preventDefault();
                window.history.pushState(window.history.state, "", `#page-${s.to!.page}`);
                window.scrollTo({ top: page.getBoundingClientRect().top + window.scrollY + s.to!.y * page.clientHeight - window.innerHeight / 3 });
              }}
            />
          );
        return <a key={i} href={s.url} target="_blank" rel="noopener noreferrer nofollow ugc" aria-label={s.url} className="locus-cited" style={place} />;
      })}
      {on?.paper && (
        <div aria-hidden="true" className="pointer-events-none absolute z-10 border border-rule-strong bg-ink p-4 text-paper" style={{ width: Math.min(CARD, width - 16), left: Math.max(8, Math.min(on.x, width - CARD - 8)), ...(on.y > 190 ? { top: on.y - 8, transform: "translateY(-100%)" } : { top: on.y + on.h + 8 }) }}>
          <p className="locus-meta" style={{ color: fieldColor(on.paper.field) }}>
            {on.paper.field.toLowerCase()}, {on.paper.authorName}
          </p>
          <p className="mt-1.5 line-clamp-2 text-[17px] font-bold leading-[1.2] tracking-[-0.02em]">
            <MathText inline text={on.paper.title || "Untitled"} />
          </p>
          <p className="mt-1.5 line-clamp-2 text-[14px] leading-[1.45] text-soft">{plainSummary(on.paper.abstract || on.paper.excerpt, 160)}</p>
        </div>
      )}
    </>
  );
}
