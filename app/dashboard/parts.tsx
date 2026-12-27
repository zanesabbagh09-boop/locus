"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { texToPlain } from "@/lib/tex/plain";
import DotSpark from "@/components/dots/DotSpark";
import DotCount from "@/components/dots/DotCount";
import { useDemo } from "@/lib/dots/useDemo";
import { shortCount } from "@/lib/count";
import { loadStats, RANGES, rate, type Day, type Loaded, type PaperStats, type Range, type SourceRow, type Stats, type Totals as Sums } from "@/lib/stats";
import { fullDate } from "@/lib/date";

// The pieces both dashboard pages are made of: the frame (title, range, what's loading or missing), the numbers
// (each with its last days as a dot spark), the table of papers, the funnel and where readers came from. Everything
// drawn is dots and hairlines: no bars.
//
// Scale: the table shows a page of papers at a time; a range longer than about three months is drawn in runs of
// days (lib/stats, bucketDays). ?demo=N (development) is made-up numbers for someone with N papers.

const pct = (v: number | null) => (v === null ? "–" : `${v}%`);
const fmt = (v: number) => shortCount(v);
const ROWS = 50; // papers the table shows, and how many more a press adds
const COUNTED = 30; // a count this small is drawn as dots
const SUB = "calm-h2"; // a part's name
const UNDER = "calm-small"; // what a number counts

// `paper` undefined: not yet known, so nothing is asked.
export function useStats(range: Range, paper: string | null | undefined = null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const asked = useDemo(); // ?demo=N: made-up numbers for someone with N papers (null: yours)
  const [made, setMade] = useState<Stats | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null)
      import("@/lib/dots/demo").then((m) => setMade(m.sampleStats(asked, range === "7d" ? 7 : range === "30d" ? 30 : 1095, Date.now()))).catch(() => {});
  }, [asked, range]);
  useEffect(() => {
    if (paper === undefined || asked !== null) return;
    let cancelled = false;
    loadStats(range, paper)
      .then((l) => !cancelled && setLoaded(l))
      .catch(() => !cancelled && setLoaded({ status: "failed" }));
    return () => {
      cancelled = true;
    };
  }, [range, paper, attempt, asked]);
  if (asked !== null) return { loaded: made ? ({ status: "ready", stats: made } as Loaded) : null, retry: () => {}, sample: true };
  return { loaded, retry: () => setAttempt((a) => a + 1), sample: false };
}

export function Frame({ back, title, range, onRange, loaded, onRetry, sample = false, children }: { back?: ReactNode; title: ReactNode; range: Range; onRange: (r: Range) => void; loaded: Loaded | null; onRetry: () => void; sample?: boolean; children: ReactNode }) {
  return (
    <>
      <SiteHeader active="dashboard" />
      <main className="calm-page calm-wide min-h-dvh flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          {back && <p className="locus-meta text-muted">{back}</p>}
          <h1 className="locus-head">
            {title}
            {sample && " (sample)"}
          </h1>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 border-b border-rule">
            <div className="flex flex-wrap gap-x-5" role="group" aria-label="How far back">
              {RANGES.map((r) => (
                <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => onRange(r.key)} className="calm-tab">
                  {r.label}
                </button>
              ))}
            </div>
            {loaded?.status === "ready" && (
              <p className="locus-meta py-2 text-muted sm:ml-auto">{loaded.stats.since ? `% readers counted since ${fullDate(loaded.stats.since)}` : "% readers aren't counted yet"}</p>
            )}
          </div>
          {loaded === null && <Waiting className="mt-10">% counting…</Waiting>}
          {loaded?.status === "signed-out" && (
            <p className="locus-meta mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
              % sign in to see how your papers are read.
              <Link href="/sign-in" className="locus-link text-paper">
                sign in
              </Link>
            </p>
          )}
          {loaded?.status === "unavailable" && <p className="locus-meta mt-8 text-muted">% the dashboard isn&apos;t set up on this site yet.</p>}
          {loaded?.status === "failed" && <LoadError what="your numbers" onRetry={onRetry} className="mt-10" />}
          {loaded?.status === "ready" && children}
        </section>
      </main>
    </>
  );
}

// The numbers, on hairlines: the reader counts first (each with its days as a dot spark, when the days are known),
// then what people did (as dots while they can be counted).
export function Totals({ t, days = [] }: { t: Sums; days?: Day[] }) {
  const run = (k: "shown" | "opened" | "read" | "followed" | "up") => (days.length > 1 ? days.map((d) => d[k]) : null);
  const readers: [ReactNode, string, string?, (number[] | null)?][] = [
    [fmt(t.shown), "shown", "on screen for a second in Discover, a profile or search", run("shown")],
    [fmt(t.opened), "opened", undefined, run("opened")],
    [pct(rate(t.opened, t.shown)), "open rate", "opened ÷ shown; can pass 100%, as some readers come straight to the paper"],
    [fmt(t.read), "read", "reached the end, or 75% with 20 seconds of reading", run("read")],
    [pct(rate(t.read, t.opened)), "read rate", "read ÷ opened"],
    [t.depth === null ? "–" : `${Math.round(t.depth)}%`, "read depth", "how far down, on average"],
    [fmt(t.followed), "followers", "followed you from the paper, or within 30 minutes of opening it", run("followed")],
    [fmt(t.downloads), "pdf downloads"],
  ];
  const did: [number, string, string][] = [
    [t.up, "upvote", "upvotes"],
    [t.down, "downvote", "downvotes"],
    [t.comments, "comment", "comments"],
    [t.cites, "cite", "cites"],
    [t.saves, "read-later", "read-laters"],
    [t.builds, "build-on", "build-ons"],
  ];
  return (
    <>
      {(t.shown > 0 || t.opened > 0 || t.downloads > 0) && <section aria-labelledby="readers-head" className="locus-hair mt-[72px] pt-8">
        <h2 id="readers-head" className={SUB}>
          readers
        </h2>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
          {readers.map(([v, label, why, spark]) => (
            <div key={label} title={why} className="flex flex-col">
              <dd className="text-[clamp(24px,0.9rem+1vw,34px)] leading-none tabular-nums text-paper">{v}</dd>
              <dt className={`${UNDER} mt-2.5`}>{label}</dt>
              {spark && (
                <dd className="mt-3">
                  <DotSpark values={spark} label={`${label}, over the range: ${Math.min(...spark).toLocaleString()} to ${Math.max(...spark).toLocaleString()}`} width={132} height={26} className="max-w-full" />
                </dd>
              )}
            </div>
          ))}
        </dl>
      </section>}
      <section aria-labelledby="did-head" className={`mt-14 ${t.shown > 0 || t.opened > 0 || t.downloads > 0 ? "locus-hair pt-8" : ""}`}>
        <h2 id="did-head" className={SUB}>
          what they did
        </h2>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
          {did.map(([n, one, many]) => (
            <div key={one} className="flex flex-col-reverse justify-end gap-3">
              <dt className={UNDER}>
                {n <= COUNTED && <span className="text-paper">{n} </span>}
                {n === 1 ? one : many}
              </dt>
              <dd className="flex h-12 items-end">
                <DotCount n={n} label={one} max={COUNTED} cols={10} dot={6} gap={4} className="[&]:text-[clamp(24px,0.9rem+1vw,34px)]" />
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

// shown → opened → read → followed: each step a row of forty places, lit for its share of the first step.
const PLACES = 40;
export function Funnel({ p }: { p: { shown: number; opened: number; read: number; followed: number } }) {
  const steps: [string, number, number | null][] = [
    ["shown", p.shown, null],
    ["opened", p.opened, rate(p.opened, p.shown)],
    ["read", p.read, rate(p.read, p.opened)],
    ["followed", p.followed, rate(p.followed, p.read)],
  ];
  const most = Math.max(1, ...steps.map((s) => s[1]));
  return (
    <ol className="grid">
      {steps.map(([label, v, r]) => {
        const lit = v > 0 ? Math.max(1, Math.round((v / most) * PLACES)) : 0;
        return (
          <li key={label} className="locus-meta grid min-h-10 grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-4 border-b border-rule">
            <span className="text-muted">{label}</span>
            <svg viewBox={`0 0 ${PLACES * 8} 8`} preserveAspectRatio="xMinYMid meet" aria-hidden="true" className="block h-2 w-full">
              {Array.from({ length: PLACES }, (_, i) => (
                <circle key={i} cx={i * 8 + 4} cy={4} r={i < lit ? 2.6 : 1} fill={i < lit ? "var(--color-paper)" : "var(--color-rule-strong)"} />
              ))}
            </svg>
            <span className="text-right tabular-nums text-paper">
              {fmt(v)}
              {r !== null && <span className="ml-2 text-muted">{r}%</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const SOURCE: Record<SourceRow["source"], string> = { discover: "discover", profile: "your profile", search: "search", other: "another site", direct: "direct" };

export function Sources({ rows }: { rows: SourceRow[] }) {
  const all = rows.reduce((s, r) => s + r.opened, 0);
  if (all === 0) return <p className="locus-meta text-muted">% no opens counted in this range.</p>;
  return (
    <ul className="locus-meta grid">
      {rows.slice(0, 12).map((r) => (
        <li key={`${r.source}:${r.domain ?? ""}`} className="flex min-h-10 items-center justify-between gap-4 border-b border-rule">
          <span className="min-w-0 truncate text-soft">
            {SOURCE[r.source]}
            {r.domain && <span className="ml-2 text-muted">{r.domain}</span>}
          </span>
          <span className="shrink-0 tabular-nums text-paper">
            {fmt(r.opened)}
            <span className="ml-2 inline-block w-10 text-right text-muted">{rate(r.opened, all)}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// Every paper, sortable by any column.
type Col = { key: keyof PaperStats | "openRate" | "readRate"; label: string; value: (p: PaperStats) => number | null; show: (p: PaperStats) => string };
const COLS: Col[] = [
  { key: "shown", label: "shown", value: (p) => p.shown, show: (p) => fmt(p.shown) },
  { key: "opened", label: "opened", value: (p) => p.opened, show: (p) => fmt(p.opened) },
  { key: "openRate", label: "open %", value: (p) => rate(p.opened, p.shown), show: (p) => pct(rate(p.opened, p.shown)) },
  { key: "read", label: "read", value: (p) => p.read, show: (p) => fmt(p.read) },
  { key: "readRate", label: "read %", value: (p) => rate(p.read, p.opened), show: (p) => pct(rate(p.read, p.opened)) },
  { key: "depth", label: "depth", value: (p) => p.depth, show: (p) => (p.depth === null ? "–" : `${Math.round(p.depth)}%`) },
  { key: "followed", label: "follows", value: (p) => p.followed, show: (p) => fmt(p.followed) },
  { key: "up", label: "up", value: (p) => p.up, show: (p) => fmt(p.up) },
  { key: "down", label: "down", value: (p) => p.down, show: (p) => fmt(p.down) },
  { key: "comments", label: "comments", value: (p) => p.comments, show: (p) => fmt(p.comments) },
  { key: "cites", label: "cites", value: (p) => p.cites, show: (p) => fmt(p.cites) },
  { key: "saves", label: "later", value: (p) => p.saves, show: (p) => fmt(p.saves) },
  { key: "builds", label: "builds", value: (p) => p.builds, show: (p) => fmt(p.builds) },
  { key: "downloads", label: "pdf", value: (p) => p.downloads, show: (p) => fmt(p.downloads) },
];

export function PapersTable({ papers, count = papers.length, sample = false }: { papers: PaperStats[]; count?: number; sample?: boolean }) {
  const [shown, setShown] = useState(ROWS);
  const [sort, setSort] = useState<{ key: Col["key"] | "publishedAt"; down: boolean }>({ key: "publishedAt", down: true });
  const col = COLS.find((c) => c.key === sort.key);
  const sorted = [...papers].sort((a, b) => {
    const [x, y] = col ? [col.value(a) ?? -1, col.value(b) ?? -1] : [a.publishedAt, b.publishedAt];
    return (sort.down ? y - x : x - y) || b.publishedAt - a.publishedAt;
  });
  const by = (key: Col["key"] | "publishedAt") => setSort((s) => (s.key === key ? { key, down: !s.down } : { key, down: true }));
  const aria = (key: Col["key"] | "publishedAt") => (sort.key === key ? (sort.down ? "descending" : "ascending") : "none");
  const arrow = (key: Col["key"] | "publishedAt") => (sort.key === key ? (sort.down ? " ↓" : " ↑") : "");
  return (
    <>
    <div className="locus-more overflow-x-auto border-y border-rule">
      <table className="w-full min-w-[840px] text-[15px] tabular-nums">
        <thead>
          <tr className="border-b border-rule text-muted">
            <th aria-sort={aria("publishedAt")} className="sticky left-0 bg-ink pr-4 text-left font-normal">
              <button type="button" onClick={() => by("publishedAt")} className="min-h-10 pointer-coarse:min-h-11 hover:text-paper">
                paper{arrow("publishedAt")}
              </button>
            </th>
            {COLS.map((c) => (
              <th key={c.key} aria-sort={aria(c.key)} className="px-2 text-right font-normal">
                <button type="button" onClick={() => by(c.key)} className="min-h-10 whitespace-nowrap pointer-coarse:min-h-11 hover:text-paper">
                  {c.label}
                  {arrow(c.key)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map((p) => (
            <tr key={p.id} className="border-b border-rule last:border-b-0">
              <td className="sticky left-0 max-w-[220px] bg-ink pr-4">
                <Link href={`/dashboard/${p.slug}${sample ? window.location.search : ""}`} title={texToPlain(p.title)} className="block truncate py-2.5 pointer-coarse:py-3 font-sans text-[15px] font-bold tracking-[-0.01em] text-paper underline-offset-4 hover:underline">
                  {texToPlain(p.title) || "Untitled"}
                </Link>
              </td>
              {COLS.map((c) => (
                <td key={c.key} className={`px-2 py-2.5 text-right ${c.value(p) ? "text-paper" : "text-muted"}`}>
                  {c.show(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {Math.min(shown, papers.length) < count && (
      <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
        {shown < papers.length && (
          <button type="button" onClick={() => setShown(shown + ROWS)} className="locus-link">
            {Math.min(ROWS, papers.length - shown)} more <span aria-hidden="true">↓</span>
          </button>
        )}
        <span>
          % {Math.min(shown, papers.length).toLocaleString()} of {count.toLocaleString()} papers
          {papers.length < count && ": the newest. sorting orders these"}
        </span>
      </p>
    )}
    </>
  );
}
