"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { seminarTime } from "@/components/SeminarBar";
import DotFrame from "@/components/dots/DotFrame";
import DotTimeline from "@/components/dots/DotTimeline";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleSeminars } from "@/lib/dots/demo";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { isLive, isOver, listSeminars, type Seminar } from "@/lib/social/seminar";

// \seminars: what's on. A seminar is a talk on a paper at a set time: the host presents it, everyone in the
// room sees the host's page and laser, and questions queue up to be voted on. Any paper can have one: it's
// announced from the paper's own page.
// Its picture is the next two weeks: a row a field, a dot a talk, where today is the left edge.
//
// Scale: at most 200 seminars are read (lib/social/seminar.ts), the timeline draws the next DRAWN of them, and the
// lists show PAGE at a time. ?demo=N (development) is N made-up seminars.

const PAGE = 10; // talks shown, and how many more a press adds
const DRAWN = 120; // talks drawn on the timeline
const DAY = 86_400_000;
const clock = () => Date.now();

function Row({ s, paper, now, sample }: { s: Seminar; paper: PublicationSummary | undefined; now: number; sample: boolean }) {
  const live = isLive(s, now);
  const over = isOver(s, now);
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule py-5">
      <span className={`locus-meta w-44 shrink-0 ${live ? "text-paper" : "text-muted"}`}>
        {live && <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-paper align-middle motion-safe:animate-pulse" />}
        {live ? "live now" : seminarTime(s.startsAt)}
      </span>
      <span className="min-w-0 flex-1 basis-[16rem]">
        <span className="block text-[20px] font-bold leading-[1.2] tracking-[-0.02em] text-paper">{s.title || (paper ? <MathText inline text={paper.title || "Untitled"} /> : "A seminar")}</span>
        <span className="locus-meta mt-1.5 flex flex-wrap items-center gap-x-2 text-muted">
          <CrestMark seed={s.hostId} size={18} />
          {s.hostName} · {s.minutes} min
          {paper && <span style={{ color: fieldColor(paper.field) }}>· {paper.field.toLowerCase()}</span>}
          {paper && s.title && !sample && (
            <>
              · on{" "}
              <Link href={`/p/${paper.slug}`} className="text-soft underline-offset-4 hover:text-paper hover:underline">
                <MathText inline text={paper.title || "Untitled"} />
              </Link>
            </>
          )}
        </span>
      </span>
      {paper && !over && !sample && (
        <Link href={`/p/${paper.slug}?seminar=${s.id}`} className={`locus-control ${live ? "locus-primary" : ""}`}>
          {live ? "join" : "the room"}
        </Link>
      )}
    </li>
  );
}

export default function SeminarsPage() {
  const [list, setList] = useState<Seminar[] | null | undefined>(undefined); // undefined: loading. null: the table isn't there yet
  const [papers, setPapers] = useState<Record<string, PublicationSummary>>({});
  const [now, setNow] = useState(0);
  const [failed, setFailed] = useState(false); // they couldn't be read (not the same as not set up)
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read them again
  const [shown, setShown] = useState(PAGE);
  const asked = useDemo(); // ?demo=N: N made-up seminars (null: the real ones)
  const [made, setMade] = useState<(SampleSeminars & { now: number }) | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null)
      import("@/lib/dots/demo")
        .then((m) => {
          const at = clock();
          setMade({ ...m.sampleSeminars(asked, at, DRAWN), now: at });
        })
        .catch(() => {});
  }, [asked]);
  const retry = () => {
    setFailed(false);
    setList(undefined);
    setAttempt((a) => a + 1);
  };
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const all = await listSeminars();
      if (cancelled) return;
      setNow(clock());
      setList(all);
      const ids = [...new Set((all ?? []).map((s) => s.paperId))];
      const found = ids.length ? await getPublicationsByIds(ids).catch(() => []) : [];
      if (!cancelled) setPapers(Object.fromEntries(found.map((p) => [p.id, p])));
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  const sample = made !== null;
  const at = made ? made.now : now;
  const every: Seminar[] | null = made ? made.list : (list ?? null);
  const known = made ? made.papers : papers;
  const coming = (every ?? []).filter((s) => !isOver(s, at));
  const held = (every ?? []).filter((s) => isOver(s, at)).reverse();
  const count = made ? made.count : coming.length;

  // the next two weeks: a row for each field with a talk in it, a dot a talk
  const to = at + 14 * DAY;
  const soon = coming.filter((s) => s.startsAt <= to && known[s.paperId]).slice(0, DRAWN);
  const rows = FIELDS.filter((f) => soon.some((s) => known[s.paperId].field === f)).map((f) => ({ key: f, label: f.toLowerCase(), color: fieldMark(f), text: fieldColor(f) }));
  const items = soon.map((s) => ({ id: s.id, row: known[s.paperId].field, at: Math.max(at, s.startsAt), title: `${s.title || known[s.paperId].title || "A seminar"}, ${seminarTime(s.startsAt)}`, href: sample ? undefined : `/p/${known[s.paperId].slug}?seminar=${s.id}` }));
  const dayName = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
  const ticks = [
    { at, label: "today" },
    { at: at + 7 * DAY, label: dayName(at + 7 * DAY) },
    { at: to, label: dayName(to) },
  ];

  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\seminars"}</span>
            {every && ` · ${count.toLocaleString()} coming`}
            {sample && " (sample)"}
          </p>
          <h1 className="locus-head mt-4">seminars.</h1>
          <p className="locus-copy mt-4">a talk on a paper, at a set time.</p>
          {list === undefined && !failed && !sample && <Waiting className="mt-10">% fetching the seminars…</Waiting>}
          {failed && !sample && <LoadError what="the seminars" onRetry={retry} className="mt-10" />}
          {list === null && !failed && !sample && <p className="locus-meta mt-[72px] border-t border-rule pt-6 text-muted">% not open yet.</p>}
          {every && (
            <>
              {items.length > 0 && (
                <div className="mt-12">
                  <DotFrame caption={`the next two weeks · a dot a talk${count > items.length ? ` · the next ${items.length} of ${count.toLocaleString()}` : ""}`}>
                    <div className="px-5 pb-4 pt-12">
                      <DotTimeline rows={rows} items={items} from={at} to={to} ticks={ticks} label={`${items.length} seminars in the next two weeks, by field`} />
                    </div>
                  </DotFrame>
                </div>
              )}
              <h2 className="locus-eyebrow mt-[72px]">
                <span className="normal-case tracking-normal">{"\\upcoming"}</span>
              </h2>
              {coming.length === 0 ? (
                <p className="locus-meta mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
                  % nothing announced. a seminar is announced from a paper&apos;s own page.
                  {!sample && (
                    <Link href="/" className="locus-arrow text-paper">
                      find a paper <span className="locus-arr">→</span>
                    </Link>
                  )}
                </p>
              ) : (
                <>
                  <ol className="mt-3 border-b border-rule">
                    {coming.slice(0, shown).map((s) => (
                      <Row key={s.id} s={s} paper={known[s.paperId]} now={at} sample={sample} />
                    ))}
                  </ol>
                  {Math.min(shown, coming.length) < count && (
                    <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
                      {shown < coming.length && (
                        <button type="button" onClick={() => setShown(shown + PAGE)} className="locus-arrow">
                          {Math.min(PAGE, coming.length - shown)} more <span aria-hidden="true">↓</span>
                        </button>
                      )}
                      <span>
                        % {Math.min(shown, coming.length).toLocaleString()} of {count.toLocaleString()}
                        {shown >= coming.length && ": the soonest"}
                      </span>
                    </p>
                  )}
                </>
              )}
              {held.length > 0 && (
                <>
                  <h2 className="locus-eyebrow mt-[72px]">
                    <span className="normal-case tracking-normal">{"\\held"}</span> · the last month
                  </h2>
                  <ol className="mt-3 border-b border-rule opacity-75">
                    {held.slice(0, PAGE).map((s) => (
                      <Row key={s.id} s={s} paper={known[s.paperId]} now={at} sample={sample} />
                    ))}
                  </ol>
                </>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}
