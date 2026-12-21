"use client";

import { useState } from "react";
import TexPreview from "@/components/TexPreview";
import { mapName, type MapNode } from "@/lib/tex/proofmap";

// The proof map, drawn: the paper's results down the page in the order they're stated, and an arc from each
// to every earlier (or later) result its statement or proof cites. Point at one to see what it stands on
// (in the paper's field color) and what stands on it (in the text color). Press one to go to it in the paper.

const ROW = 30; // px per result
const GUTTER = 64; // px of room for the arcs

export default function ProofMap({ nodes, pages, onPick }: { nodes: MapNode[]; pages?: (number | null)[]; onPick?: (index: number) => void }) {
  const [on, setOn] = useState<number | null>(null);
  const edges = nodes.flatMap((n) => n.uses.map((to) => ({ from: n.id, to })));
  const usedBy = (id: number) => edges.filter((e) => e.to === id).length;
  const y = (id: number) => id * ROW + ROW / 2;
  return (
    <div className="relative" style={{ paddingLeft: GUTTER }} onMouseLeave={() => setOn(null)}>
      <svg aria-hidden="true" width={GUTTER} height={nodes.length * ROW} className="absolute left-0 top-0 overflow-visible">
        {edges.map((e, i) => {
          const reach = GUTTER - 10 - Math.min(GUTTER - 22, 9 * Math.abs(e.from - e.to));
          const tone = on === null ? "var(--color-rule-strong)" : e.from === on ? "var(--tone, var(--color-paper))" : e.to === on ? "var(--color-paper)" : "var(--color-rule)";
          const lit = on !== null && (e.from === on || e.to === on);
          return (
            <g key={i} opacity={on !== null && !lit ? 0.35 : 1}>
              <path d={`M${GUTTER - 4} ${y(e.to)}C${reach} ${y(e.to)} ${reach} ${y(e.from)} ${GUTTER - 4} ${y(e.from)}`} fill="none" stroke={tone} strokeWidth={lit ? 1.8 : 1.1} />
              <circle cx={GUTTER - 4} cy={y(e.from)} r={lit ? 3 : 2.3} fill={tone} />
            </g>
          );
        })}
      </svg>
      <ol>
        {nodes.map((n) => {
          const page = pages?.[n.id] ?? null;
          const dim = on !== null && on !== n.id && !nodes[on].uses.includes(n.id) && !n.uses.includes(on);
          return (
            <li key={n.id} style={{ height: ROW }} className={`flex items-center transition-opacity motion-reduce:transition-none ${dim ? "opacity-40" : ""}`}>
              <button
                type="button"
                onMouseEnter={() => setOn(n.id)}
                onFocus={() => setOn(n.id)}
                onBlur={() => setOn(null)}
                onClick={() => onPick?.(n.id)}
                disabled={!onPick || page === null}
                title={page === null ? undefined : `Go to it in the paper (p. ${page})`}
                className="group/row flex min-w-0 max-w-full items-baseline gap-2.5 py-[3px] text-left font-mono text-[12.5px] enabled:cursor-pointer"
              >
                <span className="shrink-0 text-paper underline-offset-4 group-enabled/row:group-hover/row:underline">
                  {mapName(n)}
                </span>
                {n.title && (
                  <span className="min-w-0 truncate font-sans text-[15px] italic text-soft">
                    <TexPreview text={n.title} />
                  </span>
                )}
                <span className="shrink-0 text-[11.5px] text-muted">{[n.uses.length > 0 && `uses ${n.uses.length}`, usedBy(n.id) > 0 && `used by ${usedBy(n.id)}`, page !== null && `p. ${page}`].filter(Boolean).join(", ")}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
