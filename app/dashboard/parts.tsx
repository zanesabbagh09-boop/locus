"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { texToPlain } from "@/lib/tex/plain";
import { HINT, PRIMARY } from "@/components/panelUi";
import { loadStats, RANGES, rate, shortDate, type Loaded, type PaperStats, type Range, type SourceRow } from "@/lib/stats";

// The pieces both dashboard pages are made of: the frame (title, range, what's loading or missing), the numbers in a
// row, the table of papers, the funnel and where readers came from.

const pct = (v: number | null) => (v === null ? "–" : `${v}%`);
const fmt = (v: number) => v.toLocaleString("en-US");

// `paper` undefined: not yet known, so nothing is asked.
export function useStats(range: Range, paper: string | null | undefined = null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (paper === undefined) return;
    let cancelled = false;
    loadStats(range, paper)
      .then((l) => !cancelled && setLoaded(l))
      .catch(() => !cancelled && setLoaded({ status: "failed" }));
    return () => {
      cancelled = true;
    };
  }, [range, paper, attempt]);
  return { loaded, retry: () => setAttempt((a) => a + 1) };
}

export function Frame({ kicker, title, range, onRange, loaded, onRetry, children }: { kicker: ReactNode; title: ReactNode; range: Range; onRange: (r: Range) => void; loaded: Loaded | null; onRetry: () => void; children: ReactNode }) {
  return (
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader active="dashboard" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[12.5px] text-muted">{kicker}</p>
        <h1 className="mt-3 text-5xl leading-[1.02] md:text-6xl">{title}</h1>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="locus-tabs" role="group" aria-label="How far back">
            {RANGES.map((r) => (
              <button key={r.key} type="button" aria-pressed={range === r.key} onClick={() => onRange(r.key)} className="locus-control">
                {r.label}
              </button>
            ))}
          </div>
          {loaded?.status === "ready" && (
            <p className={`${HINT} lg:text-right`}>{loaded.stats.since ? `% readers counted since ${shortDate(loaded.stats.since)}; votes and the rest, all along` : "% readers aren't counted yet; votes and the rest, all along"}</p>
          )}
        </div>
        {loaded === null && <Waiting className="mt-10">% counting…</Waiting>}
        {loaded?.status === "signed-out" && (
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3">
            <p className="text-[17px] leading-7 text-soft">sign in to see how your papers are read.</p>
            <Link href="/sign-in" className={PRIMARY}>
              sign in
            </Link>
          </div>
        )}
        {loaded?.status === "unavailable" && <p className="mt-10 text-[17px] text-soft">the dashboard isn&apos;t set up on this site yet.</p>}
        {loaded?.status === "failed" && <LoadError what="your numbers" onRetry={onRetry} className="mt-10" />}
        {loaded?.status === "ready" && children}
      </section>
    </main>
  );
}

// The numbers in a row: the reader counts first, then what people did.
export function Totals({ t }: { t: Omit<PaperStats, "id" | "slug" | "title" | "publishedAt"> }) {
  const groups: [string, [ReactNode, string, string?][]][] = [
    [
      "readers",
      [
        [fmt(t.shown), "shown", "on screen for a second in Discover, a profile or search"],
        [fmt(t.opened), "opened"],
        [pct(rate(t.opened, t.shown)), "open rate", "opened ÷ shown; can pass 100%, as some readers come straight to the paper"],
        [fmt(t.read), "read", "reached the end, or 75% with 20 seconds of reading"],
        [pct(rate(t.read, t.opened)), "read rate", "read ÷ opened"],
        [t.depth === null ? "–" : `${Math.round(t.depth)}%`, "read depth", "how far down, on average"],
        [fmt(t.followed), "followers", "followed you from the paper, or within 30 minutes of opening it"],
        [fmt(t.downloads), "pdf downloads"],
      ],
    ],
    [
      "what they did",
      [
        [fmt(t.up), "upvotes"],
        [fmt(t.down), "downvotes"],
        [fmt(t.comments), "comments"],
        [fmt(t.cites), "cites"],
        [fmt(t.saves), "read-laters"],
        [fmt(t.builds), "build-ons"],
      ],
    ],
  ];
  return (
    <div className="mt-10 grid gap-8">
      {groups.map(([name, items]) => (
        <div key={name}>
          <h2 className="font-mono text-[12.5px] text-muted">% {name}</h2>
          <dl className="mt-3 grid grid-cols-2 border-l border-t border-rule sm:grid-cols-4">
            {items.map(([v, label, why]) => (
              <div key={label} className="border-b border-r border-rule px-4 py-3.5" title={why}>
                <dd className="font-mono text-[24px] leading-none tabular-nums text-paper">{v}</dd>
                <dt className="mt-2 font-mono text-[12px] text-muted">{label}</dt>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

// shown → opened → read → followed, as hairline bars against the first step.
export function Funnel({ p }: { p: { shown: number; opened: number; read: number; followed: number } }) {
  const steps: [string, number, number | null][] = [
    ["shown", p.shown, null],
    ["opened", p.opened, rate(p.opened, p.shown)],
    ["read", p.read, rate(p.read, p.opened)],
    ["followed", p.followed, rate(p.followed, p.read)],
  ];
  const most = Math.max(1, ...steps.map((s) => s[1]));
  return (
    <ol className="grid gap-3">
      {steps.map(([label, v, r]) => (
        <li key={label} className="grid grid-cols-[76px_minmax(0,1fr)_92px] items-center gap-4 font-mono text-[12.5px]">
          <span className="text-muted">{label}</span>
          <span className="h-2.5 border border-rule" aria-hidden="true">
            <span className="block h-full bg-paper" style={{ width: `${(v / most) * 100}%` }} />
          </span>
          <span className="text-right tabular-nums text-paper">
            {fmt(v)}
            {r !== null && <span className="ml-2 text-muted">{r}%</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

const SOURCE: Record<SourceRow["source"], string> = { discover: "discover", profile: "your profile", search: "search", other: "another site", direct: "direct" };

export function Sources({ rows }: { rows: SourceRow[] }) {
  const all = rows.reduce((s, r) => s + r.opened, 0);
  if (all === 0) return <p className={HINT}>% no opens counted in this range.</p>;
  return (
    <ul className="grid gap-2 font-mono text-[12.5px]">
      {rows.map((r) => (
        <li key={`${r.source}:${r.domain ?? ""}`} className="flex items-baseline justify-between gap-4 border-b border-rule pb-2">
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

export function PapersTable({ papers }: { papers: PaperStats[] }) {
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
    <div className="overflow-x-auto border border-rule">
      <table className="w-full min-w-[840px] font-mono text-[12.5px] tabular-nums">
        <thead>
          <tr className="border-b border-rule text-muted">
            <th aria-sort={aria("publishedAt")} className="sticky left-0 bg-ink px-4 py-2.5 text-left font-normal">
              <button type="button" onClick={() => by("publishedAt")} className="hover:text-paper">
                paper{arrow("publishedAt")}
              </button>
            </th>
            {COLS.map((c) => (
              <th key={c.key} aria-sort={aria(c.key)} className="px-2 py-2.5 text-right font-normal">
                <button type="button" onClick={() => by(c.key)} className="whitespace-nowrap hover:text-paper">
                  {c.label}
                  {arrow(c.key)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.id} className="border-b border-rule last:border-b-0">
              <td className="sticky left-0 max-w-[190px] bg-ink px-4 py-2.5">
                <Link href={`/dashboard/${p.slug}`} title={texToPlain(p.title)} className="block truncate font-sans text-[14px] text-paper underline-offset-4 hover:underline">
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
  );
}
