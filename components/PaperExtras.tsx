"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ERROR, SMALL } from "@/components/panelUi";
import { addToList, listReadingLists, listsWith, removeFromList, startReadingList, type ReadingList } from "@/lib/social/lists";

// More ways into a paper, in one quiet row on its page: its family tree, where it sits on the map of everything
// (today, and the day it was published), the reading lists it's on, and a way to put it on one of yours.

const isoDay = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function PaperExtras({ paper, me, className = "" }: { paper: { id: string; slug: string; publishedAt: number }; me: string | null; className?: string }) {
  const [on, setOn] = useState<ReadingList[]>([]); // the lists this paper is on
  const [mine, setMine] = useState<ReadingList[] | null>(null); // your lists (null: lists aren't set up, or you're not signed in)
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listsWith(paper.id)
      .then((lists) => !cancelled && setOn(lists))
      .catch(() => {});
    if (me)
      listReadingLists(me)
        .then((lists) => !cancelled && setMine(lists))
        .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [paper.id, me]);

  // The menu shuts when you press outside it, or esc.
  const menu = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That couldn't be saved.");
    } finally {
      setBusy(false);
    }
  };
  const toggle = (list: ReadingList) =>
    run(async () => {
      const has = list.paperIds.includes(paper.id);
      if (has) await removeFromList(list.id, paper.id);
      else await addToList(list, paper.id);
      const next = { ...list, paperIds: has ? list.paperIds.filter((id) => id !== paper.id) : [...list.paperIds, paper.id] };
      setMine((all) => (all ?? []).map((l) => (l.id === list.id ? next : l)));
      setOn((all) => (has ? all.filter((l) => l.id !== list.id) : [...all.filter((l) => l.id !== list.id), next]));
    });
  const start = () =>
    run(async () => {
      const made = await startReadingList(title, "");
      await addToList(made, paper.id);
      const next = { ...made, paperIds: [paper.id] };
      setMine((all) => [next, ...(all ?? [])]);
      setOn((all) => [...all, next]);
      setTitle("");
    });

  return (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-1 ${className}`}>
      <Link href={`/p/${paper.slug}/tree`} className="locus-arrow locus-meta" title="What this paper stands on, and what has grown from it">
        {"\\lineage"} <span className="locus-arr">→</span>
      </Link>
      <Link prefetch={false} href={`/locus?at=paper:${paper.id}`} className="locus-arrow locus-meta" title="Where this paper sits on the map of everything">
        {"\\locus"} <span className="locus-arr">→</span>
      </Link>
      <Link prefetch={false} href={`/locus?on=${isoDay(paper.publishedAt)}&at=paper:${paper.id}`} className="locus-arrow locus-meta" title="The map of everything as it was the day this was published">
        the locus that day <span className="locus-arr">→</span>
      </Link>
      {on.length > 0 && (
        <span className="locus-meta text-muted">
          on {on.length === 1 ? "the reading list" : "reading lists"}{" "}
          {on.slice(0, 3).map((l, i) => (
            <span key={l.id}>
              {i > 0 && ", "}
              <Link href={`/l/${l.slug}`} className="text-soft underline-offset-4 hover:text-paper hover:underline">
                {l.title}
              </Link>
            </span>
          ))}
          {on.length > 3 && ` and ${on.length - 3} more`}
        </span>
      )}
      {mine !== null && (
        <span ref={menu} className="relative">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="locus-control">
            + reading list
          </button>
          {open && (
            <div className="absolute left-0 top-full z-30 mt-2 w-[min(300px,80vw)] border border-rule-strong bg-ink px-3.5 py-3">
              <p className="font-mono text-[12px] text-muted">put it on a list of yours</p>
              {mine.length > 0 && (
                <ul className="mt-2 flex max-h-48 flex-col overflow-y-auto">
                  {mine.map((list) => {
                    const has = list.paperIds.includes(paper.id);
                    return (
                      <li key={list.id}>
                        <button type="button" disabled={busy} role="switch" aria-checked={has} onClick={() => toggle(list)} className="flex w-full items-baseline gap-2 py-1 text-left text-[15.5px] text-soft transition-colors hover:text-paper">
                          <span className={`w-3 font-mono text-[12px] ${has ? "text-accent" : "text-muted"}`}>{has ? "✓" : "+"}</span>
                          <span className="min-w-0 flex-1 truncate">{list.title}</span>
                          <span className="font-mono text-[11px] text-muted">{list.paperIds.length}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (title.trim().length >= 3) void start();
                }}
              >
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} placeholder="a new list…" aria-label="A new reading list's title" className="min-w-0 flex-1 border border-rule bg-transparent px-2 py-1 text-[14px] text-paper outline-none placeholder:text-muted focus:border-accent" />
                <button type="submit" disabled={busy || title.trim().length < 3} className={SMALL}>
                  start it
                </button>
              </form>
              {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
              <Link href="/lists" className={`mt-2 inline-block ${SMALL}`}>
                all reading lists
              </Link>
            </div>
          )}
        </span>
      )}
    </div>
  );
}
