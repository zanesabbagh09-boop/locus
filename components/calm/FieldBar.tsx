"use client";

import type { CSSProperties } from "react";
import { FIELDS, fieldColor } from "@/lib/fields";

// What the cloud lands on: a bar of solid color, a block for each field, as wide as that field's share of what's in the feed.
// Press one and it widens and the rest go faint. A field with nothing in it is faint from the start.
export default function FieldBar({ share, field, yours, onField }: { share: Record<string, number>; field: string; yours: boolean; onField: (field: string) => void }) {
  const one = field !== "ALL" && field !== "YOURS";
  const total = Math.max(1, FIELDS.reduce((sum, f) => sum + (share[f] ?? 0), 0));
  const block = (key: string, name: string, color: string, grow: number, solid: boolean) => (
    <button key={key} type="button" aria-pressed={field === key} data-solid={solid || undefined} onClick={() => onField(key)} className="calm-block" style={{ "--tone": color, flexGrow: grow } as CSSProperties}>
      {name}
    </button>
  );
  return (
    <div role="group" aria-label="Which field" className="calm-bar">
      {block("ALL", "all", "var(--color-head)", 0, !one && field !== "YOURS")}
      {yours && block("YOURS", "yours", "var(--color-head)", 0, field === "YOURS")}
      {FIELDS.map((f) => {
        const n = share[f] ?? 0;
        return block(f, f.toLowerCase(), fieldColor(f), one ? (field === f ? 12 : 1) : 1 + (20 * n) / total, one ? field === f : n > 0);
      })}
    </div>
  );
}
