"use client";

import type { CSSProperties } from "react";

// What's on this page, down its left: a square of color and a name, the chosen one filled with its color. The library's
// fields and \settings' sections. On a phone it wraps into rows over what it picks.
export type SideItem = { key: string; name: string; color: string; count?: string };

export default function SideList({ label, items, chosen, onPick }: { label: string; items: SideItem[]; chosen: string; onPick: (key: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 self-start lg:sticky lg:top-[calc(var(--bar-h)+1.5rem)] lg:flex-col lg:gap-0">
      {items.map(({ key, name, color, count }) => {
        const on = chosen === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(key)}
            className={`flex min-h-11 items-center gap-3 px-3 text-left text-[18px] transition-colors ${on ? "bg-(--tone) font-bold text-ink" : "text-paper hover:bg-[color-mix(in_oklab,var(--tone),var(--color-ink)_78%)]"}`}
            style={{ "--tone": color } as CSSProperties}
          >
            <span aria-hidden="true" className={`h-3 w-3 shrink-0 ${on ? "bg-ink" : "bg-(--tone)"}`} />
            <span className="flex-1">{name}</span>
            {count !== undefined && <span className="text-[16px] font-normal tabular-nums">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
