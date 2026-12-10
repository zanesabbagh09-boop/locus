"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { ERROR, HINT, INPUT, LABEL, PRIMARY } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { LIST_LIMITS, listReadingLists, startReadingList, type ReadingList } from "@/lib/social/lists";

// \lists: every reading list. A list is a syllabus: papers on locus in the order they should be read, each
// with a line on why it's there. Anyone signed in can make one. On the map of everything, a list is a vine.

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
      // the first few papers of each, for a taste of it
      const ids = [...new Set((all ?? []).flatMap((l) => l.paperIds.slice(0, 3)))].slice(0, 150);
      const found = ids.length ? await getPublicationsByIds(ids).catch(() => []) : [];
      if (!cancelled) setPapers(Object.fromEntries(found.map((p) => [p.id, p])));
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);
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

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="lists" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[13px] text-muted">{"\\lists"}</p>
        <h1 className="mt-5 text-6xl leading-none md:text-8xl">Reading lists.</h1>
        <p className="mt-6 max-w-xl text-[19px] leading-8 text-soft">A syllabus anyone can make: papers on locus in the order they should be read, each with a line on why it&apos;s there. On the map of everything, a list grows as a vine from paper to paper.</p>
        {lists === undefined && !failed && <Waiting className="mt-10">% fetching the lists…</Waiting>}
        {failed && <LoadError what="the reading lists" onRetry={retry} className="mt-10" />}
        {lists === null && !failed && <p className={`mt-8 ${HINT}`}>% not open yet.</p>}

        {lists && me && (
          <form
            className="mt-9 max-w-xl border border-rule px-5 py-5"
            onSubmit={(e) => {
              e.preventDefault();
              void start();
            }}
          >
            <p className="font-mono text-[13px] text-muted">{"\\newlist"}</p>
            <label className="mt-3 block">
              <span className={LABEL}>its title</span>
              <input className={INPUT} value={title} maxLength={LIST_LIMITS.title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Where to start with fixed points" />
            </label>
            <label className="mt-3 block">
              <span className={LABEL}>who it&apos;s for, and what they&apos;ll know by the end (optional)</span>
              <textarea className={`${INPUT} min-h-20`} value={about} maxLength={LIST_LIMITS.about} onChange={(e) => setAbout(e.target.value)} />
            </label>
            {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
            <button type="submit" disabled={busy || title.trim().length < 3} className={`mt-4 ${PRIMARY}`}>
              {busy ? "starting…" : "start the list"}
            </button>
            <p className={`mt-3 ${HINT}`}>% then add papers from their pages (&quot;+ reading list&quot;), or by link on the list itself.</p>
          </form>
        )}
        {lists && !me && (
          <p className={`mt-8 ${HINT}`}>
            %{" "}
            <Link href="/sign-in" className="text-accent underline-offset-4 hover:underline">
              sign in
            </Link>{" "}
            to make one.
          </p>
        )}

        {lists && lists.length === 0 && <p className="mt-12 text-[19px] text-soft">No lists yet. The first one is yours to write.</p>}
        {lists && lists.length > 0 && (
          <ul className="mt-12 grid gap-px border border-rule bg-rule md:grid-cols-2">
            {lists.map((list) => (
              <li key={list.id} className="bg-ink">
                <Link href={`/l/${list.slug}`} className="group flex h-full flex-col px-5 py-5 transition-colors hover:bg-[color-mix(in_oklab,var(--color-accent)_5%,transparent)]">
                  <span className="text-[25px] leading-tight text-paper underline-offset-4 group-hover:underline">{list.title}</span>
                  <span className="mt-2 flex items-center gap-2 font-mono text-[12px] text-muted">
                    <CrestMark seed={list.ownerId} size={18} />
                    {list.ownerName} · {list.paperIds.length} {list.paperIds.length === 1 ? "paper" : "papers"}
                  </span>
                  {list.about && <span className="mt-3 line-clamp-2 text-[16px] leading-7 text-soft">{list.about}</span>}
                  {list.paperIds.length > 0 && (
                    <ol className="mt-3 flex flex-col gap-0.5 font-mono text-[12px] text-muted">
                      {list.paperIds.slice(0, 3).map((id, i) => (
                        <li key={id} className="truncate">
                          {i + 1}. {papers[id] ? <MathText inline text={papers[id].title || "Untitled"} /> : "…"}
                        </li>
                      ))}
                      {list.paperIds.length > 3 && <li className="text-muted">and {list.paperIds.length - 3} more</li>}
                    </ol>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}
