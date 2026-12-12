"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import Avatar from "@/components/Avatar";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { Icon } from "@/components/PostActions";
import { HINT, PRIMARY } from "@/components/panelUi";
import { loadNotifications, markSeen, seenAt, type Note, type Person } from "@/lib/social/notifications";
import { useTones } from "@/lib/useTheme";
import { loadSettings } from "@/lib/settings";
import { loadMuted } from "@/lib/settings/people";

// Your notifications: what happened to your work. Opening the page marks them read.
// Under the title, how much is new; then a tab for each kind of thing (comments, replies, upvotes, build-ons,
// followers) to see only that kind, and the list, by when it happened: new since you last looked, today, this week, earlier.

type Kind = "comments" | "replies" | "endorsements" | "buildons" | "followers" | "referees" | "cites";
const KINDS: { key: Kind; label: string; color: string; icon: () => ReactNode }[] = [
  { key: "comments", label: "comments", color: "#ffc53d", icon: Icon.comment },
  { key: "replies", label: "replies", color: "#f4d58d", icon: Icon.comment },
  { key: "endorsements", label: "upvotes", color: "#fdf6e3", icon: Icon.upvote },
  { key: "buildons", label: "build-ons", color: "#c9a227", icon: Icon.buildOn },
  { key: "followers", label: "followers", color: "#93a1a1", icon: Icon.userPlus },
  { key: "referees", label: "referee reports", color: "#e8c872", icon: Icon.comment },
  { key: "cites", label: "cites", color: "#b8a77a", icon: Icon.cite },
];
const KIND_OF: Record<Note["kind"], Kind> = { comment: "comments", reply: "replies", upvotes: "endorsements", buildon: "buildons", follow: "followers", referee: "referees", cite: "cites" };
const kindOf = (note: Note): Kind => KIND_OF[note.kind];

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
      // only the kinds you asked for (\settings → \notifications), and no one you've muted or blocked
      const [{ settings }, { muted }] = await Promise.all([loadSettings(), loadMuted()]);
      const hidden = new Set([...muted.accounts.map((a) => a.accountId), ...muted.blocked]);
      const notes = await loadNotifications(seen.me, { seen: seen.at, kinds: settings.notify, hidden });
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
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader active="notifications" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {/* the title, and what happened in numbers */}
        <div>
          <div className="min-w-0">
            <h1 className="text-5xl leading-[1.02] md:text-6xl">what happened to your work.</h1>
            {loaded && (
              <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4">
                {[
                  [fresh, "new"],
                  [week, "this week"],
                  [notes.length, "in all"],
                ].map(([n, label]) => (
                  <div key={label}>
                    <dd className={`text-[26px] leading-none ${label === "new" && fresh > 0 ? "text-accent" : "text-paper"}`}>{n}</dd>
                    <dt className="mt-1.5 font-mono text-[12px] text-muted">{label}</dt>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>

        {state === null && <Waiting className="mt-10">% looking…</Waiting>}
        {state === "signed-out" && (
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3">
            <p className="text-[17px] leading-7 text-soft">sign in to see yours.</p>
            <Link href="/sign-in" className={PRIMARY}>
              sign in
            </Link>
          </div>
        )}
        {state === "failed" && <LoadError what="your notifications" onRetry={retry} className="mt-10" />}

        {loaded && notes.length === 0 && (
          <div className="mt-10">
            <p className="text-[17px] text-soft">nothing yet.</p>
            <Link href="/publish" className={`mt-4 inline-block ${PRIMARY}`}>
              share something
            </Link>
          </div>
        )}

        {loaded && notes.length > 0 && (
          <>
            {/* one kind, or all of them */}
            <div className="locus-tabs sticky top-0 z-20 mt-10 flex-nowrap overflow-x-auto border-y border-rule bg-ink py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <Tab on={only === null} onClick={() => setOnly(null)} label="all" count={notes.length} />
              {KINDS.filter((k) => counts[k.key] > 0).map((k) => (
                <Tab key={k.key} on={only === k.key} onClick={() => setOnly(only === k.key ? null : k.key)} label={k.label} count={counts[k.key]} color={k.color} />
              ))}
            </div>

            {groups.map(([title, list]) => list.length > 0 && <Group key={title} title={title} notes={list} now={now} isNew={title === "new"} />)}

            <p className={`mt-8 ${HINT}`}>% votes are anonymous</p>
          </>
        )}
      </section>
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
      className="locus-control shrink-0"
    >
      {color && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: ink(color) }} />}
      {label} <span className="tabular-nums">{count}</span>
    </button>
  );
}

function Group({ title, notes, now, isNew }: { title: string; notes: Note[]; now: number; isNew: boolean }) {
  return (
    <section className="mt-8">
      <h2 className={`font-mono text-[12.5px] ${isNew ? "text-accent" : "text-muted"}`}>
        % {title}<span className="text-muted">, {notes.length}</span>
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
    case "referee":
      href = `${note.paper.href}#referee`;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> refereed <Title>{note.paper.title}</Title> <span className="text-muted">({note.verdict === "minor" ? "minor revision" : note.verdict === "major" ? "major revision" : note.verdict})</span>
        </>
      );
      break;
    case "cite":
      href = note.by.href;
      who = note.who;
      line = (
        <>
          <Name>{note.who.name}</Name> cited <Title>{note.paper.title}</Title> in <Title>{note.by.title}</Title>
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
        {quote && <p className="mt-2 line-clamp-2 text-[16px] leading-7 text-soft">{quote}</p>}
      </div>
      <span className="flex shrink-0 items-center gap-2 pt-1.5 font-mono text-[12px] text-muted">
        {isNew && <span aria-label="new" className="h-1.5 w-1.5 rounded-full bg-accent" />}
        {ago(note.at, now)}
      </span>
    </Link>
  );
}
