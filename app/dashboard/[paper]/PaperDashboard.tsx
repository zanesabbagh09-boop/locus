"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import MathText from "@/components/MathText";
import { bucketDays, fillDays, type Range } from "@/lib/stats";
import When from "@/components/When";
import DayChart from "../DayChart";
import { Frame, Funnel, Sources, Totals, useStats } from "../parts";

// /dashboard/<slug>: one of your papers. The funnel (shown → opened → read → followed), where its readers came from,
// opens and reads by day, and the rest of its numbers.
export default function PaperDashboard() {
  const { paper: slug } = useParams<{ paper: string }>();
  const [range, setRange] = useState<Range>("30d");
  // (the overview's numbers say which paper this is; the day-by-day and sources are asked for that paper alone)
  const { loaded: all, sample } = useStats(range);
  const paper = all?.status === "ready" ? (all.stats.papers.find((p) => p.slug === slug) ?? null) : undefined;
  const { loaded, retry } = useStats(range, paper ? paper.id : undefined);
  const ready = all && all.status !== "ready" ? all : paper === undefined ? null : loaded;
  const stats = ready?.status === "ready" && paper ? ready.stats : null;
  const { days, per } = bucketDays(stats ? fillDays(stats.days, range, stats.since) : []);
  return (
    <Frame
      back={
        <>
          <Link href={`/dashboard${sample && typeof window !== "undefined" ? window.location.search : ""}`} className="underline decoration-current/40 underline-offset-4 hover:text-paper">
            {"\\dashboard"}
          </Link>{" "}
          / one paper
        </>
      }
      title={paper ? <MathText inline text={paper.title || "Untitled"} /> : "a paper."}
      range={range}
      onRange={setRange}
      loaded={ready}
      onRetry={retry}
      sample={sample}
    >
      {paper === null ? (
        <p className="locus-meta mt-8 text-muted">% this isn&apos;t one of your published papers.</p>
      ) : (
        paper &&
        stats && (
          <>
            <p className="locus-meta mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 text-muted">
              % published <When at={paper.publishedAt} />
              {!sample && (
                <Link href={`/p/${paper.slug}`} className="locus-link text-paper">
                  open the paper
                </Link>
              )}
            </p>
            {/* readers: only once someone has been counted, like the overview */}
            {(paper.shown > 0 || paper.opened > 0 || paper.downloads > 0) && (
              <>
                <div className="locus-grid mt-10 gap-y-12">
                  <section aria-labelledby="funnel-head" className="col-span-12 lg:col-span-7">
                    <h2 id="funnel-head" className="calm-h2">
                      from shown to followed
                    </h2>
                    <div className="mt-4 border-t border-rule">
                      <Funnel p={paper} />
                    </div>
                  </section>
                  <section aria-labelledby="from-head" className="col-span-12 lg:col-span-5">
                    <h2 id="from-head" className="calm-h2">
                      where readers came from
                    </h2>
                    <div className="mt-4 border-t border-rule">
                      <Sources rows={stats.sources} />
                    </div>
                  </section>
                </div>
                <section aria-labelledby="days-head" className="locus-hair mt-14 pt-8">
                  <h2 id="days-head" className="calm-h2">
                    opened and read, by {per === 1 ? "day" : `${per} days`}
                  </h2>
                  <div className="mt-5">{days.some((d) => d.opened + d.read > 0) ? <DayChart days={days} per={per} /> : <p className="locus-meta text-muted">% no readers counted in this range yet.</p>}</div>
                </section>
              </>
            )}
            <Totals t={paper} />
          </>
        )
      )}
    </Frame>
  );
}
