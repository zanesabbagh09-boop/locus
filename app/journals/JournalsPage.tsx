"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import CrestMark from "@/components/Crest";
import { ERROR, PRIMARY, SMALL } from "@/components/panelUi";
import DotPath from "@/components/dots/DotPath";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleJournals } from "@/lib/dots/demo";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { acceptedCounts, foundJournal, listJournals, journalSlug, JOURNAL_LIMITS, type Journal } from "@/lib/social/journals";
import Rose from "@/components/Rose";

// \journals: every journal founded here. A journal is a name, an editor and a run of numbered issues;
// anyone can found one (three at most), and its editor decides what goes in.
// Each is drawn as its run: a dot an issue in the journal's field color, and a ring for the one being put together.
//
// Scale: the page shows PAGE journals at a time. ?demo=N (development) is N made-up journals: the count, and a page.

const PAGE = 12; // journals shown, and how many more a press adds
const RUN = 14; // issues of a run drawn (the rest is "+n")

function Found({ onFounded }: { onFounded: (j: Journal) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [field, setField] = useState<string>(FIELDS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const found = async () => {
    setBusy(true);
    setError(null);
    try {
      onFounded(await foundJournal(name, about, field));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The journal couldn't be founded.");
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <p className="locus-meta mt-[72px] flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
        % you&apos;d be its editor.
        <button type="button" onClick={() => setOpen(true)} className="locus-arrow text-paper">
          found a journal <span className="locus-arr">→</span>
        </button>
      </p>
    );
  }
  return (
    <div className="mt-[72px] max-w-2xl border-t border-rule pt-8">
      <p className="locus-eyebrow">
        <span className="normal-case tracking-normal">{"\\newjournal"}</span>
      </p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, JOURNAL_LIMITS.name))}
        autoFocus
        placeholder="The Journal of …"
        aria-label="The journal's name"
        className="mt-4 w-full border-0 border-b border-rule bg-transparent pb-2 text-[30px] font-bold leading-tight tracking-[-0.03em] text-paper outline-none transition-colors placeholder:text-muted focus:border-paper"
      />
      {name.trim().length >= 3 && <p className="locus-meta mt-1.5 text-muted">% it will live at /j/{journalSlug(name)}</p>}
      <textarea
        value={about}
        onChange={(e) => setAbout(e.target.value.slice(0, JOURNAL_LIMITS.about))}
        rows={3}
        placeholder="What it publishes, and what it won't. (optional)"
        aria-label="What the journal is about"
        className="mt-4 w-full resize-y border border-rule bg-transparent px-3.5 py-3 text-[17px] leading-7 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
      />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="locus-meta flex items-center gap-2 text-muted">
          field
          <select value={field} onChange={(e) => setField(e.target.value)} className="border border-rule bg-ink px-2.5 py-1.5 font-mono text-[12.5px] text-paper outline-none focus:border-accent">
            {FIELDS.map((f) => (
              <option key={f} value={f}>
                {f.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={found} disabled={busy || name.trim().length < 3} className={`ml-auto ${PRIMARY}`}>
          {busy ? <><Rose label={null} /> founding</> : "found it"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={SMALL}>
          cancel
        </button>
      </div>
      {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
    </div>
  );
}

export default function JournalsPage() {
  const router = useRouter();
  const [journals, setJournals] = useState<Journal[] | null | undefined>(undefined); // undefined: loading. null: not set up yet
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [me, setMe] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read them again
  const retry = () => {
    setFailed(false);
    setJournals(undefined);
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => !cancelled && setMe(data.session?.user.id ?? null))
      .catch(() => {});
    (async () => {
      const list = await listJournals();
      const accepted = list?.length ? await acceptedCounts() : {};
      if (cancelled) return;
      setCounts(accepted);
      setJournals(list);
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  const mine = (journals ?? []).filter((j) => j.editorId === me).length;
  const [shown, setShown] = useState(PAGE);
  const asked = useDemo(); // ?demo=N: N made-up journals (null: the real ones)
  const [made, setMade] = useState<SampleJournals | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null) import("@/lib/dots/demo").then((m) => setMade(m.sampleJournals(asked, Date.now(), PAGE))).catch(() => {});
  }, [asked]);
  const sample = made !== null;
  const all: Journal[] | null = made ? made.journals : (journals ?? null);
  const taken = made ? made.counts : counts;
  const count = made ? made.count : (journals?.length ?? 0);

  return (
    <>
      <SiteHeader active="journals" />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\journals"}</span>
            {all && ` · ${count.toLocaleString()} ${count === 1 ? "journal" : "journals"}`}
            {sample && " (sample)"}
          </p>
          <h1 className="locus-head mt-4">journals.</h1>
          <p className="locus-copy mt-4">anyone can found one. its editor decides what goes in.</p>

          {journals === undefined && !failed && !sample && <Waiting className="mt-12">% fetching the journals…</Waiting>}
          {failed && !sample && <LoadError what="the journals" onRetry={retry} className="mt-12" />}
          {all && all.length === 0 && !failed && <p className="locus-meta mt-[72px] border-t border-rule pt-6 text-muted">% no journals yet.</p>}
          {journals === null && !failed && !sample && <p className="locus-meta mt-[72px] border-t border-rule pt-6 text-muted">% not open yet.</p>}

          {all && all.length > 0 && (
            <>
              <ul className="mt-[72px] border-b border-rule">
                {all.slice(0, shown).map((j) => {
                  const out = j.currentIssue - 1; // issues already out; the current one is still open
                  const steps = [...Array.from({ length: Math.min(out, RUN - 1) }, (_, i) => ({ id: `${j.id}:${i}`, color: fieldMark(j.field) as string | null })), ...(out < RUN ? [{ id: `${j.id}:open`, color: null }] : [])];
                  const inside = (
                    <>
                      <CrestMark seed={j.id} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
                          <span className="locus-title min-w-0 underline-offset-[5px] group-hover:underline">{j.name}</span>
                          <DotPath steps={steps} total={j.currentIssue} label={`no. ${j.currentIssue}: ${out} ${out === 1 ? "issue" : "issues"} out, one being put together`} />
                        </span>
                        <span className="locus-meta mt-3 block text-muted">
                          <span style={{ color: fieldColor(j.field) }}>{j.field.toLowerCase()}</span> · edited by {j.editorName} · no. {j.currentIssue} · {(taken[j.id] ?? 0).toLocaleString()} {taken[j.id] === 1 ? "paper" : "papers"}
                        </span>
                        {j.about && <span className="mt-2 line-clamp-2 block max-w-[72ch] text-[16px] leading-[1.5] text-soft">{j.about}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={j.id} className="border-t border-rule">
                      {sample ? (
                        <div className="flex gap-4 py-6">{inside}</div>
                      ) : (
                        <Link href={`/j/${j.slug}`} className="group flex gap-4 py-6">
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

          {journals && me && !sample && mine < JOURNAL_LIMITS.perEditor && <Found onFounded={(j) => router.push(`/j/${j.slug}`)} />}
          {journals && me && !sample && mine >= JOURNAL_LIMITS.perEditor && <p className="locus-meta mt-12 text-muted">% you edit {mine}: the most one editor can run</p>}
          {journals && !me && !sample && (
            <p className="locus-meta mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
              % sign in to found one.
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
