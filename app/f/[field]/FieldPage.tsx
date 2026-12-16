"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import DotCount from "@/components/dots/DotCount";
import type { FieldPoint } from "@/components/dots/Field";
import { FIELDS, fieldColor, fieldFromSlug, fieldMark, fieldSlug } from "@/lib/fields";
import type { LocusData } from "@/lib/locus/data";
import type { PublicationSummary } from "@/lib/publications";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { FEATURES } from "@/lib/features";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleField } from "@/lib/dots/demo";
import { shortCount } from "@/lib/count";
import { texToPlain } from "@/lib/tex/plain";
import Rose from "@/components/Rose";

// A field's own page (/f/mathematics), set out like a portal: the field's slice of the cloud (every paper here a
// dot, its ideas smaller ones) under its name; how much there is; then what's newest, what's most upvoted, what's
// most cited, its open problems and journals (when those are on), who writes in it, and every other field.
//
// Scale: the page holds the field's newest few pages of papers and ideas (lib/locus/server.ts) and counts the rest
// (head requests). The cloud is given at most CLOUD papers; "newest" shows a few rows at a time and reaches every
// paper the cloud draws; the other lists are five rows. ?demo=N (development) is a made-up field of N papers.

const Field = dynamic(() => import("@/components/dots/Field"), { ssr: false });
const CLOUD = 240; // papers the cloud is given, at most
const ROWS = 5; // rows a list shows
const STEP = 10; // …and how many more a press adds to "newest"
const COUNTED = 30; // a count this small is drawn as dots
const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
const HEAD = "locus-eyebrow";
const TITLE = "text-[19px] font-bold leading-snug tracking-[-0.02em] text-paper underline-offset-4 hover:underline";
const ARROW = "locus-arrow locus-meta";

// data: this field's share of the site, read on the server (lib/locus/server.ts). undefined: on its way. null: couldn't be read.
function Content({ data }: { data: LocusData | null | undefined }) {
  const { field: slug } = useParams<{ field: string }>();
  const field = fieldFromSlug(slug);
  const router = useRouter();
  const retry = () => router.refresh();
  const asked = useDemo(); // ?demo=N: a made-up field of N papers (null: the real one)
  const [made, setMade] = useState<SampleField | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null && field) import("@/lib/dots/demo").then((m) => setMade(m.sampleField(field, asked, Date.now()))).catch(() => {});
  }, [asked, field]);
  const sample = made !== null;
  const [hot, setHot] = useState<string | null>(null); // the paper pointed at, in a list or in the cloud
  const [shown, setShown] = useState(ROWS); // rows of "newest" on screen

  const view = useMemo(() => {
    if (!field || (!data && !made)) return null;
    const known = FIELDS as readonly string[];
    const papers = made ? made.papers : data!.papers.filter((p) => (known.includes(p.field) ? p.field === field : field === "Other"));
    const ideas = made ? made.ideas : data!.ideas.filter((i) => i.field === field);
    const score = made ? made.upvotes : data!.votes; // orders "most upvoted"
    const ups = made ? made.upvotes : (data!.upvotes ?? {}); // what's shown
    const citedBy = made ? made.citedBy : (data!.citedBy ?? {});
    const votes = (id: string) => score[`paper:${id}`] ?? 0;
    const upvotes = (id: string) => ups[`paper:${id}`] ?? 0;
    const papersCount = made ? made.papersCount : Math.max(data!.fieldCounts?.papers ?? 0, papers.length);
    const ideasCount = made ? made.ideasCount : Math.max(data!.fieldCounts?.ideas ?? 0, ideas.length);
    const ideaOf = new Map((data?.ideas ?? []).map((i) => [i.id, i]));
    const by = new Map<string, { name: string; papers: number }>();
    for (const p of papers) by.set(p.authorId, { name: p.authorName, papers: (by.get(p.authorId)?.papers ?? 0) + 1 });
    const whole = papersCount <= papers.length; // every paper of the field is here
    return {
      papers,
      ideas,
      upvotes,
      papersCount,
      ideasCount,
      whole,
      top: [...papers]
        .filter((p) => votes(p.id) > 0)
        .sort((a, b) => votes(b.id) - votes(a.id) || b.publishedAt - a.publishedAt)
        .slice(0, ROWS),
      cited: [...papers]
        .filter((p) => (citedBy[p.slug] ?? 0) > 0)
        .sort((a, b) => citedBy[b.slug] - citedBy[a.slug] || b.publishedAt - a.publishedAt)
        .slice(0, ROWS)
        .map((p) => ({ p, times: citedBy[p.slug] })),
      // (counted from the papers here: said only when that is all of them)
      theorems: whole && !made ? papers.reduce((n, p) => n + p.fragments.filter((f) => f.kind === "theorem").length, 0) : null,
      peopleCount: made ? made.peopleCount : whole ? by.size : null,
      problems: made
        ? []
        : data!.problems.flatMap((p) => {
            const idea = ideaOf.get(p.ideaId);
            return idea && idea.field === field ? [{ ...p, idea }] : [];
          }),
      journals: made ? [] : data!.journals.filter((j) => j.field === field),
      people: [...by.entries()].sort((a, b) => b[1].papers - a[1].papers).slice(0, 10),
    };
  }, [data, field, made]);

  // The cloud: the field's papers, and its ideas as smaller dots.
  const points = useMemo<(FieldPoint & { href: string })[]>(
    () =>
      view && field
        ? [
            ...view.papers.slice(0, CLOUD).map((p) => ({ id: p.id, title: texToPlain(p.title) || "Untitled", field, when: p.publishedAt, weight: view.upvotes(p.id), href: `/p/${p.slug}` })),
            ...view.ideas.slice(0, 80).map((i) => ({ id: i.id, title: texToPlain(i.body).slice(0, 60), field, when: i.createdAt, small: true, href: `/#post-${i.id}` })),
          ]
        : [],
    [view, field],
  );

  if (!field)
    return (
      <>
        <SiteHeader active="paper" />
        <main className="flex-1 bg-ink text-paper">
          <section className="locus-wrap locus-section">
            <p className={HEAD}>not found</p>
            <h1 className="locus-head mt-4">no such field.</h1>
            <nav aria-label="Every field" className="mt-8 border-y border-rule">
              <div className="locus-filter">
                {FIELDS.map((f) => (
                  <Link key={f} href={`/f/${fieldSlug(f)}`}>
                    <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full" style={{ background: fieldMark(f) }} />
                    {f.toLowerCase()}
                  </Link>
                ))}
              </div>
            </nav>
          </section>
        </main>
      </>
    );

  const color = fieldColor(field);
  const open = view?.problems.filter((p) => p.status === "open") ?? [];
  const waiting = data === undefined && !sample;
  const row = (p: PublicationSummary, note?: string) => (
    <li key={p.id} className="border-t border-rule py-4" onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)}>
      {sample ? (
        <span className={`${TITLE} hover:no-underline`}>
          <MathText inline text={p.title || "Untitled"} />
        </span>
      ) : (
        <Link href={`/p/${p.slug}`} className={TITLE} onFocus={() => setHot(p.id)} onBlur={() => setHot(null)}>
          <MathText inline text={p.title || "Untitled"} />
        </Link>
      )}
      <p className="locus-meta mt-1 text-muted">
        {sample ? (
          p.authorName
        ) : (
          <Link href={`/u/${p.authorId}`} className="underline-offset-4 hover:text-paper hover:underline">
            {p.authorName}
          </Link>
        )}{" "}
        · <span className="whitespace-nowrap">{day(p.publishedAt)}</span>
        {note && ` · ${note}`}
      </p>
    </li>
  );
  const upvoted = (p: PublicationSummary) => (view && view.upvotes(p.id) > 0 ? `${view.upvotes(p.id).toLocaleString()} ${view.upvotes(p.id) === 1 ? "upvote" : "upvotes"}` : undefined);

  return (
    <>
      <SiteHeader active="paper" />
      <main className="flex-1 bg-ink text-paper">
        {/* the field's name, over its slice of the cloud (an empty field has no cloud, so the band is short) */}
        <section aria-label={`${field}: the field`} className={`relative overflow-hidden border-b border-rule ${view && points.length === 0 ? "h-[260px] lg:h-[320px]" : "h-[56vh] min-h-[420px] max-sm:h-[50svh] max-sm:min-h-[380px]"}`}>
          {points.length > 0 && (
            <div className="absolute inset-0">
              <Field
                points={points}
                hot={hot}
                onHot={setHot}
                onOpen={(id) => {
                  const href = points.find((t) => t.id === id)?.href;
                  if (href && !sample) router.push(href);
                }}
                named={5}
                keepOut={[0, 0.5, 1, 1]}
                label={`A cloud of ${field}: ${Math.min(CLOUD, view?.papers.length ?? 0)} of its papers and ${Math.min(80, view?.ideas.length ?? 0)} of its ideas, each one a dot. The papers are also in the list below.`}
                className="h-full"
              />
            </div>
          )}
          {/* (the ground comes up under the name, so no dot runs through it) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-ink from-60% to-transparent" />
          <div className="locus-wrap pointer-events-none absolute inset-x-0 bottom-0 pb-7 lg:pb-9">
            <p className={HEAD} role="status">
              <span className="normal-case tracking-normal">{"\\field"}</span>
              {view && ` · ${shortCount(view.papersCount)} ${view.papersCount === 1 ? "paper" : "papers"} · ${shortCount(view.ideasCount)} ${view.ideasCount === 1 ? "idea" : "ideas"}`}
              {sample && " (sample)"}
            </p>
            <h1 className="locus-hero mt-3 text-[clamp(44px,7.2vw,112px)]!" style={{ color }}>
              {field.toLowerCase()}.
            </h1>
          </div>
        </section>

        <section className="locus-wrap pb-[72px] pt-6 lg:pb-[136px]">
          <p className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Link prefetch={false} href={`/locus?field=${slug}`} className={ARROW}>
              its petal on {"\\locus"} <span className="locus-arr">→</span>
            </Link>
            <Link href={`/?field=${slug}`} className={ARROW} title="Its papers and ideas, in the feed">
              in {"\\discover"} <span className="locus-arr">→</span>
            </Link>
            <a href={`/feed/${slug}`} className={ARROW} title="New papers in this field, as a feed for any reader">
              {"\\feed"} <span className="locus-arr">→</span>
            </a>
            <Link href="/publish" className={ARROW}>
              share an idea in it <span className="locus-arr">→</span>
            </Link>
          </p>

          {waiting && <Waiting className="mt-12">% lighting the field…</Waiting>}
          {data === null && !sample && <LoadError what="this field" onRetry={retry} className="mt-12" />}
          {view && (
            <>
              {/* in numbers: dots while they can be counted */}
              <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
                {(
                  [
                    [view.papersCount, "paper", "papers"],
                    [view.ideasCount, "idea", "ideas"],
                    view.theorems !== null && [view.theorems, "theorem", "theorems"],
                    view.peopleCount !== null && [view.peopleCount, "person", "people"],
                    FEATURES.problems && [open.length, "open problem", "open problems"],
                    FEATURES.journals && [view.journals.length, "journal", "journals"],
                  ].filter(Boolean) as [number, string, string][]
                ).map(([n, one, many]) => (
                  <div key={one} className="flex flex-col-reverse justify-end gap-3">
                    <dt className={HEAD}>
                      {n <= COUNTED && <span className="text-paper">{n} </span>}
                      {n === 1 ? one : many}
                    </dt>
                    <dd className="flex h-12 items-end">
                      <DotCount n={n} label={one} color={fieldMark(field)} max={COUNTED} cols={10} dot={6} gap={4} className="[&]:text-[clamp(24px,0.9rem+1vw,34px)]" />
                    </dd>
                  </div>
                ))}
              </dl>

              {view.papers.length === 0 ? (
                <p className="locus-meta mt-[72px] flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
                  % nothing published in {field.toLowerCase()} yet.
                  <Link href="/create" className="locus-arrow text-paper">
                    {"\\create"} <span className="locus-arr">→</span>
                  </Link>
                </p>
              ) : (
                <div className="locus-grid mt-[72px] gap-y-14 lg:mt-[104px]">
                  <section aria-labelledby="newest-head" className="col-span-12 lg:col-span-6">
                    <h2 id="newest-head" className={HEAD}>
                      newest
                    </h2>
                    <ol className="mt-4 border-b border-rule">{view.papers.slice(0, shown).map((p) => row(p, upvoted(p)))}</ol>
                    {Math.min(shown, view.papers.length) < view.papersCount && (
                      <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
                        {shown < view.papers.length && (
                          <button type="button" onClick={() => setShown(shown + STEP)} className="locus-arrow">
                            {Math.min(STEP, view.papers.length - shown)} more <span aria-hidden="true">↓</span>
                          </button>
                        )}
                        <span>
                          % {Math.min(shown, view.papers.length).toLocaleString()} of {view.papersCount.toLocaleString()}
                        </span>
                        {shown >= view.papers.length && (
                          <Link href={`/?field=${slug}`} className="locus-arrow text-paper">
                            the rest in {"\\discover"} <span className="locus-arr">→</span>
                          </Link>
                        )}
                      </p>
                    )}
                  </section>

                  <section aria-labelledby="top-head" className="col-span-12 lg:col-span-6">
                    <h2 id="top-head" className={HEAD}>
                      most upvoted{!view.whole && ` · of the newest ${view.papers.length}`}
                    </h2>
                    {view.top.length === 0 ? <p className="locus-meta mt-4 border-t border-rule pt-4 text-muted">% nothing upvoted yet.</p> : <ol className="mt-4 border-b border-rule">{view.top.map((p) => row(p, upvoted(p)))}</ol>}
                  </section>

                  <section aria-labelledby="cited-head" className="col-span-12 lg:col-span-6">
                    <h2 id="cited-head" className={HEAD}>
                      most cited{!view.whole && ` · of the newest ${Math.min(200, view.papers.length)}`}
                    </h2>
                    {view.cited.length === 0 ? (
                      <p className="locus-meta mt-4 border-t border-rule pt-4 text-muted">% nothing here has been cited yet.</p>
                    ) : (
                      <ol className="mt-4 border-b border-rule">
                        {view.cited.map(({ p, times }) => (
                          <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 border-t border-rule py-4" onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)}>
                            <div className="min-w-0">
                              {sample ? (
                                <span className={`${TITLE} hover:no-underline`}>
                                  <MathText inline text={p.title || "Untitled"} />
                                </span>
                              ) : (
                                <Link href={`/p/${p.slug}`} className={TITLE}>
                                  <MathText inline text={p.title || "Untitled"} />
                                </Link>
                              )}
                              <p className="locus-meta mt-1 text-muted">
                                {p.authorName} · cited {times.toLocaleString()} {times === 1 ? "time" : "times"}
                              </p>
                            </div>
                            <DotCount n={times} label="citation" color={fieldMark(field)} max={COUNTED} cols={10} dot={5} gap={3} className="[&]:text-[22px]" />
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>

                  <section aria-labelledby="people-head" className="col-span-12 lg:col-span-6">
                    <h2 id="people-head" className={HEAD}>
                      people{!view.whole && ` · who wrote the newest ${view.papers.length}`}
                    </h2>
                    <ul className="mt-4 border-b border-rule">
                      {view.people.map(([id, who]) => {
                        const inside = (
                          <>
                            <CrestMark seed={id} size={24} />
                            <span className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-[-0.02em] text-paper">{who.name}</span>
                            <DotCount n={who.papers} label="paper" max={12} cols={12} dot={5} gap={3} className="[&]:text-[15px]" />
                          </>
                        );
                        return (
                          <li key={id} className="border-t border-rule">
                            {sample ? (
                              <span className="flex min-h-12 items-center gap-3">{inside}</span>
                            ) : (
                              <Link href={`/u/${id}`} className="flex min-h-12 items-center gap-3">
                                {inside}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>

                  {FEATURES.problems && (
                    <section aria-labelledby="problems-head" className="col-span-12 lg:col-span-6">
                      <h2 id="problems-head" className={HEAD}>
                        open problems
                      </h2>
                      {view.problems.length === 0 ? (
                        <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-5 border-t border-rule pt-4 text-muted">
                          % none posed yet.
                          <Link href="/problems" className="locus-arrow text-paper">
                            pose one <span className="locus-arr">→</span>
                          </Link>
                        </p>
                      ) : (
                        <ol className="mt-4 border-b border-rule">
                          {view.problems.slice(0, 8).map((p) => (
                            <li key={p.no} className="border-t border-rule py-4">
                              <Link href={`/problems#problem-${p.no}`} className="group block">
                                <span className="locus-meta text-muted">
                                  problem {p.no} · {p.status}
                                </span>
                                <span className="mt-1 line-clamp-3 block text-[17px] leading-snug text-paper underline-offset-4 group-hover:underline">
                                  <MathText inline text={p.idea.body} />
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  )}

                  {FEATURES.journals && (
                    <section aria-labelledby="journals-head" className="col-span-12 lg:col-span-6">
                      <h2 id="journals-head" className={HEAD}>
                        journals
                      </h2>
                      {view.journals.length === 0 ? (
                        <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-5 border-t border-rule pt-4 text-muted">
                          % none yet.
                          <Link href="/journals" className="locus-arrow text-paper">
                            found one <span className="locus-arr">→</span>
                          </Link>
                        </p>
                      ) : (
                        <ul className="mt-4 border-b border-rule">
                          {view.journals.slice(0, 8).map((j) => (
                            <li key={j.id} className="flex min-h-12 items-baseline justify-between gap-4 border-t border-rule py-3">
                              <Link href={`/j/${j.slug}`} className={`min-w-0 truncate ${TITLE}`}>
                                {j.name}
                              </Link>
                              <Link href={`/u/${j.editorId}`} className="locus-meta shrink-0 text-muted underline-offset-4 hover:text-paper hover:underline">
                                ed. {j.editorName}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                </div>
              )}
            </>
          )}

          {/* every field: the portal's way on */}
          <nav aria-label="Every field" className="mt-[72px] border-y border-rule lg:mt-[104px]">
            <div className="locus-filter">
              {FIELDS.map((f) => (
                <Link key={f} href={`/f/${fieldSlug(f)}`} aria-current={f === field ? "page" : undefined}>
                  <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full" style={{ background: fieldMark(f) }} />
                  {f.toLowerCase()}
                </Link>
              ))}
            </div>
          </nav>
        </section>
      </main>
    </>
  );
}

export default function FieldPage({ data }: { data: LocusData | null | undefined }) {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader active="paper" />
          <main className="flex-1 bg-ink text-paper">
            <Rose size="page" className="mt-24" />
          </main>
        </>
      }
    >
      <Content data={data} />
    </Suspense>
  );
}
