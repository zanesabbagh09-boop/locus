"use client";

import { useState } from "react";
import DotFrame from "@/components/dots/DotFrame";
import DotTimeline, { type TimelineItem, type TimelineRow } from "@/components/dots/DotTimeline";

// \publish, to try: a sample paper that is a draft until you press the button; then it has a number, an address and a
// dot of its own among the fortnight's. (Everything here is made up, and says so.)
type Props = { rows: TimelineRow[]; items: TimelineItem[]; from: number; to: number; ticks: { at: number; label: string }[]; color: string; math: string };

export default function PublishDemo({ rows, items, from, to, ticks, color, math }: Props) {
  const [out, setOut] = useState(false);
  const all: TimelineItem[] = out ? [...items, { id: "yours", row: rows[0].key, at: to - 6 * 3_600_000, title: "On the Basel problem (sample)", ring: true }] : items;
  return (
    <DotFrame caption="papers by field, a fortnight (sample)">
      <DotTimeline rows={rows} items={all} from={from} to={to} ticks={ticks} label={`Sample papers by field over a fortnight, one dot each${out ? ", yours among them" : ""}`} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-t border-rule pt-5">
        <div className="min-w-0">
          <p className="locus-meta" style={{ color: out ? color : "var(--color-muted)" }} role="status">
            {out ? "\\paper no. 21, mathematics, today" : "% a draft. only you can see it."}
          </p>
          <p className="mt-1.5 text-[24px] font-bold leading-tight tracking-[-0.02em] text-paper">On the Basel problem</p>
          <p className="mt-1.5 text-[16px] text-soft">
            a short proof that <span dangerouslySetInnerHTML={{ __html: math }} />
          </p>
        </div>
        <button type="button" onClick={() => setOut(!out)} className={`locus-control ${out ? "" : "locus-primary"}`}>
          {out ? "take it back" : "\\publish"}
        </button>
      </div>
    </DotFrame>
  );
}
