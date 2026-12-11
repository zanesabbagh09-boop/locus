"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import MiniLocus from "@/components/MiniLocus";
import { HINT } from "@/components/panelUi";
import { FIELDS, fieldColor, fieldFromSlug, fieldSlug } from "@/lib/fields";
import { PLACES } from "@/lib/locus/build";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { PROBLEM_COLORS } from "@/lib/social/problems";
import { hueVar } from "@/lib/locus/dayColor";
import { FEATURES } from "@/lib/features";

// A field's own page (/f/mathematics): its petal on the plant of everything, lit; what's been published in
// it (the most upvoted, the newest); its open problems; its journals and who edits them; who writes in it.

const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
const H2 = "font-mono text-[13px] text-muted";

function Content() {
  const { field: slug } = useParams<{ field: string }>();
  const field = fieldFromSlug(slug);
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
  const view = useMemo(() => {
    if (!data || !field) return null;
    const known = FIELDS as readonly string[];
    const papers = data.papers.filter((p) => (known.includes(p.field) ? p.field === field : field === "Other"));
    const votes = (id: string) => data.votes[`paper:${id}`] ?? 0;
    const ideaOf = new Map(data.ideas.map((i) => [i.id, i]));
    const by = new Map<string, { name: string; papers: number }>();
    for (const p of papers) by.set(p.authorId, { name: p.authorName, papers: (by.get(p.authorId)?.papers ?? 0) + 1 });
    return {
      papers,
      votes,
      top: [...papers]
        .filter((p) => votes(p.id) > 0)
        .sort((a, b) => votes(b.id) - votes(a.id) || b.publishedAt - a.publishedAt)
        .slice(0, 5),
      newest: [...papers].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 6),
      ideas: data.ideas.filter((i) => i.field === field).length,
      theorems: papers.reduce((n, p) => n + p.fragments.filter((f) => f.kind === "theorem").length, 0),
      problems: data.problems.flatMap((p) => {
        const idea = ideaOf.get(p.ideaId);
        return idea && idea.field === field ? [{ ...p, idea }] : [];
      }),
      journals: data.journals.filter((j) => j.field === field),
      people: [...by.entries()].sort((a, b) => b[1].papers - a[1].papers).slice(0, 10),
    };
  }, [data, field]);
  // The view of the plant: turned in toward this field's petal.
  const pose = useMemo(() => {
    const phi = (Math.max(0, FIELDS.indexOf((field ?? "Other") as (typeof FIELDS)[number])) / FIELDS.length) * Math.PI * 2 - Math.PI / 2;
    return { n: 1, target: [PLACES.heart[0] + Math.cos(phi) * 0.7, PLACES.heart[1] + 0.4, PLACES.heart[2] + Math.sin(phi) * 0.7] as [number, number, number], dist: 4.7, pitch: 0.3 };
  }, [field]);

  if (!field)
    return (
      <main className="min-h-screen bg-ink text-paper">
        <SiteHeader active="paper" />
        <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
          <p className={H2}>{"\\field"}</p>
          <h1 className="mt-5 text-5xl leading-none">no such field.</h1>
          <p className="mt-6 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[13px]">
            {FIELDS.map((f) => (
              <Link key={f} href={`/f/${fieldSlug(f)}`} className="underline-offset-4 hover:underline" style={{ color: fieldColor(f) }}>
                {f.toLowerCase()}
              </Link>
            ))}
          </p>
        </section>
        <SiteFooter />
      </main>
    );
  const color = fieldColor(field);
  const open = view?.problems.filter((p) => p.status === "open") ?? [];
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="paper" />
      {/* its petal, lit, on the plant of everything */}
      <div className="relative border-b border-rule bg-ink">
        <MiniLocus key={attempt} field={field} mode="embed" detail={0.5} speed={0.5} pose={pose} waiting="% lighting the field…" className="h-[300px] w-full sm:h-[360px]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto max-w-[1080px] px-6 pt-8 lg:px-12">
          <p className="font-mono text-[13px] text-soft">{"\\field"}</p>
          <h1 className="mt-3 text-5xl leading-none md:text-7xl" style={{ color: fieldColor(field) }}>
            {field}.
          </h1>
        </div>
        <p className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-[1080px] items-end justify-between gap-4 px-6 pb-3 font-mono text-[11.5px] text-soft lg:px-12">
          <span>% its petal on the plant of everything. drag to turn it.</span>
          <Link href={`/locus?field=${slug}`} className="pointer-events-auto shrink-0 text-accent underline-offset-4 hover:underline">
            see it on \locus →
          </Link>
        </p>
      </div>
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-10 lg:px-12">
        {data === undefined && <Waiting>% lighting the field…</Waiting>}
        {data === null && <LoadError what="this field" onRetry={retry} />}
        {view && (
          <>
            <dl className={`grid grid-cols-2 gap-px border border-rule bg-rule ${FEATURES.problems && FEATURES.journals ? "sm:grid-cols-5" : FEATURES.problems || FEATURES.journals ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
              {(
                [
                  [view.papers.length, view.papers.length === 1 ? "paper" : "papers"],
                  [view.theorems, view.theorems === 1 ? "theorem" : "theorems"],
                  [view.ideas, view.ideas === 1 ? "idea" : "ideas"],
                  FEATURES.problems && [open.length, open.length === 1 ? "open problem" : "open problems"],
                  FEATURES.journals && [view.journals.length, view.journals.length === 1 ? "journal" : "journals"],
                ].filter(Boolean) as [number, string][]
              ).map(([n, label]) => (
                <div key={label} className="bg-ink px-4 py-3.5">
                  <dd className="text-[28px] leading-none text-paper">{n}</dd>
                  <dt className="mt-1.5 font-mono text-[12px] text-muted">{label}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[13px]">
              <a href={`/feed/${slug}`} className="text-accent underline-offset-4 hover:underline" title="New papers in this field, as a feed for any reader">
                \feed
              </a>
              <Link href="/publish" className="text-accent underline-offset-4 hover:underline">
                share an idea in it →
              </Link>
            </p>

            <div className="mt-12 grid gap-x-14 gap-y-12 lg:grid-cols-2">
              {[
                { key: "top", head: "\\mostupvoted", list: view.top, none: "nothing in this field has been upvoted yet." },
                { key: "new", head: "\\newest", list: view.newest, none: "nothing has been published in this field yet. the first paper opens its petal." },
              ].map((block) => (
                <section key={block.key} aria-label={block.head.slice(1)}>
                  <h2 className={H2}>{block.head}</h2>
                  {block.list.length === 0 ? (
                    <p className={`mt-3 ${HINT}`}>% {block.none}</p>
                  ) : (
                    <ol className="mt-3 flex flex-col divide-y divide-rule border-y border-rule">
                      {block.list.map((p) => (
                        <li key={p.id} className="py-3">
                          <Link href={`/p/${p.slug}`} className="text-[19px] leading-snug text-paper underline-offset-4 hover:underline">
                            <MathText inline text={p.title || "Untitled"} />
                          </Link>
                          <p className="mt-1 font-mono text-[12px] text-muted">
                            <Link href={`/u/${p.authorId}`} className="underline-offset-4 hover:text-paper hover:underline">
                              {p.authorName}
                            </Link>{" "}
                            · {day(p.publishedAt)}
                            {view.votes(p.id) > 0 && ` · ${view.votes(p.id)} ${view.votes(p.id) === 1 ? "upvote" : "upvotes"}`}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              ))}

              {FEATURES.problems && (
              <section aria-label="problems">
                <h2 className={H2}>{"\\problems"}</h2>
                {view.problems.length === 0 ? (
                  <p className={`mt-3 ${HINT}`}>
                    % no problems posed in this field yet.{" "}
                    <Link href="/problems" className="text-accent underline-offset-4 hover:underline">
                      pose one →
                    </Link>
                  </p>
                ) : (
                  <ol className="mt-3 flex flex-col divide-y divide-rule border-y border-rule">
                    {view.problems.slice(0, 8).map((p) => (
                      <li key={p.no} className="py-3">
                        <Link href={`/problems#problem-${p.no}`} className="group block">
                          <span className="font-mono text-[12px]" style={{ color: hueVar(PROBLEM_COLORS[p.status]) }}>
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

              <section aria-label={FEATURES.journals ? "journals and people" : "people"}>
                {FEATURES.journals && (
                  <>
                <h2 className={H2}>{"\\journals"}</h2>
                {view.journals.length === 0 ? (
                  <p className={`mt-3 ${HINT}`}>
                    % no journal covers this field yet.{" "}
                    <Link href="/journals" className="text-accent underline-offset-4 hover:underline">
                      found one →
                    </Link>
                  </p>
                ) : (
                  <ul className="mt-3 flex flex-col divide-y divide-rule border-y border-rule">
                    {view.journals.map((j) => (
                      <li key={j.id} className="flex items-baseline justify-between gap-4 py-3">
                        <Link href={`/j/${j.slug}`} className="min-w-0 truncate text-[19px] italic text-paper underline-offset-4 hover:underline">
                          {j.name}
                        </Link>
                        <Link href={`/u/${j.editorId}`} className="shrink-0 font-mono text-[12px] text-muted underline-offset-4 hover:text-paper hover:underline">
                          ed. {j.editorName}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                  </>
                )}
                <h2 className={`${FEATURES.journals ? "mt-9 " : ""}${H2}`}>{"\\people"}</h2>
                {view.people.length === 0 ? (
                  <p className={`mt-3 ${HINT}`}>% nobody has published in this field yet.</p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
                    {view.people.map(([id, who]) => (
                      <li key={id}>
                        <Link href={`/u/${id}`} className="group flex items-center gap-2 text-[16px] text-soft transition-colors hover:text-paper">
                          <CrestMark seed={id} size={24} />
                          <span className="underline-offset-4 group-hover:underline">{who.name}</span>
                          <span className="font-mono text-[11.5px] text-muted">{who.papers}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
        <nav aria-label="Every field" className="mt-16 flex flex-wrap gap-x-5 gap-y-2 border-t border-rule pt-5 font-mono text-[13px]">
          {FIELDS.map((f) => (
            <Link key={f} href={`/f/${fieldSlug(f)}`} aria-current={f === field ? "page" : undefined} className={`flex items-center gap-2 underline-offset-4 hover:underline ${f === field ? "text-paper" : "text-muted hover:text-paper"}`}>
              <span className="h-2 w-2 rounded-full" style={{ background: f === field ? color : fieldColor(f) }} />
              {f.toLowerCase()}
            </Link>
          ))}
        </nav>
      </section>
      <SiteFooter />
    </main>
  );
}

export default function FieldPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-ink" />}>
      <Content />
    </Suspense>
  );
}
