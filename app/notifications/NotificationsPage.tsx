"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import Avatar from "@/components/Avatar";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { Icon } from "@/components/PostActions";
import DotCount from "@/components/dots/DotCount";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleNotifications } from "@/lib/dots/demo";
import { shortCount } from "@/lib/count";
import { citedHow, loadNotifications, markSeen, seenAt, type Note, type Person } from "@/lib/social/notifications";
import { loadSettings } from "@/lib/settings";
import { loadMuted } from "@/lib/settings/people";
import { ago, DAY } from "@/lib/date";

// Your notifications: what happened to your work. Opening the page marks them read.
// Under the title, the last four weeks drawn a day a column, a dot a thing that happened (the new ones full, the
// ones you've seen dim); then a tab for each kind of thing (comments, replies, upvotes, build-ons, followers) to
// see only that kind, and the list, by when it happened: new since you last looked, today, this week, earlier.
//
// Scale: the page reads your newest LOADED notes and shows PAGE rows at a time. ?demo=N (development) is N made-up
// ones: the counts, a day at a time, and a page of rows.

const LOADED = 60; // how many the page reads (lib/social/notifications.ts: its `limit`)
const PAGE = 20; // rows shown, and how many more a press adds
const TALL = 6; // dots in a day's column, at most

type Kind = "comments" | "replies" | "endorsements" | "buildons" | "followers" | "referees" | "cites";
const KINDS: { key: Kind; label: string; icon: () => ReactNode }[] = [
  { key: "comments", label: "comments", icon: Icon.comment },
  { key: "replies", label: "replies", icon: Icon.comment },
  { key: "endorsements", label: "upvotes", icon: Icon.upvote },
  { key: "buildons", label: "build-ons", icon: Icon.buildOn },
  { key: "followers", label: "followers", icon: Icon.userPlus },
  { key: "referees", label: "referee reports", icon: Icon.comment },
  { key: "cites", label: "cites", icon: Icon.cite },
];
const KIND_OF: Record<Note["kind"], Kind> = { comment: "comments", reply: "replies", upvotes: "endorsements", buildon: "buildons", follow: "followers", referee: "referees", margin: "comments", answer: "replies", cite: "cites" };
const kindOf = (note: Note): Kind => KIND_OF[note.kind];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Loaded = { notes: Note[]; seen: number; now: number };
type Day = { n: number; fresh: number };

// The notes of the last four weeks, counted a day at a time (oldest day first), and how many of each day's are new.
function daysOf(notes: Note[], now: number, seen: number): Day[] {
  const days = Array.from({ length: 28 }, () => ({ n: 0, fresh: 0 }));
  for (const note of notes) {
    const back = Math.floor((now - note.at) / DAY);
    if (back < 0 || back > 27) continue;
    days[27 - back].n++;
    if (note.at > seen) days[27 - back].fresh++;
  }
  return days;
}

// The last four weeks, oldest day first: a column a day, a dot a thing (or, on a busy month, a dot every `per`).
function FourWeeks({ days }: { days: Day[] }) {
  const tallest = Math.max(1, ...days.map((d) => d.n));
  const per = Math.max(1, Math.ceil(tallest / TALL));
  const total = days.reduce((a, d) => a + d.n, 0);
  return (
    <figure className="mt-10">
      <figcaption className="locus-eyebrow">the last four weeks: a dot {per === 1 ? "a thing" : `every ${shortCount(per)}`}</figcaption>
      <div role="img" aria-label={`${total.toLocaleString()} in the last four weeks, a day at a time`} className="mt-4 grid h-[62px] grid-cols-[repeat(28,minmax(0,1fr))] items-end border-b border-rule pb-2">
        {days.map((d, i) => {
          const dots = d.n ? Math.max(1, Math.round(d.n / per)) : 0;
          const full = d.fresh ? Math.max(1, Math.round(d.fresh / per)) : 0;
          return (
            <span key={i} className="flex flex-col-reverse items-center gap-[3px]">
              {dots === 0 && <span className="h-[3px] w-[3px] rounded-full bg-faint" />}
              {Array.from({ length: Math.min(TALL, dots) }, (_, k) => (
                // (the new ones are the day's latest: the top of its column)
                <span key={k} className={`h-[6px] w-[6px] rounded-full ${k >= dots - full ? "bg-paper" : "bg-muted/55"}`} />
              ))}
            </span>
          );
        })}
      </div>
      <p className="locus-meta mt-2 flex justify-between text-muted">
        <span>four weeks ago</span>
        <span>today</span>
      </p>
    </figure>
  );
}

export default function NotificationsPage() {
  const [state, setState] = useState<Loaded | "signed-out" | "failed" | null>(null); // null = loading
  const [only, setOnly] = useState<Kind | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [attempt, setAttempt] = useState(0); // bumped by \retry to look again
  const asked = useDemo(); // ?demo=N: N made-up notifications (null: yours)
  const [made, setMade] = useState<(SampleNotifications & { now: number }) | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null)
      import("@/lib/dots/demo")
        .then((m) => {
          const now = Date.now();
          setMade({ ...m.sampleNotifications(asked, now, LOADED), now });
        })
        .catch(() => {});
  }, [asked]);
  const retry = () => {
    setState(null);
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const seen = await seenAt();
      if (!seen) {
        if (!cancelled) setState("signed-out");
        return;
      }
      // only the kinds you asked for (\settings → \notifications), and no one you've muted or blocked
      const [{ settings }, { muted }] = await Promise.all([loadSettings(), loadMuted()]);
      const hidden = new Set([...muted.accounts.map((a) => a.accountId), ...muted.blocked]);
      const notes = await loadNotifications(seen.me, { seen: seen.at, kinds: settings.notify, hidden, limit: LOADED });
      if (cancelled) return;
      setState({ notes, seen: seen.at, now: Date.now() });
      markSeen().catch(() => {}); // you've seen them now
    })().catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const sample = made !== null;
  const loaded: Loaded | null = made ? { notes: made.notes as Note[], seen: made.seen, now: made.now } : state !== null && typeof state === "object" ? state : null;
  const notes = loaded?.notes ?? [];
  const now = loaded?.now ?? 0;
  const isNew = (n: Note) => !!loaded && n.at > loaded.seen;
  const counts = Object.fromEntries(KINDS.map((k) => [k.key, 0])) as Record<Kind, number>;
  if (made) for (const [kind, n] of Object.entries(made.kinds)) counts[KIND_OF[kind as Note["kind"]]] += n;
  else for (const n of notes) counts[kindOf(n)]++; // lines, not votes: all of a post's upvotes are one line
  const all = made ? made.count : notes.length; // (yours: the newest LOADED at most)
  const fresh = made ? made.fresh : notes.filter(isNew).length;
  const week = made ? made.week : notes.filter((n) => now - n.at < 7 * DAY).length;
  const days = made ? made.days : daysOf(notes, now, loaded?.seen ?? 0);

  // By when: new since you last looked, then today, this week, earlier. (A page of rows at a time.)
  const of = only ? notes.filter((n) => kindOf(n) === only) : notes;
  const total = only ? counts[only] : all;
  const shown = of.slice(0, limit);
  const groups: [string, Note[]][] = [
    ["new", shown.filter(isNew)],
    ["today", shown.filter((n) => !isNew(n) && now - n.at < DAY)],
    ["this week", shown.filter((n) => !isNew(n) && now - n.at >= DAY && now - n.at < 7 * DAY)],
    ["earlier", shown.filter((n) => !isNew(n) && now - n.at >= 7 * DAY)],
  ];

  return (
    <>
      <SiteHeader active="notifications" />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap max-w-[960px]! pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          {/* the title, and what happened in dots */}
          <h1 className="locus-head mt-4">what happened to your work.</h1>
          {loaded && fresh > 0 && <p className="locus-meta mt-4 text-muted">% {fresh.toLocaleString()} new.</p>}

          {state === null && !sample && <Waiting className="mt-10">% looking…</Waiting>}
          {state === "signed-out" && !sample && (
            <p className="locus-meta mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
              % sign in to see yours.
              <Link href="/sign-in" className="locus-link text-paper">
                sign in
              </Link>
            </p>
          )}
          {state === "failed" && !sample && <LoadError what="your notifications" onRetry={retry} className="mt-10" />}

          {loaded && all === 0 && (
            <p className="locus-meta mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
              % nothing yet.
              <Link href="/publish" className="locus-link text-paper">
                share something
              </Link>
            </p>
          )}

          {loaded && all > 0 && (
            <>
              <FourWeeks days={days} />
              <dl className="mt-10 grid max-w-md grid-cols-3 gap-x-4">
                {(
                  [
                    [fresh, "new"],
                    [week, "this week"],
                    [all, !sample && all >= LOADED ? "the newest" : "in all"],
                  ] as [number, string][]
                ).map(([n, name]) => (
                  <div key={name} className="flex flex-col-reverse justify-end gap-3">
                    <dt className="locus-eyebrow">
                      {n <= LOADED && <span className="text-paper">{n} </span>}
                      {name}
                    </dt>
                    <dd className="flex h-[58px] items-end">
                      <DotCount n={n} label={name === "new" ? "new one" : "thing"} max={LOADED} cols={10} dot={5} gap={4} className="[&]:text-[clamp(24px,0.9rem+1vw,34px)]" />
                    </dd>
                  </div>
                ))}
              </dl>

              {/* one kind, or all of them */}
              <div className="sticky top-[var(--bar-h)] z-20 mt-12 border-y border-rule bg-ink">
                <div className="locus-filter" role="group" aria-label="Which kind">
                  <Tab on={only === null} onClick={() => pick(null)} label="all" count={all} />
                  {KINDS.filter((k) => counts[k.key] > 0).map((k) => (
                    <Tab key={k.key} on={only === k.key} onClick={() => pick(only === k.key ? null : k.key)} label={k.label} count={counts[k.key]} />
                  ))}
                </div>
              </div>

              {groups.map(([title, list]) => list.length > 0 && <Group key={title} title={title} notes={list} now={now} isNew={title === "new"} sample={sample} />)}

              {shown.length < total && (
                <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
                  {limit < of.length && (
                    <button type="button" onClick={() => setLimit(limit + PAGE)} className="locus-link">
                      {Math.min(PAGE, of.length - limit)} more <span aria-hidden="true">↓</span>
                    </button>
                  )}
                  <span>
                    % {shown.length.toLocaleString()} of {total.toLocaleString()}
                    {limit >= of.length && ": the newest"}
                  </span>
                </p>
              )}
              <p className="locus-meta mt-8 text-muted">% votes are anonymous</p>
            </>
          )}
        </section>
      </main>
    </>
  );

  function pick(kind: Kind | null) {
    setOnly(kind);
    setLimit(PAGE);
  }
}

function Tab({ on, onClick, label, count }: { on: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}>
      {label} <span className="tabular-nums text-muted">{shortCount(count)}</span>
    </button>
  );
}

function Group({ title, notes, now, isNew, sample }: { title: string; notes: Note[]; now: number; isNew: boolean; sample: boolean }) {
  return (
    <section className="mt-10">
      <h2 className={`locus-eyebrow ${isNew ? "text-paper!" : ""}`}>{title}</h2>
      <ul className="mt-3 border-b border-rule">
        {notes.map((note) => (
          <li key={note.key} className="border-t border-rule">
            <Row note={note} now={now} isNew={isNew} sample={sample} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const Title = ({ children }: { children: ReactNode }) => <i className="text-paper">{children}</i>;
const Name = ({ children }: { children: ReactNode }) => <b className="font-bold text-paper">{children}</b>;

function Row({ note, now, isNew, sample }: { note: Note; now: number; isNew: boolean; sample: boolean }) {
  const kind = KINDS.find((k) => k.key === kindOf(note))!;
  let href: string;
  let who: Person | null = null;
  let line: ReactNode;
  let quote: string | null = null;
  switch (note.kind) {
    case "comment":
    case "reply":
      href = note.post.kind === "paper" ? `${note.post.href}#discussion` : `${note.post.href}/comments`;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> {note.kind === "reply" ? "replied to your comment on" : `commented on your ${note.post.kind}`} <Title>{note.post.title}</Title>
        </>
      );
      quote = note.text;
      break;
    case "upvotes":
      href = note.post.href;
      line =
        note.fresh > 0 && note.fresh < note.count ? (
          <>
            {plural(note.fresh, "new upvote")} on <Title>{note.post.title}</Title> <span className="text-muted">({note.count} in all)</span>
          </>
        ) : (
          <>
            {plural(note.count, "upvote")} on <Title>{note.post.title}</Title>
          </>
        );
      break;
    case "buildon":
      href = note.href;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> built on <Title>{note.paper.title}</Title>
        </>
      );
      quote = note.text;
      break;
    case "referee":
      href = `${note.paper.href}#referee`;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> refereed <Title>{note.paper.title}</Title> <span className="text-muted">({note.verdict === "minor" ? "minor revision" : note.verdict === "major" ? "major revision" : note.verdict})</span>
        </>
      );
      break;
    case "margin":
      href = `${note.paper.href}#note-${note.key.slice(2)}`;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> wrote in the margin of <Title>{note.paper.title}</Title>
        </>
      );
      quote = note.text;
      break;
    case "answer":
      href = `${note.paper.href}#referee`;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> answered your report on <Title>{note.paper.title}</Title>
        </>
      );
      quote = note.text;
      break;
    case "cite":
      href = note.by.href;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> {citedHow(note.paper)} <Title>{note.paper.title}</Title> in <Title>{note.by.title}</Title>
        </>
      );
      break;
    case "follow":
      href = `/u/${note.who.id}`;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> followed you
        </>
      );
      break;
  }
  const inside = (
    <>
      {/* what kind of thing: its mark (full for a new one, dim once seen) */}
      <span aria-hidden="true" className={`flex h-8 w-6 shrink-0 items-center justify-center ${isNew ? "text-paper" : "text-muted"}`}>
        {kind.icon()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-[1.5] text-soft">
          {who && (
            <span className="mr-2 inline-block align-[-0.4em]">
              <Avatar url={who.avatarUrl} name={who.name} size={24} color="var(--color-muted)" seed={who.id} />
            </span>
          )}
          {line}
        </p>
        {quote && <p className="mt-2 line-clamp-2 max-w-[65ch] text-[16px] leading-[1.5] text-muted">{quote}</p>}
      </div>
      <span className="locus-meta flex shrink-0 items-center gap-2 pt-1 text-muted">
        {isNew && <span role="img" aria-label="new" className="h-1.5 w-1.5 rounded-full bg-paper" />}
        {ago(note.at, now)}
      </span>
    </>
  );
  // (a made-up row leads nowhere, so it isn't a link)
  if (sample) return <div className="flex items-start gap-3 py-5 sm:gap-4">{inside}</div>;
  return (
    <Link href={href} className="group flex items-start gap-3 py-5 sm:gap-4 [&_i]:underline-offset-4 hover:[&_i]:underline">
      {inside}
    </Link>
  );
}
