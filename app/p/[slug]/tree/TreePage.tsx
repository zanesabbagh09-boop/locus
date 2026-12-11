"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import { HINT } from "@/components/panelUi";
import { fieldColor } from "@/lib/fields";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { familyTree, type Kin } from "@/lib/locus/lineage";
import { FEATURES } from "@/lib/features";

// \lineage: a paper's family tree. Above it, what it stands on (the papers it cites, a problem it settled),
// one generation to a row, oldest at the top; below it, what grew from it (the papers that cite it, the
// ideas that build on it). Lines run from the older to the newer. Every card is a link.

const [CARD_W, CARD_H, GAP_X, GAP_Y] = [220, 78, 24, 64];
const year = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toLowerCase();

function Card({ kin, x, y, self }: { kin: Kin; x: number; y: number; self?: boolean }) {
  return (
    <Link
      href={kin.href}
      className={`absolute flex flex-col justify-between border bg-ink px-3 py-2 transition-colors hover:border-accent ${self ? "border-accent shadow-[0_0_24px_-8px_var(--color-accent)]" : kin.kind === "paper" ? "border-rule-strong" : "border-dashed border-rule-strong"}`}
      style={{ left: x, top: y, width: CARD_W, height: CARD_H, borderLeftColor: fieldColor(kin.field), borderLeftWidth: 3, borderLeftStyle: "solid" }}
    >
      <span className="line-clamp-2 text-[14.5px] leading-[1.25] text-paper [overflow-wrap:anywhere]">
        <MathText inline text={kin.title} />
      </span>
      <span className="truncate font-mono text-[10.5px] text-muted">
        {kin.tag} · {kin.by} · {year(kin.date)}
      </span>
    </Link>
  );
}

function Content() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<LocusData | null | undefined>(undefined); // undefined: loading. null: couldn't be read
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadLocus(attempt > 0)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  const retry = () => {
    setData(undefined);
    setAttempt((n) => n + 1);
  };
  const tree = useMemo(() => (data ? familyTree(data, slug) : null), [data, slug]);
  // Where every card goes: the oldest ancestors on the top row, the paper in the middle, its youngest descendants at the bottom.
  const plan = useMemo(() => {
    if (!tree) return null;
    const rows = [...tree.up.slice().reverse(), [tree.self], ...tree.down];
    const widest = Math.max(...rows.map((r) => r.length));
    const width = Math.max(CARD_W + 40, widest * CARD_W + (widest - 1) * GAP_X);
    const at = new Map<string, { x: number; y: number }>();
    rows.forEach((row, r) => {
      const span = row.length * CARD_W + (row.length - 1) * GAP_X;
      row.forEach((kin, c) => at.set(kin.key, { x: (width - span) / 2 + c * (CARD_W + GAP_X), y: r * (CARD_H + GAP_Y) }));
    });
    return { rows, width, height: rows.length * CARD_H + (rows.length - 1) * GAP_Y, at, selfRow: tree.up.length };
  }, [tree]);
  const [ancestors, descendants] = [tree?.up.flat().length ?? 0, tree?.down.flat().length ?? 0];

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="paper" />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[13px] text-muted">{"\\lineage"}</p>
        {data === undefined && (
          <Waiting className="mt-10">% tracing its family…</Waiting>
        )}
        {data === null && <LoadError what="this paper's family" onRetry={retry} className="mt-10" />}
        {data && !tree && (
          <>
            <h1 className="mt-5 text-5xl leading-none">no such paper.</h1>
            <p className={`mt-4 ${HINT}`}>% it may have been unpublished.</p>
          </>
        )}
        {tree && plan && (
          <>
            <h1 className="mt-5 max-w-3xl text-4xl leading-[1.08] md:text-5xl">
              The family of <MathText inline text={tree.self.title} />
            </h1>
            <p className="mt-4 font-mono text-[13px] text-soft">
              {ancestors} {ancestors === 1 ? "ancestor" : "ancestors"} · {descendants} {descendants === 1 ? "descendant" : "descendants"}
              {tree.more > 0 && ` · ${tree.more} more not shown`}
            </p>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[13px]">
              <Link href={tree.self.href} className="text-accent underline-offset-4 hover:underline">
                ← the paper
              </Link>
              <Link href={`/locus?at=${encodeURIComponent(tree.self.key)}&stars=1`} className="text-accent underline-offset-4 hover:underline">
                its constellation on \locus →
              </Link>
            </p>
            <div className="mt-10 overflow-x-auto pb-4">
              <div className="relative mx-auto" style={{ width: plan.width, height: plan.height }}>
                <svg width={plan.width} height={plan.height} className="absolute inset-0" aria-hidden="true">
                  {tree.lines.map((line, i) => {
                    const [a, b] = [plan.at.get(line.from), plan.at.get(line.to)];
                    if (!a || !b) return null;
                    const [x1, y1, x2, y2] = a.y <= b.y ? [a.x + CARD_W / 2, a.y + CARD_H, b.x + CARD_W / 2, b.y] : [a.x + CARD_W / 2, a.y, b.x + CARD_W / 2, b.y + CARD_H];
                    const mid = (y1 + y2) / 2;
                    return <path key={i} d={`M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`} fill="none" stroke="var(--color-rule-strong)" strokeWidth={1.2} pathLength={1} strokeDasharray={1} strokeDashoffset={1} style={{ animation: `locus-draw 0.9s ease-out ${0.15 + i * 0.04}s forwards` }} />;
                  })}
                </svg>
                {plan.rows.map((row, r) => row.map((kin) => <Card key={kin.key} kin={kin} x={plan.at.get(kin.key)?.x ?? 0} y={plan.at.get(kin.key)?.y ?? 0} self={r === plan.selfRow} />))}
              </div>
            </div>
            <div className={`mt-6 flex flex-col gap-1 ${HINT}`}>
              <p>% read it downward: each row is a generation. solid cards are papers; dashed ones are ideas{FEATURES.problems ? " and problems" : ""}.</p>
              {ancestors === 0 && <p>% it stands on nothing here yet: a paper it cites that&apos;s also on locus{FEATURES.problems ? ", or a problem it settles," : ""} would appear above it.</p>}
              {descendants === 0 && <p>% nothing has grown from it yet: cite it, or share an idea that builds on it, and it appears below.</p>}
            </div>
          </>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

export default function TreePage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-ink" />}>
      <Content />
    </Suspense>
  );
}
