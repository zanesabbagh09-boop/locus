"use client";

import { Suspense, useEffect, useMemo, useState, type CSSProperties } from "react";
import { markSeen } from "@/lib/locus/seen";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import CrestMark from "@/components/Crest";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import { BUTTON, ERROR, HINT, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { fieldColor } from "@/lib/fields";
import { getPublicationsByIds, listPublicationsBy, type PublicationSummary } from "@/lib/publications";
import { decideSubmission, getJournal, listJournalPapers, removeFromJournal, submitToJournal, updateJournal, volumeOf, JOURNAL_LIMITS, type Journal, type JournalPaper } from "@/lib/social/journals";

// A journal: its masthead (name, crest, editor, what it's for), its issues with the papers in each, a box to
// submit one of your published papers, and, for the editor, the desk: what's waiting, accept or decline,
// open the next issue.

const clock = () => Date.now();
const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
const monthYear = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", year: "numeric" }).toLowerCase();

function PaperLine({ paper, note }: { paper: PublicationSummary; note?: string }) {
  return (
    <p className="min-w-0 flex-1 text-[18px] leading-snug">
      <Link href={`/p/${paper.slug}`} className="text-paper underline-offset-4 hover:underline">
        <MathText inline text={paper.title || "Untitled"} />
      </Link>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[12px] text-muted">
        <Avatar name={paper.authorName} size={16} seed={paper.authorId} />
        <Link href={`/u/${paper.authorId}`} className="text-soft underline-offset-4 hover:underline">
          {paper.authorName}
        </Link>
        {note && <span>· {note}</span>}
      </span>
    </p>
  );
}

// Asks before something is undone: the question, a red yes, and "keep it" to back out.
function Confirm({ question, yes, busy, onYes, onNo }: { question: string; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <span className={HINT}>
      % {question}{" "}
      <button type="button" disabled={busy} onClick={onYes} className="text-error underline-offset-4 hover:underline disabled:opacity-40">
        {yes}
      </button>{" "}
      ·{" "}
      <button type="button" onClick={onNo} className="underline-offset-4 hover:text-paper hover:underline">
        keep it
      </button>
    </span>
  );
}

function Content() {
  const { slug } = useParams<{ slug: string }>();
  const [journal, setJournal] = useState<Journal | null | undefined>(undefined); // undefined: loading. null: no such journal
  const [entries, setEntries] = useState<JournalPaper[]>([]);
  const [papers, setPapers] = useState<Record<string, PublicationSummary>>({});
  const [me, setMe] = useState<string | null>(null);
  const [myPapers, setMyPapers] = useState<PublicationSummary[]>([]);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // the about text, while the editor changes it
  const [today, setToday] = useState(0); // when the page was read (the current volume depends on the year)
  const [sure, setSure] = useState<string | null>(null); // which undoing is being asked about: "close", "decline:<paper>", "remove:<paper>", "withdraw:<paper>"
  const [failed, setFailed] = useState(false); // it couldn't be read (not the same as no such journal)
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read it again
  const retry = () => {
    setFailed(false);
    setJournal(undefined);
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await createClient().auth.getSession();
      const user = data.session?.user.id ?? null;
      const j = await getJournal(slug);
      if (cancelled) return;
      setMe(user);
      if (!j) return setJournal(null);
      const list = await listJournalPapers(j.id).catch(() => []);
      const [found, own] = await Promise.all([getPublicationsByIds(list.map((e) => e.paperId)).catch(() => []), user ? listPublicationsBy(user).catch(() => []) : Promise.resolve([])]);
      if (cancelled) return;
      setEntries(list);
      setPapers(Object.fromEntries([...found, ...own].map((p) => [p.id, p])));
      setMyPapers(own);
      setToday(clock());
      setJournal(j);
      markSeen(`journal:${j.id}`);
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [slug, attempt]);

  const editor = !!journal && me === journal.editorId;
  const accepted = useMemo(() => entries.filter((e) => e.status === "accepted" && papers[e.paperId]), [entries, papers]);
  const issues = useMemo(() => [...new Set(accepted.map((e) => e.issue ?? 1))].sort((a, b) => b - a), [accepted]);
  const waiting = entries.filter((e) => e.status === "submitted" && papers[e.paperId]);
  const mineHere = entries.filter((e) => e.submittedBy === me && papers[e.paperId]);
  const canSubmit = myPapers.filter((p) => !entries.some((e) => e.paperId === p.id));

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setSure(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const replace = (entry: JournalPaper) => setEntries((all) => all.map((e) => (e.paperId === entry.paperId ? entry : e)));

  if (failed) {
    return (
      <section className="mx-auto max-w-[1080px] px-6 py-20 lg:px-12">
        <LoadError what="the journal" onRetry={retry} />
      </section>
    );
  }
  if (journal === undefined) {
    return (
      <section className="mx-auto max-w-[1080px] px-6 py-20 lg:px-12">
        <Waiting>% opening the journal…</Waiting>
      </section>
    );
  }
  if (journal === null) {
    return (
      <section className="mx-auto max-w-[1080px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="font-mono text-[13px] text-muted">{"\\journal"}</p>
        <h1 className="mt-4 text-[44px] leading-tight text-paper">no journal here.</h1>
        <Link href="/journals" className="mt-6 inline-block font-mono text-[13px] text-accent underline-offset-4 hover:underline">
          {"\\journals"} →
        </Link>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16" style={{ "--field": fieldColor(journal.field) } as CSSProperties}>
      {/* the masthead */}
      <header className="locus-rise border-y-2 border-paper py-7 text-center">
        <p className="font-mono text-[12px] uppercase tracking-[0.3em] text-muted">
          vol. {volumeOf(journal, today || journal.createdAt)} · no. {journal.currentIssue} · <span className="text-[var(--field)]">{journal.field}</span>
        </p>
        <h1 className="mx-auto mt-4 max-w-4xl text-5xl leading-[1.05] md:text-7xl">{journal.name}</h1>
        <p className="mt-5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[16px] text-soft">
          <CrestMark seed={journal.id} size={30} />
          <span>edited by</span>
          <Link href={`/u/${journal.editorId}`} className="flex items-center gap-2 text-paper underline-offset-4 hover:underline">
            <Avatar name={journal.editorName} size={22} seed={journal.editorId} />
            {journal.editorName}
          </Link>
          <span className="font-mono text-[12px] text-muted">· founded {monthYear(journal.createdAt)}</span>
        </p>
      </header>
      {editing === null ? (
        <p className="mx-auto mt-6 max-w-2xl text-center text-[18px] leading-8 text-soft">
          {journal.about || (editor ? <span className={HINT}>% no description yet.</span> : null)}
          {editor && (
            <button type="button" onClick={() => setEditing(journal.about)} className={`ml-3 ${SMALL}`}>
              edit
            </button>
          )}
        </p>
      ) : (
        <div className="mx-auto mt-6 max-w-2xl">
          <textarea value={editing} onChange={(e) => setEditing(e.target.value.slice(0, JOURNAL_LIMITS.about))} rows={3} aria-label="What the journal is about" className="w-full resize-y border border-rule bg-transparent px-3.5 py-3 text-[17px] leading-7 text-paper outline-none focus:border-accent" />
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              disabled={busy}
              className={PRIMARY}
              onClick={() =>
                run(async () => {
                  setJournal(await updateJournal(journal.id, { about: editing }));
                  setEditing(null);
                })
              }
            >
              save
            </button>
            <button type="button" onClick={() => setEditing(null)} className={SMALL}>
              cancel
            </button>
          </div>
        </div>
      )}

      {/* the editor's desk */}
      {editor && (
        <div className="locus-box locus-still mt-10 px-5 py-5 sm:px-7">
          <p className="font-mono text-[13px] text-paper">
            {"\\desk"} <span className="text-muted">% only you see this. {waiting.length === 0 ? "nothing is waiting." : `${waiting.length} waiting.`}</span>
          </p>
          <ul className="mt-2 divide-y divide-rule">
            {waiting.map((e) => (
              <li key={e.paperId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <PaperLine paper={papers[e.paperId]} note={`submitted ${shortDate(e.submittedAt)}`} />
                <button type="button" disabled={busy} className={PRIMARY} onClick={() => run(async () => replace(await decideSubmission(journal.id, e.paperId, true, journal.currentIssue)))}>
                  accept into no. {journal.currentIssue}
                </button>
                {sure === `decline:${e.paperId}` ? (
                  <Confirm question="decline it? the author will see it declined." yes="yes, decline" busy={busy} onYes={() => run(async () => replace(await decideSubmission(journal.id, e.paperId, false, journal.currentIssue)))} onNo={() => setSure(null)} />
                ) : (
                  <button type="button" disabled={busy} className={SMALL} onClick={() => setSure(`decline:${e.paperId}`)}>
                    decline
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-3">
            {sure === "close" ? (
              <Confirm
                question={`close no. ${journal.currentIssue} for good? papers you accept from now on go into no. ${journal.currentIssue + 1}.`}
                yes={`yes, close no. ${journal.currentIssue}`}
                busy={busy}
                onYes={() => run(async () => setJournal(await updateJournal(journal.id, { currentIssue: journal.currentIssue + 1 })))}
                onNo={() => setSure(null)}
              />
            ) : (
              <>
                <button type="button" disabled={busy || !accepted.some((e) => e.issue === journal.currentIssue)} className={BUTTON} title="Papers accepted from now on go into the next issue" onClick={() => setSure("close")}>
                  close no. {journal.currentIssue}, open no. {journal.currentIssue + 1}
                </button>
                <span className={HINT}>% an issue closes once it has a paper in it. papers you accept after that go into the next one.</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* submit one of yours */}
      {me ? (
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border border-dashed border-rule-strong px-5 py-4">
          <span className="font-mono text-[13px] text-paper">{"\\submit"}</span>
          {canSubmit.length > 0 ? (
            <>
              <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="One of your papers" className="min-w-0 max-w-full flex-1 border border-rule bg-ink px-2.5 py-2 text-[15px] text-paper outline-none focus:border-accent">
                <option value="">one of your published papers…</option>
                {canSubmit.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || "Untitled"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !pick}
                className={PRIMARY}
                onClick={() =>
                  run(async () => {
                    const entry = await submitToJournal(journal.id, pick);
                    setEntries((all) => [entry, ...all]);
                    setPick("");
                  })
                }
              >
                submit it
              </button>
            </>
          ) : (
            <span className={HINT}>% {myPapers.length === 0 ? "publish a paper first: a journal takes papers that are already out." : "every paper of yours has been sent here already."}</span>
          )}
        </div>
      ) : (
        <p className={`mt-8 ${HINT}`}>
          %{" "}
          <Link href="/sign-in" className="text-accent underline-offset-4 hover:underline">
            sign in
          </Link>{" "}
          to submit a paper.
        </p>
      )}
      {mineHere.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5 font-mono text-[12.5px] text-muted">
          {mineHere.map((e) => (
            <li key={e.paperId} className="flex flex-wrap items-center gap-x-3">
              <span className="text-soft">{papers[e.paperId].title || "Untitled"}</span>
              <span style={{ color: e.status === "accepted" ? "var(--color-hue-green)" : e.status === "declined" ? "var(--color-error)" : "var(--color-accent)" }}>
                {e.status === "accepted" ? `accepted · no. ${e.issue}` : e.status === "declined" ? "declined" : "with the editor"}
              </span>
              {sure === `withdraw:${e.paperId}` ? (
                <Confirm question={`withdraw it from ${journal.name}?`} yes="yes, withdraw" busy={busy} onYes={() => run(async () => (await removeFromJournal(journal.id, e.paperId), setEntries((all) => all.filter((x) => x.paperId !== e.paperId))))} onNo={() => setSure(null)} />
              ) : (
                <button type="button" disabled={busy} className={SMALL} onClick={() => setSure(`withdraw:${e.paperId}`)}>
                  withdraw
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className={`mt-3 ${ERROR}`}>{error}</p>}

      {/* the issues */}
      {issues.length === 0 && (
        <div className="mt-12 border-l-2 border-rule-strong py-1 pl-5">
          <p className="text-[19px] text-soft">No. 1 is still empty.</p>
          <p className={`mt-1 ${HINT}`}>% the first paper accepted opens it.</p>
        </div>
      )}
      {issues.map((n) => {
        const inIssue = accepted.filter((e) => (e.issue ?? 1) === n).sort((a, b) => (a.decidedAt ?? 0) - (b.decidedAt ?? 0));
        return (
          <section key={n} className="mt-12" aria-labelledby={`issue-${n}`}>
            <div className="flex items-baseline gap-4 border-b border-rule pb-3">
              <h2 id={`issue-${n}`} className="text-[32px] leading-none text-paper">
                <span className="font-mono text-[13px] text-muted">vol. {volumeOf(journal, inIssue[0]?.decidedAt ?? journal.createdAt)}, </span>no. {n}
              </h2>
              {n === journal.currentIssue && <span className="font-mono text-[12px] text-accent">% open</span>}
              <p className="ml-auto font-mono text-[12.5px] text-muted">
                {inIssue.length} {inIssue.length === 1 ? "paper" : "papers"}
              </p>
            </div>
            <ol className="mt-2 divide-y divide-rule">
              {inIssue.map((e, i) => (
                <li key={e.paperId} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
                  <span className="w-6 shrink-0 font-mono text-[13px] text-muted">{i + 1}</span>
                  <PaperLine paper={papers[e.paperId]} note={e.decidedAt ? `accepted ${shortDate(e.decidedAt)}` : undefined} />
                  {editor &&
                    (sure === `remove:${e.paperId}` ? (
                      <Confirm question={`take it out of no. ${n}?`} yes="yes, remove it" busy={busy} onYes={() => run(async () => (await removeFromJournal(journal.id, e.paperId), setEntries((all) => all.filter((x) => x.paperId !== e.paperId))))} onNo={() => setSure(null)} />
                    ) : (
                      <button type="button" disabled={busy} className={SMALL} title="Take it out of the journal" onClick={() => setSure(`remove:${e.paperId}`)}>
                        remove
                      </button>
                    ))}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </section>
  );
}

export default function JournalPage() {
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="journals" />
      <Suspense fallback={null}>
        <Content />
      </Suspense>
      <SiteFooter />
    </main>
  );
}
