"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import DotCount from "@/components/dots/DotCount";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleBook } from "@/lib/dots/demo";
import { shortCount } from "@/lib/count";
import SettledLedger from "@/components/SettledLedger";
import { listPublications, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import { buildCounts } from "@/lib/ideas";
import { endorsementsFor, postKey } from "@/lib/social/endorse";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { NAMED_AFTER, UPRIGHT, isNamed, resultName } from "@/lib/publications/book";
import { FEATURES } from "@/lib/features";
import InfoTip from "@/components/InfoTip";

// The Book. Paul Erdős spoke of a book that holds the perfect proof of every theorem. This is locus's:
// every theorem stated in a published paper is a candidate; the ones readers have upvoted are in, a chapter
// for each field, best received first. A result that others have built on earns its author's name.
// Nothing is curated by hand: a paper's upvotes and the ideas built on it decide.
//
// Its contents are drawn in dots: a row a chapter, a dot a result, in the field's color (a numeral past thirty).
// Scale: the page reads the newest few pages of papers; a chapter shows its best EACH results at a time, and the
// door its first ten. ?demo=N (development) is a made-up Book of N results: counts, and the best few of each chapter.
const EACH = 6; // results a chapter shows, and how many more a press adds
const COUNTED = 30; // a count this small is drawn as dots

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

type Entry = { key: string; n: number; paper: PublicationSummary; env: string; title: string; tex: string; score: number; up: number; builds: number }; // score orders the book (ups − downs), up is what it shows; n: which of the paper's statements (its card: /p/<slug>/card/<n>)

function shortDate(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toLowerCase();
}

// The papers, going back a few pages (Discover only reads the first).
const PAGES = 6;
async function everyPaper(): Promise<PublicationSummary[]> {
  const all: PublicationSummary[] = [];
  for (let page = 0; page < PAGES; page++) {
    const batch = await listPublications(undefined, all.length ? all[all.length - 1].publishedAt : undefined);
    all.push(...batch);
    if (batch.length < PUBLICATIONS_PAGE) break;
  }
  return all;
}

// A link, or (in a made-up Book, whose papers aren't anywhere) the same words without one.
function Go({ href, sample, className, children }: { href: string; sample: boolean; className?: string; children: ReactNode }) {
  return sample ? <span className={className}>{children}</span> : <Go sample={sample} href={href} className={className}>{children}</Go>;
}

function EntryBox({ e, number, sample }: { e: Entry; number: string; sample: boolean }) {
  const named = isNamed(e.builds);
  const name = resultName(e.paper.authorName, e.env);
  return (
    <article className="border-t border-rule py-6">
      <p className="locus-meta text-muted">
        {number}
        {named && <span className="ml-3 text-paper">★ {name}</span>}
      </p>
      <p className="mt-2 max-w-[72ch] text-[20px] leading-[1.5] text-paper [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden">
        <b>{e.env}</b>
        {e.title && (
          <>
            {" "}
            (<MathText inline text={e.title} />)
          </>
        )}
        <b>.</b> <MathText inline text={e.tex} className={UPRIGHT.has(e.env) ? undefined : "italic"} />
      </p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[16px] text-soft">
        <span>
          —{" "}
          <Go sample={sample} href={`/u/${e.paper.authorId}`} className="text-paper underline-offset-4 hover:underline">
            {e.paper.authorName}
          </Go>
          , in{" "}
          <Go sample={sample} href={`/p/${e.paper.slug}`} className="italic underline-offset-4 hover:underline">
            <MathText inline text={e.paper.title} />
          </Go>{" "}
          <span className="locus-meta text-muted">({shortDate(e.paper.publishedAt)})</span>
        </span>
      </p>
      <p className="locus-meta mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-muted">
        <span>
          {e.up.toLocaleString()} {e.up === 1 ? "upvote" : "upvotes"}
        </span>
        <span>
          {e.builds} built on it{!named && e.builds > 0 ? `, ${NAMED_AFTER - e.builds} more and it's ${name}` : ""}
        </span>
        <Go sample={sample} href={`/p/${e.paper.slug}`} className="locus-arrow text-paper">
          read the proof <span className="locus-arr">→</span>
        </Go>
        <Go sample={sample} href={`/p/${e.paper.slug}?replay`} className="underline-offset-4 hover:text-accent hover:underline">
          {"\\replay"}
        </Go>
        <Go sample={sample} href={`/p/${e.paper.slug}/card/${e.n}`} className="underline-offset-4 hover:text-accent hover:underline">
          its card
        </Go>
      </p>
    </article>
  );
}

export default function BookPage() {
  const [entries, setEntries] = useState<Entry[] | null>(null); // null = loading
  const [failed, setFailed] = useState(false);
  const [field, setField] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read it all again
  const [more, setMore] = useState<Record<string, number>>({}); // a chapter → how many of its results are shown past the first few
  const asked = useDemo(); // ?demo=N: a made-up Book of N results (null: the real one)
  const [made, setMade] = useState<SampleBook | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null) import("@/lib/dots/demo").then((m) => setMade(m.sampleBook(asked, Date.now(), EACH * 2))).catch(() => {});
  }, [asked]);
  const sample = made !== null;
  const retry = () => {
    setFailed(false);
    setEntries(null);
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [papers, builds] = await Promise.all([everyPaper(), buildCounts().catch(() => ({}) as Record<string, number>)]);
      const withTheorems = papers.filter((p) => p.fragments.some((f) => f.kind === "theorem"));
      const votes = await endorsementsFor(
        withTheorems.map((p) => ({ kind: "paper" as const, id: p.id })),
        null,
      ).catch(() => ({}) as Awaited<ReturnType<typeof endorsementsFor>>);
      if (cancelled) return;
      setEntries(
        withTheorems.flatMap((paper) =>
          paper.fragments.flatMap((f, k): Entry[] =>
            f.kind === "theorem" ? [{ key: `${paper.id}:${k}`, n: k + 1, paper, env: f.env, title: f.title, tex: f.tex, score: votes[postKey("paper", paper.id)]?.count ?? 0, up: votes[postKey("paper", paper.id)]?.up ?? 0, builds: builds[paper.id] ?? 0 }] : [],
          ),
        ),
      );
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // In The Book: upvoted. At the door: stated, not upvoted yet. Each by how well its paper was received.
  const { inside, waiting, counts } = useMemo(() => {
    if (made) return { inside: made.inside as Entry[], waiting: made.waiting as Entry[], counts: made.counts };
    const ranked = [...(entries ?? [])].sort((a, b) => b.score - a.score || b.builds - a.builds || b.paper.publishedAt - a.paper.publishedAt);
    const inside = ranked.filter((e) => e.score > 0);
    const counts: Record<string, number> = {};
    for (const e of inside) counts[e.paper.field] = (counts[e.paper.field] ?? 0) + 1;
    return { inside, waiting: ranked.filter((e) => e.score <= 0), counts };
  }, [entries, made]);
  const chapters = FIELDS.filter((f) => counts[f] && (field === null || field === f));
  const named = made ? made.named : inside.filter((e) => isNamed(e.builds)).length;
  const insideCount = made ? made.count : inside.length;
  const waitingCount = made ? made.waitingCount : waiting.length;
  const ready = sample || entries !== null;

  return (
    <>
      <SiteHeader active="book" />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          {/* the title page, beside the contents */}
          <div className="locus-grid gap-y-10">
            <div className="col-span-12 min-w-0 lg:col-span-6">
              <p className="locus-eyebrow">
                <span className="normal-case tracking-normal">{"\\book"}</span>
                {sample && " (sample)"}
              </p>
              <h1 className="locus-head mt-4">the book.</h1>
              <blockquote className="mt-6 max-w-[45ch]">
                <p className="text-[19px] italic leading-[1.45] text-soft">“There is no permanent place in the world for ugly mathematics.”</p>
                <footer className="locus-meta mt-2 text-muted">— G. H. Hardy. The Book is Paul Erdős’s name for where the perfect proofs are kept</footer>
              </blockquote>
              {ready && insideCount + waitingCount > 0 && (
                <dl className="mt-10 grid max-w-md grid-cols-3 gap-x-4">
                  {(
                    [
                      [insideCount, "result", "results"],
                      [named, "named result", "named"],
                      [waitingCount, "result at the door", "at the door"],
                    ] as [number, string, string][]
                  ).map(([n, one, name]) => (
                    <div key={one} className="flex flex-col-reverse justify-end gap-3">
                      <dt className="locus-eyebrow">
                        {n <= COUNTED && <span className="text-paper">{n} </span>}
                        {n === 1 && name === "results" ? "result" : name}
                      </dt>
                      <dd className="flex h-12 items-end">
                        <DotCount n={n} label={one} max={COUNTED} cols={10} dot={6} gap={4} className="[&]:text-[clamp(24px,0.9rem+1vw,34px)]" />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {/* how a result gets in: asked for, not said */}
              <p className="locus-meta mt-8 text-muted">
                % how a result gets in{" "}
                <InfoTip label="how a result gets in">
                  published, it waits at the door; upvoted, it enters its field&apos;s chapter; built on {NAMED_AFTER} times, it carries its author&apos;s name
                </InfoTip>
              </p>
            </div>

            {/* the contents: a row a chapter, a dot a result */}
            {ready && insideCount > 0 && (
              <nav aria-label="The Book's chapters" className="col-span-12 lg:col-span-6">
                <p className="locus-eyebrow">contents · a dot a result</p>
                <ul className="mt-4 border-b border-rule">
                  {FIELDS.filter((f) => counts[f]).map((f) => (
                    <li key={f} className="border-t border-rule">
                      <button type="button" aria-pressed={field === f} onClick={() => setField(field === f ? null : f)} className={`grid min-h-12 w-full grid-cols-[2.25rem_minmax(0,auto)_minmax(0,1fr)] items-center gap-x-3 text-left transition-opacity ${field && field !== f ? "opacity-40 hover:opacity-100" : ""}`}>
                        <span className="locus-meta text-muted">{ROMAN[FIELDS.indexOf(f)]}</span>
                        <span className="truncate text-[17px] font-bold tracking-[-0.02em]" style={{ color: fieldColor(f) }}>
                          {f.toLowerCase()}
                        </span>
                        <span className="flex justify-end">
                          <DotCount n={counts[f]} label="result" color={fieldMark(f)} max={COUNTED} cols={15} dot={5} gap={3} className="[&]:text-[17px]" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {field && (
                  <p className="locus-meta mt-2 text-muted">
                    % only {field.toLowerCase()}.{" "}
                    <button type="button" onClick={() => setField(null)} className="locus-arrow text-paper">
                      every chapter <span aria-hidden="true">↑</span>
                    </button>
                  </p>
                )}
              </nav>
            )}
          </div>

          {entries === null && !failed && !sample && <Waiting className="mt-12">% opening the book…</Waiting>}
          {failed && !sample && <LoadError what="the book" onRetry={retry} className="mt-12" />}

          {ready && insideCount === 0 && (
            <p className="locus-meta mt-[72px] flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
              % the book is still empty: nothing stated here has been upvoted yet.
              <Link href="/" className="locus-arrow text-paper">
                read what&apos;s new <span className="locus-arr">→</span>
              </Link>
            </p>
          )}

          {chapters.map((f) => {
            const list = inside.filter((e) => e.paper.field === f);
            const chapter = ROMAN[FIELDS.indexOf(f)];
            const total = Math.max(counts[f] ?? 0, list.length);
            const shown = Math.min(list.length, EACH + (more[f] ?? 0));
            return (
              <section key={f} className="mt-[72px] lg:mt-[104px]" aria-labelledby={`chapter-${chapter}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-4">
                  <h2 id={`chapter-${chapter}`} className="locus-title" style={{ color: fieldColor(f) }}>
                    <span className="locus-meta mr-3 font-normal tracking-normal text-muted">{chapter}</span>
                    {f.toLowerCase()}
                  </h2>
                  <p className="locus-meta text-muted">
                    {shortCount(total)} {total === 1 ? "result" : "results"}
                  </p>
                </div>
                <div className="border-b border-rule">
                  {list.slice(0, shown).map((e, i) => (
                    <EntryBox key={e.key} e={e} number={`${chapter}.${i + 1}`} sample={sample} />
                  ))}
                </div>
                {shown < total && (
                  <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
                    {shown < list.length && (
                      <button type="button" onClick={() => setMore({ ...more, [f]: (more[f] ?? 0) + EACH })} className="locus-arrow">
                        {Math.min(EACH, list.length - shown)} more <span aria-hidden="true">↓</span>
                      </button>
                    )}
                    <span>
                      % {shown.toLocaleString()} of {total.toLocaleString()}
                      {shown >= list.length && ": the best received"}
                    </span>
                  </p>
                )}
              </section>
            );
          })}

          {/* stated, but not upvoted yet */}
          {ready && waiting.length > 0 && field === null && (
            <section className="mt-[72px] lg:mt-[104px]" aria-labelledby="at-the-door">
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pb-4">
                <h2 id="at-the-door" className="locus-eyebrow">
                  at the door
                </h2>
                <p className="locus-meta text-muted">% stated in a paper, waiting for a first upvote</p>
              </div>
              <ul className="border-b border-rule">
                {waiting.slice(0, 10).map((e) => (
                  <li key={e.key} className="border-t border-rule py-4">
                    <p className="line-clamp-2 max-w-[72ch] text-[17px] leading-[1.5] text-soft">
                      <b className="text-paper">{e.env}</b>
                      {e.title && (
                        <>
                          {" "}
                          (<MathText inline text={e.title} />)
                        </>
                      )}
                      <b className="text-paper">.</b> <MathText inline text={e.tex} />
                    </p>
                    <p className="locus-meta mt-1 flex flex-wrap items-center gap-x-4 text-muted">
                      <span>
                        {e.paper.authorName} · <span style={{ color: fieldColor(e.paper.field) }}>{e.paper.field.toLowerCase()}</span>
                      </span>
                      {!sample && (
                        <Link href={`/p/${e.paper.slug}`} className="locus-arrow text-paper">
                          read it, and upvote it if it holds <span className="locus-arr">→</span>
                        </Link>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
              {waitingCount > 10 && <p className="locus-meta mt-1 flex min-h-10 items-center text-muted">% 10 of {waitingCount.toLocaleString()}: the best received</p>}
            </section>
          )}
          {/* the problems that have been settled: both names on each */}
          {FEATURES.problems && entries && field === null && !sample && <SettledLedger className="mt-16" />}
        </section>
      </main>
    </>
  );
}
