"use client";

import Rose from "@/components/Rose";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import type { LocusData } from "@/lib/locus/data";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import DotFrame from "@/components/dots/DotFrame";
import ArcList from "@/components/dots/ArcList";
import { familyTree, type FamilyTree, type Kin } from "@/lib/locus/lineage";
import { useDemo } from "@/lib/dots/useDemo";
import { fieldMark } from "@/lib/fields";
import { hiddenBy, useMuted } from "@/lib/settings/useMuted";
import { texToPlain } from "@/lib/tex/plain";
import { FEATURES } from "@/lib/features";
import { fullDate, when } from "@/lib/date";
import When, { useNow } from "@/components/When";

// \tree: a paper's idea tree. The picture: a row a generation, oldest at the top, a dot a relative in its field's
// color (a paper full, an idea or a problem a ring), 1px lines from the older to the newer, the paper itself ringed in
// the middle row. Under it, every relative as an ordinary row, newest first, joined by the same lines.

const [COL, ROW, PAD] = [92, 64, 36];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Tree({ rows, lines, selfRow }: { rows: Kin[][]; lines: { from: string; to: string }[]; selfRow: number }) {
  const now = useNow();
  const widest = Math.max(1, ...rows.map((r) => r.length));
  const [w, h] = [Math.max(3, widest) * COL + PAD * 2, (rows.length - 1) * ROW + PAD * 2];
  const at = new Map<string, { x: number; y: number }>();
  rows.forEach((row, r) => row.forEach((kin, c) => at.set(kin.key, { x: w / 2 + (c - (row.length - 1) / 2) * COL, y: PAD + r * ROW })));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto block h-auto w-full" style={{ maxWidth: w * 1.4 }} role="group" aria-label={`The family: ${rows.length} generations, ${rows.flat().length - 1} relatives`}>
      {rows.map((_, r) => (
        <line key={r} x1={8} x2={w - 8} y1={PAD + r * ROW} y2={PAD + r * ROW} stroke="var(--color-rule)" strokeWidth="0.5" />
      ))}
      {lines.map((line, i) => {
        const [a, b] = [at.get(line.from), at.get(line.to)];
        if (!a || !b) return null;
        const mid = (a.y + b.y) / 2;
        return <path key={i} d={`M ${a.x} ${a.y} C ${a.x} ${mid}, ${b.x} ${mid}, ${b.x} ${b.y}`} fill="none" stroke="var(--color-rule-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />;
      })}
      {rows.map((row, r) =>
        row.map((kin) => {
          const p = at.get(kin.key)!;
          const color = fieldMark(kin.field);
          const self = r === selfRow;
          return (
            <a key={kin.key} href={kin.href} aria-label={`${kin.tag}: ${texToPlain(kin.title)}`} className="group">
              <title>{`${texToPlain(kin.title)}, ${kin.by}, ${now === null ? fullDate(kin.date) : when(kin.date, now)}`}</title>
              <circle cx={p.x} cy={p.y} r={18} fill="transparent" />
              {self && <circle cx={p.x} cy={p.y} r={11} fill="none" stroke="var(--color-bright)" strokeWidth="1" />}
              {kin.kind === "paper" ? <circle cx={p.x} cy={p.y} r={self ? 6 : 4.5} fill={color} /> : <circle cx={p.x} cy={p.y} r={4} fill="none" stroke={color} strokeWidth="1.4" />}
              <circle cx={p.x} cy={p.y} r={8} fill="none" stroke="var(--color-bright)" strokeWidth="1" className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
            </a>
          );
        }),
      )}
    </svg>
  );
}

// data: this paper and its relatives, read on the server (lib/locus/server.ts). undefined: on its way. null: couldn't be read.
function Content({ data }: { data: LocusData | null | undefined }) {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const retry = () => router.refresh();
  const { muted } = useMuted();
  const real = useMemo(() => {
    if (!data) return null;
    const hidden = hiddenBy(muted); // (its own paper stays; nobody you muted or blocked is among its relatives)
    return familyTree({ ...data, papers: data.papers.filter((p) => p.slug === slug || !hidden.person(p.authorId)), ideas: data.ideas.filter((i) => !hidden.person(i.authorId)) }, slug);
  }, [data, slug, muted]);
  // ?demo=N (development): a made-up family of N relatives, in place of the real one
  const asked = useDemo();
  const [made, setMade] = useState<FamilyTree | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null)
      import("@/lib/dots/demo")
        .then((m) => setMade(m.sampleFamily(asked, Date.now())))
        .catch(() => {});
  }, [asked]);
  const tree = asked !== null && made ? made : real;
  const rows = useMemo(() => (tree ? [...tree.up.slice().reverse(), [tree.self], ...tree.down] : []), [tree]);
  const [ancestors, descendants] = [tree?.up.flat().length ?? 0, tree?.down.flat().length ?? 0];
  const everyone = useMemo(() => (tree ? [...tree.up.flat(), tree.self, ...tree.down.flat()].sort((a, b) => a.date - b.date) : []), [tree]);

  return (
    <>
      <SiteHeader active="paper" />
      <main className="calm-page calm-wide min-h-dvh flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          {data === undefined && <Waiting className="mt-10">% drawing its tree…</Waiting>}
          {data === null && <LoadError what="this paper's tree" onRetry={retry} className="mt-10" />}
          {data && !tree && (
            <>
              <h1 className="locus-head">no such paper.</h1>
              <p className="locus-meta mt-4 text-muted">% it may have been unpublished.</p>
            </>
          )}
          {tree && (
            <>
              <h1 className="locus-title mt-4 max-w-[24ch] [overflow-wrap:anywhere]">
                the idea tree of <MathText inline text={tree.self.title} />.
              </h1>
              <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-muted">
                <span>
                  % {plural(ancestors, "ancestor")}, {plural(descendants, "descendant")}
                  {tree.more > 0 && `, ${tree.more.toLocaleString()} more not shown`}
                </span>
                <Link href={tree.self.href} className="locus-link text-paper">
                  the paper
                </Link>
              </p>

              {everyone.length > 1 && (
                <DotFrame className="mt-10" caption={`what it stands on, above; what grew from it, below`} line={`a dot a paper, a ring an idea${FEATURES.problems ? " or a problem" : ""}. lines run from the older to the newer.`}>
                  <Tree rows={rows} lines={tree.lines} selfRow={tree.up.length} />
                </DotFrame>
              )}

              <div className="locus-hair mt-[72px] pt-8">
                {everyone.length > 1 && <h2 className="locus-eyebrow">all of it, oldest first</h2>}
                {everyone.length > 1 ? (
                  <ArcList
                    className="mt-4"
                    label="the family"
                    entries={everyone.map((k) => ({
                      id: k.key,
                      date: <When at={k.date} />,
                      title: <MathText inline text={k.title} />,
                      href: k.href,
                      note: k.key === tree.self.key ? "this paper" : `${k.tag}, ${k.by}`,
                      color: fieldMark(k.field),
                      ring: k.kind !== "paper",
                    }))}
                    arcs={tree.lines}
                  />
                ) : (
                  <p className="locus-meta mt-4 text-muted">
                    % it stands on nothing here yet, and nothing has been built on it.{" "}
                    <Link href="/" className="locus-link text-paper font-mono">
                      \discover
                    </Link>
                  </p>
                )}
                {everyone.length > 1 && (ancestors === 0 || descendants === 0) && <p className="locus-meta mt-4 text-muted">% {ancestors === 0 ? "it stands on nothing here yet." : "nothing has been built on it yet."}</p>}
              </div>
            </>
          )}
        </section>
      </main>
    </>
  );
}

export default function TreePage({ data }: { data: LocusData | null | undefined }) {
  return (
    <Suspense
      fallback={
        <main className="calm-page calm-wide min-h-dvh flex-1 bg-ink">
          <Rose size="page" className="mt-24" />
        </main>
      }
    >
      <Content data={data} />
    </Suspense>
  );
}
