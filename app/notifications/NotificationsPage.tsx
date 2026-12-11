"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Avatar from "@/components/Avatar";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { Rose } from "@/components/Petals";
import { Icon } from "@/components/PostActions";
import { HINT, PRIMARY } from "@/components/panelUi";
import { loadNotifications, markSeen, seenAt, type Note, type Person } from "@/lib/social/notifications";
import { useTones } from "@/lib/useTheme";

// Your notifications: what happened to your work. Opening the page marks them read.
// Beside the title a flower with a petal for each kind of thing (comments, replies, upvotes, build-ons,
// followers), as long as there's a lot of it; press a petal, or a tab, to see only that kind.
// Under it the list, by when it happened: new since you last looked, today, this week, earlier.

type Kind = "comments" | "replies" | "endorsements" | "buildons" | "followers";
const KINDS: { key: Kind; label: string; color: string; icon: () => ReactNode }[] = [
  { key: "comments", label: "comments", color: "#ffc53d", icon: Icon.comment },
  { key: "replies", label: "replies", color: "#f4d58d", icon: Icon.comment },
  { key: "endorsements", label: "upvotes", color: "#fdf6e3", icon: Icon.upvote },
  { key: "buildons", label: "build-ons", color: "#c9a227", icon: Icon.buildOn },
  { key: "followers", label: "followers", color: "#93a1a1", icon: Icon.userPlus },
];
const kindOf = (note: Note): Kind =>
  note.kind === "comment" ? "comments" : note.kind === "reply" ? "replies" : note.kind === "upvotes" ? "endorsements" : note.kind === "buildon" ? "buildons" : "followers";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
// "now", "5m", "3h", "2d", then the date.
function ago(at: number, now: number) {
  const d = now - at;
  if (d < MIN) return "now";
  if (d < 60 * MIN) return `${Math.floor(d / MIN)}m`;
  if (d < DAY) return `${Math.floor(d / (60 * MIN))}h`;
  if (d < 7 * DAY) return `${Math.floor(d / DAY)}d`;
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Loaded = { notes: Note[]; seen: number; now: number };

export default function NotificationsPage() {
  const [state, setState] = useState<Loaded | "signed-out" | "failed" | null>(null); // null = loading
  const [only, setOnly] = useState<Kind | null>(null);
  const [attempt, setAttempt] = useState(0); // bumped by \retry to look again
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
      const notes = await loadNotifications(seen.me, { seen: seen.at });
      if (cancelled) return;
      setState({ notes, seen: seen.at, now: Date.now() });
      markSeen().catch(() => {}); // you've seen them now
    })().catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const loaded = state !== null && typeof state === "object" ? state : null;
  const notes = loaded?.notes ?? [];
  const now = loaded?.now ?? 0;
  const counts = Object.fromEntries(KINDS.map((k) => [k.key, 0])) as Record<Kind, number>;
  for (const n of notes) counts[kindOf(n)]++; // lines, not votes: all of a post's upvotes are one line
  const isNew = (n: Note) => !!loaded && n.at > loaded.seen;
  const fresh = notes.filter(isNew).length;
  const week = notes.filter((n) => now - n.at < 7 * DAY).length;

  // By when: new since you last looked, then today, this week, earlier.
  const shown = only ? notes.filter((n) => kindOf(n) === only) : notes;
  const groups: [string, Note[]][] = [
    ["new", shown.filter(isNew)],
    ["today", shown.filter((n) => !isNew(n) && now - n.at < DAY)],
    ["this week", shown.filter((n) => !isNew(n) && now - n.at >= DAY && now - n.at < 7 * DAY)],
    ["earlier", shown.filter((n) => !isNew(n) && now - n.at >= 7 * DAY)],
  ];

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="notifications" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {/* the title, and what happened as a flower */}
        <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <p className="font-mono text-[13px] text-muted">{"\\notifications"}</p>
            <h1 className="mt-5 text-5xl leading-[1.02] md:text-6xl">what happened to your work.</h1>
            <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Who commented, replied, upvoted, built on your papers, and followed you.</p>
            {loaded && (
              <dl className="mt-8 grid max-w-md grid-cols-3 gap-px border border-rule bg-rule">
                {[
                  [fresh, "new"],
                  [week, "this week"],
                  [notes.length, "in all"],
                ].map(([n, label]) => (
                  <div key={label} className="bg-ink px-4 py-3">
                    <dd className={`text-[26px] leading-none ${label === "new" && fresh > 0 ? "text-accent" : "text-paper"}`}>{n}</dd>
                    <dt className="mt-1.5 font-mono text-[12px] text-muted">{label}</dt>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <figure className="flex min-w-0 flex-col items-center">
            <Rose
              petals={KINDS.map((k) => ({ key: k.key, label: k.label, color: k.color, count: counts[k.key] }))}
              active={only}
              onPick={(k) => setOnly(k as Kind | null)}
              size={360}
              wide={16}
              title="What happened to your work, as a flower: a petal for each kind"
            />
            <figcaption className={`mt-2 text-center ${HINT}`}>{only ? "% press it again to see everything." : "% a petal for each kind of thing. press one to see only that."}</figcaption>
          </figure>
        </div>

        {state === null && <Waiting className="mt-10">% looking…</Waiting>}
        {state === "signed-out" && (
          <div className="locus-box locus-still mt-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-4">
            <p className="text-[17px] leading-7 text-soft">Sign in to see who&apos;s been reading, upvoting and building on your work.</p>
            <Link href="/sign-in" className={PRIMARY}>
              sign in →
            </Link>
          </div>
        )}
        {state === "failed" && <LoadError what="your notifications" onRetry={retry} className="mt-10" />}

        {loaded && notes.length === 0 && (
          <div className="mt-10 border-l-2 border-rule-strong py-1 pl-5">
            <p className="text-[17px] text-soft">Nothing yet.</p>
            <p className={`mt-1 ${HINT}`}>% when someone comments on your work, upvotes it, builds on it, or follows you, it shows up here.</p>
            <Link href="/publish" className={`mt-4 inline-block ${PRIMARY}`}>
              share something →
            </Link>
          </div>
        )}

        {loaded && notes.length > 0 && (
          <>
            {/* one kind, or all of them */}
            <div className="sticky top-0 z-20 mt-10 flex items-center gap-5 overflow-x-auto border-y border-rule bg-ink/95 py-3.5 backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <Tab on={only === null} onClick={() => setOnly(null)} label="all" count={notes.length} />
              {KINDS.filter((k) => counts[k.key] > 0).map((k) => (
                <Tab key={k.key} on={only === k.key} onClick={() => setOnly(only === k.key ? null : k.key)} label={k.label} count={counts[k.key]} color={k.color} />
              ))}
            </div>

            {groups.map(([title, list]) => list.length > 0 && <Group key={title} title={title} notes={list} now={now} isNew={title === "new"} />)}

            <p className={`mt-8 ${HINT}`}>
              % upvotes are counted, never named: votes on locus are anonymous.
              <br />% opening this page marks everything as read.
            </p>
          </>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

function Tab({ on, onClick, label, count, color }: { on: boolean; onClick: () => void; label: string; count: number; color?: string }) {
  const { ink } = useTones();
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex shrink-0 items-center gap-2 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors ${on ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}
    >
      {color && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: ink(color) }} />}
      {label} <span className="font-mono text-[13px] font-normal text-muted">{count}</span>
    </button>
  );
}

function Group({ title, notes, now, isNew }: { title: string; notes: Note[]; now: number; isNew: boolean }) {
  return (
    <section className="mt-8">
      <h2 className={`font-mono text-[12.5px] ${isNew ? "text-accent" : "text-muted"}`}>
        % {title} <span className="text-muted">· {notes.length}</span>
      </h2>
      <ul className="locus-box locus-still mt-3 flex flex-col divide-y divide-rule" style={isNew ? undefined : ({ "--field": "var(--color-rule-strong)" } as CSSProperties)}>
        {notes.map((note) => (
          <li key={note.key}>
            <Row note={note} now={now} isNew={isNew} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const Title = ({ children }: { children: ReactNode }) => <i className="text-paper">{children}</i>;
const Name = ({ children }: { children: ReactNode }) => <b className="font-bold text-paper">{children}</b>;

function Row({ note, now, isNew }: { note: Note; now: number; isNew: boolean }) {
  const { ink, text } = useTones(); // (gold and cream are night's: by day, deeper)
  const kind = KINDS.find((k) => k.key === kindOf(note))!;
  let href: string;
  let who: Person | null = null;
  let line: ReactNode;
  let quote: string | null = null;
  switch (note.kind) {
    case "comment":
    case "reply":
      href = note.post.kind === "paper" ? `${note.post.href}#discussion` : note.post.href;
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
  return (
    <Link href={href} className="group flex items-start gap-3 px-4 py-4 transition-colors hover:bg-[color-mix(in_oklab,var(--kind)_9%,transparent)] sm:gap-4 sm:px-5" style={{ "--kind": text(kind.color) } as CSSProperties}>
      {/* what kind of thing: its plant, in its color (it moves when you point at the row) */}
      <span aria-hidden="true" className="flex h-9 w-7 shrink-0 items-center justify-center text-[var(--kind)]">
        {kind.icon()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-8 text-soft">
          {who && (
            <span className="mr-2 inline-block align-[-0.4em]">
              <Avatar url={who.avatarUrl} name={who.name} size={26} color={ink(kind.color)} seed={who.id} />
            </span>
          )}
          {line}
        </p>
        {quote && <p className="mt-2 line-clamp-2 border-l-2 border-[var(--kind)] pl-4 text-[16px] leading-7 text-soft">{quote}</p>}
      </div>
      <span className="flex shrink-0 items-center gap-2 pt-1.5 font-mono text-[12px] text-muted">
        {isNew && <span aria-label="new" className="h-1.5 w-1.5 rounded-full bg-accent" />}
        {ago(note.at, now)}
      </span>
    </Link>
  );
}
