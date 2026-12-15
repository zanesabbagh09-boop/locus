"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { ERROR, INPUT, LABEL, PRIMARY } from "@/components/panelUi";
import DotPath from "@/components/dots/DotPath";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleLists } from "@/lib/dots/demo";
import { fieldMark } from "@/lib/fields";
import { createClient } from "@/lib/supabase/client";
import { getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { LIST_LIMITS, listReadingLists, startReadingList, type ReadingList } from "@/lib/social/lists";
import Rose from "@/components/Rose";

// \lists: every reading list. A list is a syllabus: papers on locus in the order they should be read, each
// with a line on why it's there. Anyone signed in can make one. On the map of everything, a list is a vine.
// Here each list is drawn as its path: a dot a paper, in reading order, in the paper's field color.
//
// Scale: the newest 300 lists are read; the page shows PAGE of them at a time and looks up only the papers of the
// lists on screen (their first STEPS). ?demo=N (development) is N made-up lists: the count, and a page of them.

const PAGE = 12; // lists shown, and how many more a press adds
const STEPS = 14; // dots of a path drawn (the rest is "+n")

export default function ListsPage() {
  const router = useRouter();
  const [lists, setLists] = useState<ReadingList[] | null | undefined>(undefined); // undefined: loading. null: the table isn't there yet
  const [papers, setPapers] = useState<Record<string, PublicationSummary>>({});
  const [me, setMe] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false); // the lists couldn't be read (not the same as not set up)
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read them again
  const [shown, setShown] = useState(PAGE);
  const asked = useDemo(); // ?demo=N: N made-up lists (null: the real ones)
  const [made, setMade] = useState<SampleLists | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null) import("@/lib/dots/demo").then((m) => setMade(m.sampleLists(asked, Date.now(), PAGE))).catch(() => {});
  }, [asked]);
  const retry = () => {
    setFailed(false);
    setLists(undefined);
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await createClient().auth.getSession();
      if (!cancelled) setMe(data.session?.user.id ?? null);
      const all = await listReadingLists();
      if (cancelled) return;
      setLists(all);
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  // The papers of the lists on screen (the first few of each: what its path is drawn from), looked up a page at a time.
  useEffect(() => {
    if (!lists) return;
    const ids = [...new Set(lists.slice(0, shown).flatMap((l) => l.paperIds.slice(0, STEPS)))].filter((id) => !papers[id]).slice(0, 200);
    if (ids.length === 0) return;
    let cancelled = false;
    getPublicationsByIds(ids)
      .then((found) => !cancelled && setPapers((was) => ({ ...was, ...Object.fromEntries(found.map((p) => [p.id, p])) })))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- (asked again when more lists are shown, not each time a paper arrives)
  }, [lists, shown]);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const made = await startReadingList(title, about);
      router.push(`/l/${made.slug}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The list couldn't be started.");
      setBusy(false);
    }
  };

  const sample = made !== null;
  const all = made ? made.lists : lists;
  const known = made ? made.papers : papers;
  const count = made ? made.count : (lists?.length ?? 0);

  return (
    <>
      <SiteHeader active="lists" />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\lists"}</span>
            {all && ` · ${count.toLocaleString()}${!sample && count >= 300 ? "+" : ""} ${count === 1 ? "list" : "lists"}`}
            {sample && " (sample)"}
          </p>
          <h1 className="locus-head mt-4">reading lists.</h1>
          <p className="locus-copy mt-4">a syllabus anyone can make: papers in the order to read them.</p>
          {lists === undefined && !failed && !sample && <Waiting className="mt-10">% fetching the lists…</Waiting>}
          {failed && !sample && <LoadError what="the reading lists" onRetry={retry} className="mt-10" />}
          {lists === null && !failed && !sample && <p className="locus-meta mt-8 text-muted">% not open yet.</p>}

          {all && all.length === 0 && <p className="locus-meta mt-[72px] border-t border-rule pt-6 text-muted">% no lists yet.</p>}
          {all && all.length > 0 && (
            <>
              <ul className="mt-[72px] border-b border-rule">
                {all.slice(0, shown).map((list) => {
                  const steps = list.paperIds.slice(0, STEPS).map((id) => ({ id, color: known[id] ? fieldMark(known[id].field) : null }));
                  const inside = (
                    <>
                      <span className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
                        <span className="locus-title min-w-0 underline-offset-[5px] group-hover:underline">{list.title}</span>
                        <DotPath steps={steps} total={list.paperIds.length} label={`${list.paperIds.length} ${list.paperIds.length === 1 ? "paper" : "papers"}, in reading order`} />
                      </span>
                      <span className="locus-meta mt-3 flex items-center gap-2 text-muted">
                        <CrestMark seed={list.ownerId} size={18} />
                        {list.ownerName} · {list.paperIds.length} {list.paperIds.length === 1 ? "paper" : "papers"}
                      </span>
                      {list.about && <span className="mt-2 line-clamp-2 block max-w-[72ch] text-[16px] leading-[1.5] text-soft">{list.about}</span>}
                      {list.paperIds.length > 0 && (
                        <span className="locus-meta mt-2 block max-w-[72ch] truncate text-muted">
                          starts with {known[list.paperIds[0]] ? <MathText inline text={known[list.paperIds[0]].title || "Untitled"} /> : <Rose />}
                        </span>
                      )}
                    </>
                  );
                  return (
                    <li key={list.id} className="border-t border-rule">
                      {sample ? (
                        <div className="block py-6">{inside}</div>
                      ) : (
                        <Link href={`/l/${list.slug}`} className="group block py-6">
                          {inside}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
              {Math.min(shown, all.length) < count && (
                <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
                  {shown < all.length && (
                    <button type="button" onClick={() => setShown(shown + PAGE)} className="locus-arrow">
                      {Math.min(PAGE, all.length - shown)} more <span aria-hidden="true">↓</span>
                    </button>
                  )}
                  <span>
                    % {Math.min(shown, all.length).toLocaleString()} of {count.toLocaleString()}
                    {all.length < count && shown >= all.length && ": the newest"}
                  </span>
                </p>
              )}
            </>
          )}

          {/* start one */}
          {lists && me && !sample && (
            <form
              className="mt-[72px] max-w-xl border-t border-rule pt-8"
              onSubmit={(e) => {
                e.preventDefault();
                void start();
              }}
            >
              <p className="locus-eyebrow">
                <span className="normal-case tracking-normal">{"\\newlist"}</span>
              </p>
              <label className="mt-4 block">
                <span className={LABEL}>its title</span>
                <input className={INPUT} value={title} maxLength={LIST_LIMITS.title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Where to start with fixed points" />
              </label>
              <label className="mt-3 block">
                <span className={LABEL}>who it&apos;s for, and what they&apos;ll know by the end (optional)</span>
                <textarea className={`${INPUT} min-h-20`} value={about} maxLength={LIST_LIMITS.about} onChange={(e) => setAbout(e.target.value)} />
              </label>
              {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
              <button type="submit" disabled={busy || title.trim().length < 3} className={`mt-4 ${PRIMARY}`}>
                {busy ? <><Rose label={null} /> starting</> : "start the list"}
              </button>
            </form>
          )}
          {lists && !me && !sample && (
            <p className="locus-meta mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
              % sign in to make one.
              <Link href="/sign-in" className="locus-arrow text-paper">
                sign in <span className="locus-arr">→</span>
              </Link>
            </p>
          )}
        </section>
      </main>
    </>
  );
}
