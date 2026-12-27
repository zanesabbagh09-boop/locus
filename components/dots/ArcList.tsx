import Link from "next/link";
import type { ReactNode } from "react";
import ArcWalker from "@/components/dots/ArcWalker";

// A dated list whose related entries are joined by arcs down its left edge: what a paper cites, what built on it.
// Rows are one fixed height (a title is one line, cut short if it must be), so the arcs can be drawn without
// measuring anything. Hairlines between rows; no boxes. Drawn for two widths (a phone's gutter is narrower).
// The title has a line to itself; its date and what it is to the others ("it cites", "an idea") sit right under it.
export type ArcEntry = { id: string; date: ReactNode; title: ReactNode; href?: string; note?: string; color?: string; ring?: boolean }; // ring: an idea

type Shape = { row: number; gutter: number };
const WIDE: Shape = { row: 64, gutter: 72 };
const NARROW: Shape = { row: 64, gutter: 40 };

// walk: a color. A dot in it goes from each entry to the next, down the list and round again (/about).
export default function ArcList({ entries, arcs, label, walk, className = "" }: { entries: ArcEntry[]; arcs: { from: string; to: string }[]; label: string; walk?: string; className?: string }) {
  const at = new Map(entries.map((e, i) => [e.id, i]));
  const joined = new Set(arcs.flatMap((a) => [a.from, a.to]));
  const drawing = ({ row, gutter }: Shape, shown: string) => {
    const y = (i: number) => i * row + row / 2;
    const x0 = gutter - 14;
    return (
      <svg aria-hidden="true" width={gutter} height={entries.length * row} viewBox={`0 0 ${gutter} ${entries.length * row}`} className={`absolute left-0 top-0 ${shown}`}>
        {arcs.map((arc, n) => {
          const [a, b] = [at.get(arc.from), at.get(arc.to)];
          if (a === undefined || b === undefined || a === b) return null;
          const reach = Math.min(x0 - 4, 14 + Math.abs(a - b) * (gutter > 50 ? 9 : 5));
          return <path key={n} d={`M${x0} ${y(a)}C${x0 - reach} ${y(a)} ${x0 - reach} ${y(b)} ${x0} ${y(b)}`} fill="none" stroke="var(--color-rule-strong)" strokeWidth="1" />;
        })}
        {entries.map((e, i) => (
          <circle key={e.id} cx={x0} cy={y(i)} r={joined.has(e.id) ? 3.4 : 2} fill={e.ring ? "var(--color-ink)" : (e.color ?? (joined.has(e.id) ? "var(--color-bright)" : "var(--color-muted)"))} stroke={e.ring ? (e.color ?? "var(--color-bright)") : undefined} strokeWidth="1.3" />
        ))}
        {walk && <ArcWalker key={entries.length} rows={entries.length} row={row} x={x0} color={walk} />}
      </svg>
    );
  };
  return (
    <div className={`relative ${className}`}>
      {drawing(WIDE, "hidden sm:block")}
      {drawing(NARROW, "sm:hidden")}
      <ol aria-label={label}>
        {entries.map((e) => {
          const words = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[18px] font-bold tracking-[-0.02em] text-paper">{e.title}</span>
                <span className="locus-meta block truncate text-muted">
                  {e.date}
                  {e.note && `, ${e.note}`}
                </span>
              </span>
            </>
          );
          return (
            <li key={e.id} className="h-16 border-t border-rule pl-10 last:border-b sm:pl-[72px]">
              {e.href ? (
                <Link href={e.href} className="locus-link-row flex h-full items-center gap-4">
                  {words}
                </Link>
              ) : (
                <div className="flex h-full items-center gap-4">{words}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
