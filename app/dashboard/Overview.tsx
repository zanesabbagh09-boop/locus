"use client";

import Link from "next/link";
import { useState } from "react";
import { bucketDays, fillDays, totals, type Range } from "@/lib/stats";
import DayChart from "./DayChart";
import { Frame, PapersTable, Totals, useStats } from "./parts";

// /dashboard: how all your papers are read. Totals, one chart of opens and reads by day, and every paper in a table
// (each links to its own page, /dashboard/<slug>).
export default function Overview() {
  const [range, setRange] = useState<Range>("30d");
  const { loaded, retry, sample } = useStats(range);
  const stats = loaded?.status === "ready" ? loaded.stats : null;
  // (a long range is drawn in runs of days: never more than about ninety points)
  const { days, per } = bucketDays(stats ? fillDays(stats.days, range, stats.since) : []);
  const counted = days.some((d) => d.opened + d.read > 0);
  return (
    <Frame kicker={"\\dashboard"} title="how your papers are read." range={range} onRange={setRange} loaded={loaded} onRetry={retry} sample={sample}>
      {stats && stats.papers.length === 0 ? (
        <p className="locus-meta mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
          % nothing published yet.
          <Link href="/create" className="locus-arrow text-paper">
            {"\\create"} <span className="locus-arr">→</span>
          </Link>
        </p>
      ) : (
        stats && (
          <>
            <section aria-labelledby="days-head" className="mt-10">
              <h2 id="days-head" className="locus-eyebrow">
                opened and read, by {per === 1 ? "day" : `${per} days`}
              </h2>
              <div className="mt-5">{counted ? <DayChart days={days} per={per} /> : <p className="locus-meta text-muted">% no readers counted in this range yet.</p>}</div>
            </section>
            <Totals t={stats.all ?? totals(stats.papers)} days={days} />
            <section aria-labelledby="each-head" className="locus-hair mt-14 pt-8">
              <h2 id="each-head" className="locus-eyebrow">
                each paper
              </h2>
              <div className="mt-5">
                <PapersTable papers={stats.papers} count={stats.count} sample={sample} />
              </div>
            </section>
          </>
        )
      )}
    </Frame>
  );
}
