import Link from "next/link";
import type { ReactNode } from "react";

// A dated list whose related entries are joined by arcs down its left edge: what a paper cites, what built on it.
// Rows are one fixed height (a title is one line, cut short if it must be), so the arcs can be drawn without
// measuring anything. Hairlines between rows; no boxes.
export type ArcEntry = { id: string; date: string; title: ReactNode; href?: string; note?: string; color?: string };

const ROW = 52;
const GUTTER = 72;

export default function ArcList({ entries, arcs, label, className = "" }: { entries: ArcEntry[]; arcs: { from: string; to: string }[]; label: string; className?: string }) {
  const at = new Map(entries.map((e, i) => [e.id, i]));
  const y = (i: number) => i * ROW + ROW / 2;
  const joined = new Set(arcs.flatMap((a) => [a.from, a.to]));
  const x0 = GUTTER - 14;
  return (
    <div className={`relative ${className}`}>
      <svg aria-hidden="true" width={GUTTER} height={entries.length * ROW} viewBox={`0 0 ${GUTTER} ${entries.length * ROW}`} className="absolute left-0 top-0">
        {arcs.map((arc, n) => {
          const [a, b] = [at.get(arc.from), at.get(arc.to)];
          if (a === undefined || b === undefined || a === b) return null;
          const reach = Math.min(x0 - 4, 14 + Math.abs(a - b) * 9);
          return <path key={n} d={`M${x0} ${y(a)}C${x0 - reach} ${y(a)} ${x0 - reach} ${y(b)} ${x0} ${y(b)}`} fill="none" stroke="var(--color-rule-strong)" strokeWidth="1" />;
        })}
        {entries.map((e, i) => (
          <circle key={e.id} cx={x0} cy={y(i)} r={joined.has(e.id) ? 3.4 : 2} fill={e.color ?? (joined.has(e.id) ? "var(--color-paper)" : "var(--color-muted)")} />
        ))}
      </svg>
      <ol aria-label={label}>
        {entries.map((e) => {
          const words = (
            <>
              <span className="locus-meta w-[5.5rem] shrink-0 text-muted">{e.date}</span>
              <span className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-[-0.02em] text-paper">{e.title}</span>
              {e.note && <span className="locus-meta hidden shrink-0 text-muted sm:inline">{e.note}</span>}
              {e.href && (
                <span aria-hidden="true" className="locus-arr shrink-0 text-paper">
                  →
                </span>
              )}
            </>
          );
          return (
            <li key={e.id} className="border-t border-rule last:border-b" style={{ height: ROW, paddingLeft: GUTTER }}>
              {e.href ? (
                <Link href={e.href} className="locus-arrow-host flex h-full items-center gap-4">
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
