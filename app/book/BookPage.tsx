"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { FieldRose } from "@/components/Petals";
import SettledLedger from "@/components/SettledLedger";
import { HINT } from "@/components/panelUi";
import { listPublications, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import { buildCounts } from "@/lib/ideas";
import { endorsementsFor, postKey } from "@/lib/social/endorse";
import { FIELDS, fieldColor } from "@/lib/fields";
import { NAMED_AFTER, UPRIGHT, isNamed, resultName } from "@/lib/publications/book";
import { FEATURES } from "@/lib/features";

// The Book. Paul Erdős spoke of a book that holds the perfect proof of every theorem. This is locus's:
// every theorem stated in a published paper is a candidate; the ones readers have upvoted are in, a chapter
// for each field, best received first. A result that others have built on earns its author's name.
// Nothing is curated by hand: a paper's upvotes and the ideas built on it decide.

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

type Entry = { key: string; n: number; paper: PublicationSummary; env: string; title: string; tex: string; score: number; builds: number }; // n: which of the paper's statements (its card: /p/<slug>/card/<n>)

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

function EntryBox({ e, number }: { e: Entry; number: string }) {
  const named = isNamed(e.builds);
  const name = resultName(e.paper.authorName, e.env);
  return (
    <article className="locus-rise border-l-2 border-[var(--field)] py-1 pl-5 sm:pl-7" style={{ "--field": fieldColor(e.paper.field) } as CSSProperties}>
      <p className="font-mono text-[12.5px] text-muted">
        {number}
        {named && <span className="ml-3 text-accent">★ {name}</span>}
      </p>
      <p className="mt-2 text-[20px] leading-[1.6] text-paper [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden">
        <b>{e.env}</b>
        {e.title && (
          <>
            {" "}
            (<MathText inline text={e.title} />)
          </>
        )}
        <b>.</b> <MathText inline text={e.tex} className={UPRIGHT.has(e.env) ? undefined : "italic"} />
      </p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[15.5px] text-soft">
        <span>
          —{" "}
          <Link href={`/u/${e.paper.authorId}`} className="text-paper underline-offset-4 hover:underline">
            {e.paper.authorName}
          </Link>
          , in{" "}
          <Link href={`/p/${e.paper.slug}`} className="italic underline-offset-4 hover:underline">
            <MathText inline text={e.paper.title} />
          </Link>{" "}
          <span className="font-mono text-[12px] text-muted">({shortDate(e.paper.publishedAt)})</span>
        </span>
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12.5px] text-muted">
        <span>
          {e.score} {e.score === 1 ? "upvote" : "upvotes"}
        </span>
        <span>
          {e.builds} built on it{!named && e.builds > 0 ? ` · ${NAMED_AFTER - e.builds} more and it's ${name}` : ""}
        </span>
        <Link href={`/p/${e.paper.slug}`} className="text-accent underline-offset-4 hover:underline">
          read the proof →
        </Link>
        <Link href={`/p/${e.paper.slug}?replay`} className="underline-offset-4 hover:text-accent hover:underline">
          {"\\replay"}
        </Link>
        <Link href={`/p/${e.paper.slug}/card/${e.n}`} className="underline-offset-4 hover:text-accent hover:underline">
          its card ↗
        </Link>
      </p>
    </article>
  );
}

export default function BookPage() {
  const [entries, setEntries] = useState<Entry[] | null>(null); // null = loading
  const [failed, setFailed] = useState(false);
  const [field, setField] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read it all again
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
            f.kind === "theorem" ? [{ key: `${paper.id}:${k}`, n: k + 1, paper, env: f.env, title: f.title, tex: f.tex, score: votes[postKey("paper", paper.id)]?.count ?? 0, builds: builds[paper.id] ?? 0 }] : [],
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
    const ranked = [...(entries ?? [])].sort((a, b) => b.score - a.score || b.builds - a.builds || b.paper.publishedAt - a.paper.publishedAt);
    const inside = ranked.filter((e) => e.score > 0);
    const counts: Record<string, number> = {};
    for (const e of inside) counts[e.paper.field] = (counts[e.paper.field] ?? 0) + 1;
    return { inside, waiting: ranked.filter((e) => e.score <= 0), counts };
  }, [entries]);
  const chapters = FIELDS.filter((f) => counts[f] && (field === null || field === f));
  const named = inside.filter((e) => isNamed(e.builds)).length;

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="book" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {/* the title page */}
        <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <p className="font-mono text-[13px] text-muted">\thebook</p>
            <h1 className="mt-5 text-6xl leading-none md:text-8xl">The Book.</h1>
            <blockquote className="mt-7 max-w-xl border-l-2 border-rule-strong pl-5">
              <p className="text-[21px] italic leading-[1.5] text-soft">“There is no permanent place in the world for ugly mathematics.”</p>
              <footer className="mt-2 font-mono text-[12.5px] text-muted">— G. H. Hardy. The Book is Paul Erdős’s name for where the perfect proofs are kept</footer>
            </blockquote>
            {entries && (
              <dl className="mt-8 grid max-w-md grid-cols-3 gap-px border border-rule bg-rule">
                {[
                  [inside.length, inside.length === 1 ? "result" : "results"],
                  [named, "named"],
                  [waiting.length, "at the door"],
                ].map(([n, label]) => (
                  <div key={label} className="bg-ink px-4 py-3">
                    <dd className="text-[26px] leading-none text-paper">{n}</dd>
                    <dt className="mt-1.5 font-mono text-[12px] text-muted">{label}</dt>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <figure className="flex min-w-0 flex-col items-center">
            <FieldRose counts={counts} active={field} onPick={setField} size={320} />
            <figcaption className={`mt-2 text-center ${HINT}`}>% a chapter for each field. press one to open it.</figcaption>
          </figure>
        </div>

        {/* how a result gets in: three steps */}
        <ol className="mt-10 grid gap-px border border-rule bg-rule md:grid-cols-3">
          {[
            ["stated", "Write a theorem, lemma or proposition in a paper, and publish it. It's at the door."],
            ["upvoted", "A reader upvotes the paper. Its results enter The Book, in their field's chapter."],
            ["named", `${NAMED_AFTER} ideas are built on the paper. Its results carry the author's name from then on.`],
          ].map(([step, text], i) => (
            <li key={step} className="bg-ink px-5 py-4">
              <p className="font-mono text-[13px] text-paper">
                <span className="text-muted">{i + 1}.</span> {step}
              </p>
              <p className="mt-1.5 text-[15px] leading-6 text-soft">{text}</p>
            </li>
          ))}
        </ol>

        {entries === null && !failed && <Waiting className="mt-12">% opening the book…</Waiting>}
        {failed && <LoadError what="the book" onRetry={retry} className="mt-12" />}

        {entries && inside.length === 0 && (
          <div className="mt-12 border-l-2 border-rule-strong py-1 pl-5">
            <p className="text-[19px] text-soft">The Book is still empty.</p>
            <p className={`mt-1 ${HINT}`}>% the first upvoted theorem opens it. upvote a paper on \discover, or publish one of your own.</p>
          </div>
        )}

        {chapters.map((f) => {
          const list = inside.filter((e) => e.paper.field === f);
          const chapter = ROMAN[FIELDS.indexOf(f)];
          return (
            <section key={f} className="mt-14" aria-labelledby={`chapter-${chapter}`}>
              <div className="flex items-baseline gap-4 border-b border-rule pb-3">
                <p className="font-mono text-[13px] text-muted">chapter {chapter}</p>
                <h2 id={`chapter-${chapter}`} className="text-[34px] leading-none" style={{ color: fieldColor(f) }}>
                  {f}
                </h2>
                <p className="ml-auto font-mono text-[12.5px] text-muted">
                  {list.length} {list.length === 1 ? "result" : "results"}
                </p>
              </div>
              <div className="mt-7 flex flex-col gap-9">
                {list.map((e, i) => (
                  <EntryBox key={e.key} e={e} number={`${chapter}.${i + 1}`} />
                ))}
              </div>
            </section>
          );
        })}

        {/* stated, but not upvoted yet */}
        {entries && waiting.length > 0 && field === null && (
          <section className="mt-16" aria-labelledby="at-the-door">
            <div className="flex items-baseline gap-4 border-b border-rule pb-3">
              <h2 id="at-the-door" className="font-mono text-[14px] text-paper">
                at the door
              </h2>
              <p className="font-mono text-[12px] text-muted">% stated in a paper, waiting for a first upvote</p>
            </div>
            <ul className="mt-5 flex flex-col divide-y divide-rule">
              {waiting.slice(0, 30).map((e) => (
                <li key={e.key} className="py-3.5">
                  <p className="line-clamp-2 text-[17px] leading-7 text-soft">
                    <b className="text-paper">{e.env}</b>
                    {e.title && (
                      <>
                        {" "}
                        (<MathText inline text={e.title} />)
                      </>
                    )}
                    <b className="text-paper">.</b> <MathText inline text={e.tex} />
                  </p>
                  <p className="mt-1 font-mono text-[12.5px] text-muted">
                    {e.paper.authorName} · <span style={{ color: fieldColor(e.paper.field) }}>{e.paper.field.toLowerCase()}</span> ·{" "}
                    <Link href={`/p/${e.paper.slug}`} className="text-accent underline-offset-4 hover:underline">
                      read it, and upvote it if it holds →
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {/* the problems that have been settled: both names on each */}
        {FEATURES.problems && entries && field === null && <SettledLedger className="mt-16" />}
      </section>
      <SiteFooter />
    </main>
  );
}
