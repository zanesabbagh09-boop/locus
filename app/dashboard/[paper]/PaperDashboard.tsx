"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import MathText from "@/components/MathText";
import { HINT } from "@/components/panelUi";
import { fillDays, shortDate, type Range } from "@/lib/stats";
import DayChart from "../DayChart";
import { Frame, Funnel, Sources, Totals, useStats } from "../parts";

// /dashboard/<slug>: one of your papers. The funnel (shown → opened → read → followed), where its readers came from,
// opens and reads by day, and the rest of its numbers.
export default function PaperDashboard() {
  const { paper: slug } = useParams<{ paper: string }>();
  const [range, setRange] = useState<Range>("30d");
  // (the overview's numbers say which paper this is; the day-by-day and sources are asked for that paper alone)
  const { loaded: all } = useStats(range);
  const paper = all?.status === "ready" ? (all.stats.papers.find((p) => p.slug === slug) ?? null) : undefined;
  const { loaded, retry } = useStats(range, paper ? paper.id : undefined);
  const ready = all && all.status !== "ready" ? all : paper === undefined ? null : loaded;
  const stats = ready?.status === "ready" && paper ? ready.stats : null;
  const days = stats ? fillDays(stats.days, range, stats.since) : [];
  return (
    <Frame
      kicker={
        <>
          <Link href="/dashboard" className="hover:text-paper">
            \dashboard
          </Link>{" "}
          / stats
        </>
      }
      title={paper ? <MathText inline text={paper.title || "Untitled"} /> : "a paper."}
      range={range}
      onRange={setRange}
      loaded={ready}
      onRetry={retry}
    >
      {paper === null ? (
        <p className="mt-10 text-[17px] text-soft">this isn&apos;t one of your published papers.</p>
      ) : (
        paper &&
        stats && (
          <>
            <p className={`mt-4 ${HINT}`}>
              % published {shortDate(paper.publishedAt)} ·{" "}
              <Link href={`/p/${paper.slug}`} className="underline-offset-4 hover:text-paper hover:underline">
                open the paper
              </Link>
            </p>
            <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div>
                <h2 className="font-mono text-[12.5px] text-muted">% from shown to followed</h2>
                <div className="mt-4">
                  <Funnel p={paper} />
                </div>
              </div>
              <div>
                <h2 className="font-mono text-[12.5px] text-muted">% where readers came from</h2>
                <div className="mt-4">
                  <Sources rows={stats.sources} />
                </div>
              </div>
            </div>
            <h2 className="mt-12 font-mono text-[12.5px] text-muted">% opened and read, by day</h2>
            <div className="mt-4">{days.some((d) => d.opened + d.read > 0) ? <DayChart days={days} /> : <p className={HINT}>% no readers counted in this range yet.</p>}</div>
            <Totals t={paper} />
          </>
        )
      )}
    </Frame>
  );
}
