"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { seminarTime } from "@/components/SeminarBar";
import { HINT } from "@/components/panelUi";
import { getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { isLive, isOver, listSeminars, type Seminar } from "@/lib/social/seminar";

// \seminars: what's on. A seminar is a talk on a paper at a set time: the host presents it, everyone in the
// room sees the host's page and laser, and questions queue up to be voted on. Any paper can have one: it's
// announced from the paper's own page.

const clock = () => Date.now();

function Row({ s, paper, now }: { s: Seminar; paper: PublicationSummary | undefined; now: number }) {
  const live = isLive(s, now);
  const over = isOver(s, now);
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4">
      <span className={`w-44 shrink-0 font-mono text-[12.5px] ${live ? "text-accent" : "text-muted"}`}>
        {live && <span className="mr-2 inline-block h-1.5 w-1.5 motion-safe:animate-pulse rounded-full bg-error align-middle" />}
        {live ? "on now" : seminarTime(s.startsAt)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[20px] leading-snug text-paper">{s.title || (paper ? <MathText inline text={paper.title || "Untitled"} /> : "A seminar")}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 font-mono text-[12px] text-muted">
          <CrestMark seed={s.hostId} size={18} />
          {s.hostName} · {s.minutes} min
          {paper && s.title && (
            <>
              {" "}
              · on{" "}
              <Link href={`/p/${paper.slug}`} className="text-soft underline-offset-4 hover:text-paper hover:underline">
                <MathText inline text={paper.title || "Untitled"} />
              </Link>
            </>
          )}
        </span>
      </span>
      {paper && !over && (
        <Link href={`/p/${paper.slug}?seminar=${s.id}`} className={`border px-3 py-1.5 font-mono text-[12.5px] lowercase transition-colors ${live ? "border-accent bg-accent text-ink hover:bg-transparent hover:text-accent" : "border-rule text-soft hover:border-accent hover:text-accent"}`}>
          {live ? "join →" : "the room"}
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
  const coming = (list ?? []).filter((s) => !isOver(s, now));
  const held = (list ?? []).filter((s) => isOver(s, now)).reverse();

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />
      <section className="mx-auto max-w-[1000px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[13px] text-muted">{"\\seminars"}</p>
        <h1 className="mt-5 text-6xl leading-none md:text-8xl">Seminars.</h1>
        <p className="mt-6 max-w-xl text-[19px] leading-8 text-soft">A talk on a paper, at a set time. The host presents; everyone in the room sees the host&apos;s page and laser, and questions queue up for the room to vote on.</p>
        <p className={`mt-4 ${HINT}`}>% to hold one: open any paper (yours or not: a journal club counts) and press &quot;+ hold a seminar on this paper&quot;.</p>
        {list === undefined && !failed && <Waiting className="mt-10">% fetching the seminars…</Waiting>}
        {failed && <LoadError what="the seminars" onRetry={retry} className="mt-10" />}
        {list === null && !failed && <p className={`mt-8 ${HINT}`}>% not open yet.</p>}
        {list && (
          <>
            <h2 className="mt-12 font-mono text-[13px] text-muted">{"\\upcoming"}</h2>
            {coming.length === 0 ? <p className="mt-3 text-[18px] text-soft">Nothing announced. The room is free.</p> : <ol className="mt-1 divide-y divide-rule border-y border-rule">{coming.map((s) => <Row key={s.id} s={s} paper={papers[s.paperId]} now={now} />)}</ol>}
            {held.length > 0 && (
              <>
                <h2 className="mt-12 font-mono text-[13px] text-muted">{"\\held"}</h2>
                <ol className="mt-1 divide-y divide-rule border-y border-rule opacity-75">{held.slice(0, 20).map((s) => <Row key={s.id} s={s} paper={papers[s.paperId]} now={now} />)}</ol>
              </>
            )}
          </>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}
