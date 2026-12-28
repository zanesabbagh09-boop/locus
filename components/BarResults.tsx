"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import MathText from "@/components/MathText";
import { fieldColor, fieldMark } from "@/lib/fields";
import type { Hit, Results } from "@/lib/searchResults";
import { kindOf } from "@/lib/useSearch";

export type Choice = { key: string; href: string; hit?: Hit; person?: { name: string; papers: number }; all?: string };

// What opens under the bar's search as you type: people, then papers and ideas, then the way to all of them.
// (Loaded with the first letter typed: it draws math, which most pages with a bar don't.)
export default function BarResults({ id, choices, at, results, failed, onPick, onPoint }: { id: string; choices: Choice[]; at: number; results: Results | null; failed: boolean; onPick: () => void; onPoint: (i: number) => void }) {
  if (failed) return <p className="locus-meta px-4 py-3 text-muted">% search couldn&apos;t be reached. try again in a moment.</p>;
  if (!results) return null;
  return (
    <>
      <p role="status" className={results.count === 0 && choices.length === 0 ? "locus-meta px-4 py-3 text-muted" : results.meant ? "locus-meta border-b border-rule px-4 py-2.5 text-muted" : "sr-only"}>
        {results.count === 0 && choices.length === 0 ? "% nothing matches." : results.meant ? `% showing “${results.meant}”` : `${results.count} ${results.count === 1 ? "result" : "results"}`}
      </p>
      <ul id={id} role="listbox" aria-label="Results">
        {choices.map((c, i) => (
          <li key={c.key} id={`${id}-${i}`} role="option" aria-selected={i === at}>
            <Link href={c.href} tabIndex={-1} onClick={onPick} onPointerMove={() => i !== at && onPoint(i)} className={`flex min-h-11 gap-3 px-4 py-2.5 ${i === at ? "bg-panel" : ""} ${c.all ? "locus-meta items-center border-t border-rule text-soft" : ""}`}>
              {c.all ? (
                c.all
              ) : c.person ? (
                <>
                  <span className="min-w-0 flex-1 truncate font-sans text-[17px] font-bold text-paper">{c.person.name}</span>
                  <span className="locus-meta shrink-0 self-center text-muted">
                    {c.person.papers} {c.person.papers === 1 ? "paper" : "papers"}
                  </span>
                </>
              ) : (
                c.hit && (
                  <>
                    <span aria-hidden="true" className="mt-[0.4em] h-3 w-3 shrink-0" style={{ background: fieldMark(c.hit.field) }} />
                    <span className="min-w-0 flex-1" style={{ "--tone": fieldColor(c.hit.field) } as CSSProperties}>
                      <span data-at={i === at || undefined} className={`locus-found-title line-clamp-2 font-sans text-[17px] leading-snug text-paper ${c.hit.kind === "paper" ? "font-bold" : ""}`}>
                        <MathText inline text={c.hit.title} />
                      </span>
                      <span className="locus-meta mt-0.5 block truncate text-muted">
                        {kindOf(c.hit)} by {c.hit.authorName}, <span className="font-medium text-(--tone)">{c.hit.field.toLowerCase()}</span>
                      </span>
                    </span>
                  </>
                )
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
