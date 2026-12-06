"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Avatar from "@/components/Avatar";
import LogoMark from "@/components/LogoMark";
import { HINT } from "@/components/panelUi";
import { loadNotifications, markSeen, seenAt, type Note } from "@/lib/social/notifications";

// Your notifications: what's new since you last looked, then what came before. Opening the page marks them read.

const MIN = 60_000;
// "now", "5m", "3h", "2d", then the date.
function ago(at: number) {
  const d = Date.now() - at;
  if (d < MIN) return "now";
  if (d < 60 * MIN) return `${Math.floor(d / MIN)}m`;
  if (d < 24 * 60 * MIN) return `${Math.floor(d / (60 * MIN))}h`;
  if (d < 7 * 24 * 60 * MIN) return `${Math.floor(d / (24 * 60 * MIN))}d`;
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Loaded = { notes: Note[]; seen: number };

export default function NotificationsPage() {
  const [state, setState] = useState<Loaded | "signed-out" | "failed" | null>(null); // null = loading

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
      setState({ notes, seen: seen.at });
      markSeen().catch(() => {}); // you've seen them now
    })().catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
    };
  }, []);

  const loaded = state !== null && typeof state === "object" ? state : null;
  const fresh = loaded ? loaded.notes.filter((n) => n.at > loaded.seen) : [];
  const older = loaded ? loaded.notes.filter((n) => n.at <= loaded.seen) : [];

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="notifications" />
      <section className="mx-auto max-w-3xl px-6 pb-24 pt-14 lg:pt-20">
        <p className="font-mono text-[13px] text-muted">{"\\notifications"}</p>
        <h1 className="mt-3 text-4xl leading-tight md:text-5xl">what happened to your work.</h1>

        {state === null && (
          <div className="mt-10 flex items-center gap-3">
            <LogoMark size={22} className="animate-[spin_5s_linear_infinite] text-accent" />
            <p className={HINT}>% looking…</p>
          </div>
        )}
        {state === "signed-out" && (
          <p className="mt-8 text-[17px] leading-8 text-soft">
            <Link href="/sign-in" className="text-accent underline-offset-4 hover:underline">
              Sign in
            </Link>{" "}
            to see who&apos;s been reading, endorsing and building on your work.
          </p>
        )}
        {state === "failed" && <p className="mt-8 text-[17px] text-soft">Your notifications couldn&apos;t be loaded. Try again in a moment.</p>}

        {loaded && loaded.notes.length === 0 && (
          <p className={`mt-10 ${HINT}`}>% nothing yet. when someone comments on your work, endorses it, builds on it, or follows you, it shows up here.</p>
        )}
        {fresh.length > 0 && <Group title="new" notes={fresh} isNew />}
        {older.length > 0 && <Group title={fresh.length > 0 ? "earlier" : "seen"} notes={older} />}
      </section>
      <SiteFooter />
    </main>
  );
}

function Group({ title, notes, isNew }: { title: string; notes: Note[]; isNew?: boolean }) {
  return (
    <section className="mt-10">
      <h2 className="font-mono text-[12.5px] text-faint">% {title}</h2>
      <ul className="mt-3 flex flex-col">
        {notes.map((note) => (
          <li key={note.key}>
            <Row note={note} isNew={isNew} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const Title = ({ children }: { children: ReactNode }) => <i className="text-paper">{children}</i>;
const Name = ({ children }: { children: ReactNode }) => <b className="font-bold text-paper">{children}</b>;

function Row({ note, isNew }: { note: Note; isNew?: boolean }) {
  let href: string;
  let face: ReactNode;
  let line: ReactNode;
  let quote: string | null = null;
  switch (note.kind) {
    case "comment":
    case "reply":
      href = note.post.kind === "paper" ? `${note.post.href}#discussion` : note.post.href;
      face = <Avatar url={note.who.avatarUrl} name={note.who.name} size={30} />;
      line = (
        <>
          <Name>{note.who.name}</Name> {note.kind === "reply" ? "replied to your comment on" : `commented on your ${note.post.kind}`} <Title>{note.post.title}</Title>
        </>
      );
      quote = note.text;
      break;
    case "upvotes":
      href = note.post.href;
      face = (
        <span aria-hidden="true" className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-rule font-mono text-accent">
          ⇑
        </span>
      );
      line =
        note.fresh > 0 && note.fresh < note.count ? (
          <>
            {plural(note.fresh, "new endorsement")} on <Title>{note.post.title}</Title> <span className="text-faint">({note.count} in all)</span>
          </>
        ) : (
          <>
            {plural(note.count, "endorsement")} on <Title>{note.post.title}</Title>
          </>
        );
      break;
    case "buildon":
      href = note.href;
      face = <Avatar url={note.who.avatarUrl} name={note.who.name} size={30} />;
      line = (
        <>
          <Name>{note.who.name}</Name> built on <Title>{note.paper.title}</Title>
        </>
      );
      quote = note.text;
      break;
    case "follow":
      href = `/u/${note.who.id}`;
      face = <Avatar url={note.who.avatarUrl} name={note.who.name} size={30} />;
      line = (
        <>
          <Name>{note.who.name}</Name> followed you
        </>
      );
      break;
  }
  return (
    <Link
      href={href}
      className={`group flex items-start gap-4 border-l-2 py-3.5 pl-4 pr-2 transition-colors hover:bg-panel ${isNew ? "border-accent" : "border-transparent"}`}
    >
      {face}
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-7 text-soft">{line}</p>
        {quote && <p className="mt-1 line-clamp-2 text-[15px] leading-6 text-faint">“{quote}”</p>}
      </div>
      <span className="shrink-0 pt-1 font-mono text-[12px] text-faint">{ago(note.at)}</span>
    </Link>
  );
}
