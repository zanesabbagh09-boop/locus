"use client";

// A row of filters, the way Discover picks a field: a segmented control (.locus-tabs in globals.css), "all", then
// each choice with its color dot and how many there are. The one that's on is filled (aria-pressed); pressing it
// again shows everything. Choices with none are left out.
export type Pick = { key: string; label: string; color?: string; count?: number };

export default function Picks({
  items,
  active,
  onPick,
  label,
  className = "",
}: {
  items: Pick[];
  active: string | null;
  onPick: (key: string | null) => void;
  label: string; // what the row picks, for screen readers ("Field", "Kind")
  className?: string;
}) {
  const shown = items.filter((p) => p.count === undefined || p.count > 0 || p.key === active);
  const total = items.reduce((sum, p) => sum + (p.count ?? 0), 0);
  return (
    <div role="group" aria-label={label} className={`locus-tabs ${className}`}>
      <button type="button" aria-pressed={active === null} onClick={() => onPick(null)} className="locus-control">
        all{total > 0 && <span className="tabular-nums">{total}</span>}
      </button>
      {shown.map((p) => (
        <button key={p.key} type="button" aria-pressed={active === p.key} onClick={() => onPick(active === p.key ? null : p.key)} className="locus-control">
          {p.color && <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />}
          {p.label}
          {p.count !== undefined && <span className="tabular-nums">{p.count}</span>}
        </button>
      ))}
    </div>
  );
}
