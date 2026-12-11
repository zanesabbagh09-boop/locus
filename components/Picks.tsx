"use client";

// A row of filters in typewriter type, the way Discover picks a field: "all", then each choice with its color dot
// and how many there are. The one that's on is full color and pressed (aria-pressed); pressing it again shows
// everything. Choices with none are left out.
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
  const button = (on: boolean) => `inline-flex items-baseline gap-1.5 transition-colors ${on ? "text-paper" : "text-muted hover:text-paper"}`;
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-x-5 gap-y-2 font-mono text-[13px] leading-6 ${className}`}>
      <button type="button" aria-pressed={active === null} onClick={() => onPick(null)} className={button(active === null)}>
        all{total > 0 && <span className="tabular-nums text-muted">{total}</span>}
      </button>
      {shown.map((p) => (
        <button key={p.key} type="button" aria-pressed={active === p.key} onClick={() => onPick(active === p.key ? null : p.key)} className={button(active === p.key)}>
          {p.color && <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 self-center rounded-full" style={{ background: p.color }} />}
          {p.label}
          {p.count !== undefined && <span className="tabular-nums text-muted">{p.count}</span>}
        </button>
      ))}
    </div>
  );
}
