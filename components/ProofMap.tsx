"use client";

import { useState } from "react";
import MathText from "@/components/MathText";
import { mapColor, mapName, type MapNode } from "@/lib/tex/proofmap";

// The proof map, drawn: the paper's results down the page in the order they're stated, and an arc from each
// to every earlier (or later) result its statement or proof cites. Point at one to see what it stands on
// (gold) and what stands on it (blue). Press one to go to it in the paper.

const ROW = 30; // px per result
const GUTTER = 108; // px of room for the arcs

export default function ProofMap({ nodes, pages, onPick }: { nodes: MapNode[]; pages?: (number | null)[]; onPick?: (index: number) => void }) {
  const [on, setOn] = useState<number | null>(null);
  const edges = nodes.flatMap((n) => n.uses.map((to) => ({ from: n.id, to })));
  const usedBy = (id: number) => edges.filter((e) => e.to === id).length;
  const y = (id: number) => id * ROW + ROW / 2;
  return (
    <div className="relative" style={{ paddingLeft: GUTTER }} onMouseLeave={() => setOn(null)}>
      <svg aria-hidden="true" width={GUTTER} height={nodes.length * ROW} className="absolute left-0 top-0 overflow-visible">
        {edges.map((e, i) => {
          const reach = GUTTER - 10 - Math.min(GUTTER - 22, 13 * Math.abs(e.from - e.to));
          const tone = on === null ? "var(--color-rule-strong)" : e.from === on ? "var(--color-accent)" : e.to === on ? "#268bd2" : "var(--color-rule)";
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
            <li key={n.id} style={{ height: ROW }} className={`flex items-center transition-opacity ${dim ? "opacity-40" : ""}`}>
              <button
                type="button"
                onMouseEnter={() => setOn(n.id)}
                onFocus={() => setOn(n.id)}
                onBlur={() => setOn(null)}
                onClick={() => onPick?.(n.id)}
                disabled={!onPick || page === null}
                title={page === null ? undefined : `Go to it in the paper (p. ${page})`}
                className="group flex min-w-0 max-w-full items-baseline gap-2.5 text-left font-mono text-[12.5px] enabled:cursor-pointer"
              >
                <span className="shrink-0 border-l-2 pl-2 text-paper group-enabled:group-hover:underline" style={{ borderColor: mapColor(n.kind) }}>
                  {mapName(n)}
                </span>
                {n.title && (
                  <span className="min-w-0 truncate font-serif text-[15px] italic text-soft">
                    <MathText inline text={n.title} />
                  </span>
                )}
                <span className="shrink-0 text-[11.5px] text-faint">
                  {n.uses.length > 0 && `uses ${n.uses.length}`}
                  {n.uses.length > 0 && usedBy(n.id) > 0 && " · "}
                  {usedBy(n.id) > 0 && `used by ${usedBy(n.id)}`}
                  {page !== null && ` · p. ${page}`}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
