"use client";

import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import FilterRow from "@/components/FilterRow";
import SiteHeader from "@/components/SiteHeader";
import ListRow, { Fact, ListBar, Pick, Save } from "@/components/calm/ListRow";
import TexPreview from "@/components/TexPreview";
import { firstLine } from "@/components/calm/CalmRow";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import DotCount from "@/components/dots/DotCount";
import type { FieldPoint } from "@/components/dots/Field";
import type { Room } from "@/lib/dots/fieldModel";
import { FIELD_SAYS, FIELDS, fieldColor, fieldFromSlug, fieldMark, fieldSlug } from "@/lib/fields";
import type { LocusData } from "@/lib/locus/data";
import type { PublicationSummary } from "@/lib/publications";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { FEATURES } from "@/lib/features";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleField } from "@/lib/dots/demo";
import { hiddenBy, useMuted } from "@/lib/settings/useMuted";
import { shortCount } from "@/lib/count";
import { texToPlain } from "@/lib/tex/plain";
import Rose from "@/components/Rose";
import { DAY, dayKey, monthHere, monthKeyHere, monthYear } from "@/lib/date";
import { useNow } from "@/components/When";
import { searchHref } from "@/lib/searchResults";

// A field's own page (/f/mathematics): its slice of the cloud in a low band under its name (every paper here a dot, its
// ideas smaller ones), and one list at a time: its papers by month, the most upvoted, the most cited, its ideas, who
// writes in it, and its open problems and journals when those are on. Every other field is at the foot.
//
// Scale: the page holds the field's newest few pages of papers and ideas (lib/locus/server.ts) and counts the rest
// (head requests). The cloud is given at most CLOUD papers; "newest" shows a few rows at a time and reaches every
// paper the cloud draws; the other lists are ten rows. ?demo=N (development) is a made-up field of N papers.

const Field = dynamic(() => import("@/components/dots/Field"), { ssr: false });
const CLOUD = 240; // papers the cloud is given, at most
const ROWS = 10; // rows a list shows
const LISTED = 15; // rows of the listing, and how many more a press adds
const BAND = { keepOut: [0.22, 0.45, 0.78, 1] as [number, number, number, number], room: [0.03, 0.12, 0.97, 0.9] as Room }; // (as on Discover: the name is in the middle, low)

// The list shown and its month are in the address (?show=ideas, ?month=2026-11), so coming back from a paper finds the
// same list, and it can be shared.
const MOVED = "locus:field-list";
const asks = (name: string) => () => new URLSearchParams(window.location.search).get(name);
const [monthAsked, showAsked] = [asks("month"), asks("show")];
const onMoved = (changed: () => void) => {
  window.addEventListener(MOVED, changed);
  window.addEventListener("popstate", changed);
  return () => (window.removeEventListener(MOVED, changed), window.removeEventListener("popstate", changed));
};
function ask(name: "month" | "show", value: string) {
  const at = new URL(window.location.href);
  if (value) at.searchParams.set(name, value);
  else at.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", at);
  window.dispatchEvent(new Event(MOVED));
}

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
  const show = useSyncExternalStore(onMoved, showAsked, () => null) ?? "";
  const month = useSyncExternalStore(onMoved, monthAsked, () => null); // the listing's month ("2026-12"), "week", or null: the newest there is
  const [shown, setShown] = useState(LISTED); // rows of the listing on screen

  const { muted } = useMuted();
  const view = useMemo(() => {
    if (!field || (!data && !made)) return null;
    const known = FIELDS as readonly string[];
    const hidden = hiddenBy(muted); // (nothing by people you muted or blocked, or with your muted words)
    const papers = made ? made.papers : data!.papers.filter((p) => !hidden.person(p.authorId) && !hidden.words(`${p.title} ${p.abstract ?? ""}`) && (known.includes(p.field) ? p.field === field : field === "Other"));
    const ideas = made ? made.ideas : data!.ideas.filter((i) => i.field === field && !hidden.person(i.authorId) && !hidden.words(i.body));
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
  }, [data, field, made, muted]);

  // The listing: this week's papers when there are any, and each month that has some, newest first, with its count.
  const now = data?.readAt ?? view?.papers[0]?.publishedAt ?? 0; // (when the server read it, so its page and this browser agree on "this week")
  const local = useNow() !== null; // (months in the reader's time, as the rows' dates are, once it's their browser drawing)
  const listing = useMemo(() => {
    const papers = view?.papers ?? [];
    const week = papers.filter((p) => now - p.publishedAt < 7 * DAY);
    const months = new Map<string, PublicationSummary[]>();
    for (const p of papers) {
      const key = local ? monthKeyHere(p.publishedAt) : dayKey(p.publishedAt).slice(0, 7);
      months.set(key, [...(months.get(key) ?? []), p]);
    }
    const periods = [...(week.length ? [{ key: "week", name: "this week", papers: week }] : []), ...[...months].map(([key, list]) => ({ key, name: (local ? monthHere : monthYear)(list[0].publishedAt), papers: list }))];
    const at = periods.find((x) => x.key === month) ?? periods[0];
    return { key: at?.key, papers: at?.papers ?? [], periods: periods.map(({ key, name, papers: list }) => ({ key, name, count: list.length })) };
  }, [view, month, now, local]);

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
        <main className="calm-page flex-1 bg-ink text-paper">
          <section className="locus-wrap locus-section">
            <h1 className="locus-head">no such field.</h1>
            <nav aria-label="Every field" className="mt-8 border-y border-rule">
              <FilterRow>
                {FIELDS.map((f) => (
                  <Link key={f} href={`/f/${fieldSlug(f)}`}>
                    <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full" style={{ background: fieldMark(f) }} />
                    {f.toLowerCase()}
                  </Link>
                ))}
              </FilterRow>
            </nav>
          </section>
        </main>
      </>
    );

  const color = fieldColor(field);
  const waiting = data === undefined && !sample;
  const n = (count: number, one: string, many = `${one}s`) => `${shortCount(count)} ${count === 1 ? one : many}`;
  const row = (p: PublicationSummary, note?: string) => {
    const line = p.abstract || p.excerpt;
    return (
      <ListRow key={p.id} kind="paper" id={p.id} href={sample ? undefined : `/p/${p.slug}`} title={p.title} by={{ id: p.authorId, name: p.authorName }} at={p.publishedAt} line={line && <TexPreview text={firstLine(line)} />} picture={p} onHot={(on) => setHot(on ? p.id : null)}>
        {note && <Fact>{note}</Fact>}
        <Save kind="paper" id={p.id} />
      </ListRow>
    );
  };
  const upvoted = (p: PublicationSummary) => (view && view.upvotes(p.id) > 0 ? n(view.upvotes(p.id), "upvote") : undefined);
  const lists = [
    { key: "", name: "newest" },
    { key: "top", name: "most upvoted" },
    { key: "cited", name: "most cited" },
    { key: "ideas", name: "ideas" },
    { key: "people", name: "people" },
    ...(FEATURES.problems ? [{ key: "problems", name: "open problems" }] : []),
    ...(FEATURES.journals ? [{ key: "journals", name: "journals" }] : []),
  ];
  const list = lists.some((l) => l.key === show) ? show : "";
  const only = view && !view.whole && ["top", "cited", "people"].includes(list) ? `% of the newest ${view.papers.length} papers` : null; // (the rest is counted, not held)
  const nothing = (words: string, href?: string, action?: string) => (
    <p className="calm-sum flex flex-wrap items-center gap-x-5 gap-y-2 py-8">
      {words}
      {href && (
        <Link href={href} className="text-paper underline underline-offset-4">
          {action}
        </Link>
      )}
    </p>
  );

  return (
    <>
      <SiteHeader active="paper" />
      <main className="calm-page min-h-dvh flex-1 bg-ink text-paper">
        {/* the field's name, over its slice of the cloud (the band is as tall with nothing in it, so nothing moves) */}
        <section aria-label={`${field}: the field`} className="calm-cloud h-[196px] sm:h-[224px]">
          {points.length > 0 && (
            <div className="locus-cloud-field">
              <Field
                points={points}
                hot={hot}
                onHot={setHot}
                onOpen={(id) => {
                  const href = points.find((t) => t.id === id)?.href;
                  if (href && !sample) router.push(href);
                }}
                keepOut={BAND.keepOut}
                room={BAND.room}
                roomNarrow={BAND.room}
                label={`A cloud of ${field}: ${Math.min(CLOUD, view?.papers.length ?? 0)} of its papers and ${Math.min(80, view?.ideas.length ?? 0)} of its ideas, each one a dot. The papers are also in the list below.`}
                className="h-full"
              />
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0">
            <div className="locus-wrap pb-3">
              <h1 className="calm-h1" style={{ color }}>
                {field.toLowerCase()}
              </h1>
            </div>
          </div>
        </section>

        <section className="locus-wrap pb-24">
          <p className="calm-sum">{FIELD_SAYS[field]}</p>
          <p className="calm-small mt-2 min-h-[1lh]" role="status">
            {view && [n(view.papersCount, "paper"), n(view.ideasCount, "idea"), view.theorems && n(view.theorems, "theorem"), view.peopleCount && n(view.peopleCount, "person", "people")].filter(Boolean).join(", ")}
            {sample && " (sample)"}
          </p>
          <p className="calm-acts mt-1">
            <Link href={`/publish?field=${slug}#idea`} className="calm-act text-paper underline decoration-rule-strong underline-offset-4">
              share an idea
            </Link>
            <Link href={`/?field=${slug}`} className="calm-act font-mono" title="Its papers and ideas, in the feed">
              {"\\discover"}
            </Link>
            <a href={`/feed/${slug}`} className="calm-act font-mono" title="New papers in this field, as a feed for any reader">
              {"\\feed"}
            </a>
          </p>

          {waiting && <Waiting className="mt-12 min-h-[70vh]">% lighting the field…</Waiting>}
          {data === null && !sample && <LoadError what="this field" onRetry={retry} className="mt-12" />}
          {view && (
            <>
              <div className="mt-3">
                <ListBar label="What to list" tabs={lists} chosen={list} onPick={(key) => ask("show", key)}>
                  {list === "" && listing.periods.length > 0 && (
                    <Pick label="When" value={listing.key ?? ""} onPick={(key) => (ask("month", key), setShown(LISTED))} options={listing.periods.map((x) => [x.key, `${x.name} (${x.count})`] as const)} />
                  )}
                </ListBar>
              </div>
              {only && <p className="calm-small mt-4">{only}</p>}

              {list === "" &&
                (view.papers.length === 0 ? (
                  nothing(`no papers in ${field.toLowerCase()} yet.`, "/create", "write the first")
                ) : (
                  <>
                    <ol>{listing.papers.slice(0, shown).map((p) => row(p, upvoted(p)))}</ol>
                    <p className="calm-acts">
                      {shown < listing.papers.length && (
                        <>
                          <button type="button" onClick={() => setShown(shown + LISTED)} className="calm-act text-paper underline underline-offset-4">
                            {Math.min(LISTED, listing.papers.length - shown)} more
                          </button>
                          <Fact>
                            {shown} of {listing.papers.length.toLocaleString()}
                          </Fact>
                        </>
                      )}
                      {!view.whole && !sample && (
                        <Link href={searchHref({ field: slug, kind: "papers", sort: "newest", to: dayKey(view.papers.at(-1)!.publishedAt) })} className="calm-act underline underline-offset-4">
                          older papers
                        </Link>
                      )}
                    </p>
                  </>
                ))}
              {list === "top" && (view.top.length === 0 ? nothing("nothing upvoted yet.") : <ol>{view.top.map((p) => row(p, upvoted(p)))}</ol>)}
              {list === "cited" && (view.cited.length === 0 ? nothing("nothing here has been cited yet.") : <ol>{view.cited.map(({ p, times }) => row(p, `cited by ${times.toLocaleString()}`))}</ol>)}
              {list === "ideas" &&
                (view.ideas.length === 0 ? (
                  nothing(`no ideas in ${field.toLowerCase()} yet.`, `/publish?field=${slug}#idea`, "share one")
                ) : (
                  <>
                    <ol>
                      {view.ideas.slice(0, ROWS).map((i) => (
                        <ListRow key={i.id} kind="idea" id={i.id} href={sample ? undefined : `/#post-${i.id}`} title={i.body} by={{ id: i.authorId, name: i.authorName }} at={i.createdAt} onHot={(on) => setHot(on ? i.id : null)}>
                          <Save kind="idea" id={i.id} />
                        </ListRow>
                      ))}
                    </ol>
                    {view.ideasCount > ROWS && !sample && (
                      <Link href={searchHref({ field: slug, kind: "ideas", sort: "newest" })} className="calm-act text-paper underline underline-offset-4">
                        all {view.ideasCount.toLocaleString()}
                      </Link>
                    )}
                  </>
                ))}
              {list === "people" && (
                <ul className="py-3">
                  {view.people.map(([id, who]) => {
                    const inside = (
                      <>
                        <CrestMark seed={id} size={32} />
                        <span className="min-w-0 flex-1 truncate text-[18px] font-bold tracking-[-0.02em] text-paper">{who.name}</span>
                        <DotCount n={who.papers} label="paper" color={fieldMark(field)} max={12} cols={12} dot={5} gap={3} className="[&]:text-[15px]" />
                      </>
                    );
                    return <li key={id}>{sample ? <span className="flex min-h-14 items-center gap-3">{inside}</span> : <Link href={`/u/${id}`} className="flex min-h-14 items-center gap-3 underline-offset-4 hover:underline">{inside}</Link>}</li>;
                  })}
                </ul>
              )}
              {list === "problems" &&
                (view.problems.length === 0 ? (
                  nothing("none posed yet.", "/problems", "pose one")
                ) : (
                  <ol className="py-3">
                    {view.problems.slice(0, ROWS).map((p) => (
                      <li key={p.no} className="py-3">
                        <Link href={`/problems#problem-${p.no}`} className="group block">
                          <span className="calm-small">
                            problem {p.no}, {p.status}
                          </span>
                          <span className="mt-1 line-clamp-3 block text-[18px] leading-[1.45] text-paper underline-offset-4 group-hover:underline">
                            <MathText inline text={p.idea.body} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                ))}
              {list === "journals" &&
                (view.journals.length === 0 ? (
                  nothing("none yet.", "/journals", "found one")
                ) : (
                  <ul className="py-3">
                    {view.journals.slice(0, ROWS).map((j) => (
                      <li key={j.id} className="flex min-h-14 flex-wrap items-baseline justify-between gap-x-4 py-3">
                        <Link href={`/j/${j.slug}`} className="calm-row-title underline-offset-4 hover:underline">
                          {j.name}
                        </Link>
                        <Link href={`/u/${j.editorId}`} className="calm-small underline-offset-4 hover:text-paper hover:underline">
                          edited by {j.editorName}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ))}
            </>
          )}

          {/* every field: the way on */}
          <nav aria-label="Every field" className="mt-16 flex flex-wrap gap-x-6 border-t border-rule pt-5">
            {FIELDS.map((f) => (
              <Link key={f} href={`/f/${fieldSlug(f)}`} aria-current={f === field ? "page" : undefined} className={`calm-act ${f === field ? "text-paper" : ""}`}>
                <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full" style={{ background: fieldMark(f) }} />
                {f.toLowerCase()}
              </Link>
            ))}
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
