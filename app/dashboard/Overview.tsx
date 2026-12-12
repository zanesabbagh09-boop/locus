"use client";

import Link from "next/link";
import { useState } from "react";
import { HINT, PRIMARY } from "@/components/panelUi";
import { fillDays, totals, type Range } from "@/lib/stats";
import DayChart from "./DayChart";
import { Frame, PapersTable, Totals, useStats } from "./parts";

// /dashboard: how all your papers are read. Totals, one chart of opens and reads by day, and every paper in a table
// (each links to its own page, /dashboard/<slug>).
export default function Overview() {
  const [range, setRange] = useState<Range>("30d");
  const { loaded, retry } = useStats(range);
  const stats = loaded?.status === "ready" ? loaded.stats : null;
  const days = stats ? fillDays(stats.days, range, stats.since) : [];
  const counted = days.some((d) => d.opened + d.read > 0);
  return (
    <Frame kicker="\dashboard" title="how your papers are read." range={range} onRange={setRange} loaded={loaded} onRetry={retry}>
      {stats && stats.papers.length === 0 ? (
        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3">
          <p className="text-[17px] text-soft">nothing published yet.</p>
          <Link href="/create" className={PRIMARY}>
            write something
          </Link>
        </div>
      ) : (
        stats && (
          <>
            <Totals t={totals(stats.papers)} />
            <h2 className="mt-12 font-mono text-[12.5px] text-muted">% opened and read, by day</h2>
            <div className="mt-4">{counted ? <DayChart days={days} /> : <p className={HINT}>% no readers counted in this range yet.</p>}</div>
            <h2 className="mt-12 font-mono text-[12.5px] text-muted">% each paper</h2>
            <div className="mt-4">
              <PapersTable papers={stats.papers} />
            </div>
          </>
        )
      )}
    </Frame>
  );
}
