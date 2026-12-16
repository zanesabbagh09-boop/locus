"use client";

import { Suspense, useEffect, useMemo, useState, type CSSProperties } from "react";
import { markSeen } from "@/lib/locus/seen";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import CrestMark from "@/components/Crest";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import { BUTTON, ERROR, HINT, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { fieldColor, fieldMark } from "@/lib/fields";
import { useDemo } from "@/lib/dots/useDemo";
import { getPublicationsByIds, listPublicationsBy, type PublicationSummary } from "@/lib/publications";
import { decideSubmission, getJournal, listJournalPapers, removeFromJournal, submitToJournal, updateJournal, volumeOf, JOURNAL_LIMITS, type Journal, type JournalPaper } from "@/lib/social/journals";
import Rose from "@/components/Rose";

// A journal: its masthead (name, crest, editor, what it's for), its issues with the papers in each, a box to
// submit one of your published papers, and, for the editor, the desk: what's waiting, accept or decline,
// open the next issue. Under the name, its run: a dot an issue (a ring for the open one); pressing one goes to it.
//
// Scale: the run draws the last RUN issues, the page shows ISSUES issues at a time (newest first), and the journal's
// newest 500 entries are read (lib/social/journals.ts).

const RUN = 40; // issues drawn in the run under the name (the latest ones)
const ISSUES = 6; // issues shown, and how many more a press adds
const clock = () => Date.now();
const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
const monthYear = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", year: "numeric" }).toLowerCase();

function PaperLine({ paper, note }: { paper: PublicationSummary; note?: string }) {
  return (
    <p className="min-w-0 flex-1 text-[18px] leading-snug">
      <Link href={`/p/${paper.slug}`} className="text-paper underline-offset-4 hover:underline">
        <MathText inline text={paper.title || "Untitled"} />
      </Link>
      <span className="locus-meta mt-1 flex flex-wrap items-center gap-x-2 text-muted">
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
      <button type="button" disabled={busy} onClick={onYes} className="locus-control text-error">
        {yes}
      </button>
{" "}
      <button type="button" onClick={onNo} className="locus-control">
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

  // ?demo=N (development): a made-up journal on its issue no. N, in place of the real one
  const asked = useDemo();
  const sample = process.env.NODE_ENV !== "production" && asked !== null;
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null)
      import("@/lib/dots/demo")
        .then((m) => {
          const made = m.sampleJournal(asked, clock());
          setEntries(made.entries);
          setPapers(made.papers);
          setToday(clock());
          setJournal(made.journal);
        })
        .catch(() => {});
  }, [asked]);

  useEffect(() => {
    if (sample) return;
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
  }, [slug, attempt, sample]);

  const editor = !sample && !!journal && me === journal.editorId;
  const accepted = useMemo(() => entries.filter((e) => e.status === "accepted" && papers[e.paperId]), [entries, papers]);
  const issues = useMemo(() => [...new Set(accepted.map((e) => e.issue ?? 1))].sort((a, b) => b - a), [accepted]);
  const [shownIssues, setShownIssues] = useState(ISSUES);
  // the run under the name: the journal's latest issue numbers, oldest first
  const latest = useMemo(() => (journal ? Array.from({ length: Math.min(journal.currentIssue, RUN) }, (_, i) => journal.currentIssue - Math.min(journal.currentIssue, RUN) + 1 + i) : []), [journal]);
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
      <section className="locus-wrap py-20">
        <LoadError what="the journal" onRetry={retry} />
      </section>
    );
  }
  if (journal === undefined) {
    return (
      <section className="locus-wrap py-20">
        <Waiting>% opening the journal…</Waiting>
      </section>
    );
  }
  if (journal === null) {
    return (
      <section className="locus-wrap py-20 lg:py-28">
        <h1 className="locus-head">no journal here.</h1>
        <Link href="/journals" className="locus-arrow mt-6 text-paper">
          {"\\journals"} <span className="locus-arr">→</span>
        </Link>
      </section>
    );
  }

  return (
    <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12" style={{ "--field": fieldColor(journal.field), "--mark": fieldMark(journal.field) } as CSSProperties}>
      {/* the masthead */}
      <header>
        <p className="locus-eyebrow">
          <Link href="/journals" className="normal-case tracking-normal underline decoration-current/40 underline-offset-4 hover:text-paper">
            {"\\journals"}
          </Link>{" "}
          / vol. {volumeOf(journal, today || journal.createdAt)}, no. {journal.currentIssue.toLocaleString()} · <span className="text-[var(--field)]">{journal.field}</span>
          {sample && " (sample)"}
        </p>
        <h1 className="locus-head mt-4 max-w-[20ch]">{journal.name}</h1>
        {/* its run: a dot an issue, newest last, and a ring for the one being put together. Press one to go to it. */}
        <nav aria-label="This journal's issues" className="mt-6 flex flex-wrap items-center gap-y-1">
          {latest.map((n) => {
            const open = n === journal.currentIssue;
            const dot = <span className={`block h-[9px] w-[9px] rounded-full ${open ? "border-[1.5px] border-[var(--mark)]" : "bg-[var(--mark)]"}`} />;
            // (an issue with nothing in it yet has no place on the page to go to)
            return issues.includes(n) ? (
              <a key={n} href={`#issue-${n}`} title={`no. ${n}${open ? ", open" : ""}`} aria-label={`No. ${n}${open ? ", open" : ""}`} className="flex h-7 w-[18px] items-center justify-center transition-transform hover:scale-125 motion-reduce:transition-none">
                {dot}
              </a>
            ) : (
              <span key={n} title={`no. ${n}${open ? ", open: nothing in it yet" : ""}`} className="flex h-7 w-[18px] items-center justify-center">
                {dot}
              </span>
            );
          })}
          <span className="locus-meta ml-3 text-muted">
            {journal.currentIssue > RUN && `the last ${RUN} of `}
            {journal.currentIssue.toLocaleString()} {journal.currentIssue === 1 ? "issue" : "issues"}
          </span>
        </nav>
        <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted">
          <CrestMark seed={journal.id} size={26} />
          <span>edited by</span>
          <Link href={`/u/${journal.editorId}`} className="flex items-center gap-2 text-paper underline-offset-4 hover:underline">
            <Avatar name={journal.editorName} size={22} seed={journal.editorId} />
            {journal.editorName}
          </Link>
          <span>· founded {monthYear(journal.createdAt)}</span>
        </p>
      </header>
      {editing === null ? (
        <p className="locus-copy mt-6">
          {journal.about || (editor ? <span className="locus-meta text-muted">% no description yet.</span> : null)}
          {editor && (
            <button type="button" onClick={() => setEditing(journal.about)} className={`ml-3 ${SMALL}`}>
              edit
            </button>
          )}
        </p>
      ) : (
        <div className="mt-6 max-w-2xl">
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
              {busy && <Rose label={null} />}
              save
            </button>
            <button type="button" onClick={() => setEditing(null)} className="locus-control">
              cancel
            </button>
          </div>
        </div>
      )}

      {/* the editor's desk */}
      {editor && (
        <div className="mt-12 border-t border-rule pt-6">
          <p className="locus-meta text-paper">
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
                  <button type="button" disabled={busy} className="locus-control" onClick={() => setSure(`decline:${e.paperId}`)}>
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
        <div className="mt-12 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-6">
          <span className="locus-meta text-paper">{"\\submit"}</span>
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
                {busy && <Rose label={null} />}
                submit it
              </button>
            </>
          ) : (
            <span className={HINT}>% {myPapers.length === 0 ? "publish a paper first: a journal takes papers that are already out." : "every paper of yours has been sent here already."}</span>
          )}
        </div>
      ) : (
        <p className="locus-meta mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
          % sign in to submit a paper.
          <Link href="/sign-in" className="locus-arrow text-paper">
            sign in <span className="locus-arr">→</span>
          </Link>
        </p>
      )}
      {mineHere.length > 0 && (
        <ul className="locus-meta mt-3 flex flex-col gap-1.5 text-muted">
          {mineHere.map((e) => (
            <li key={e.paperId} className="flex flex-wrap items-center gap-x-3">
              <span className="text-soft">{papers[e.paperId].title || "Untitled"}</span>
              <span className={e.status === "accepted" ? "text-paper" : e.status === "declined" ? "text-error" : "text-muted"}>
                {e.status === "accepted" ? `accepted, no. ${e.issue}` : e.status === "declined" ? "declined" : "with the editor"}
              </span>
              {sure === `withdraw:${e.paperId}` ? (
                <Confirm question={`withdraw it from ${journal.name}?`} yes="yes, withdraw" busy={busy} onYes={() => run(async () => (await removeFromJournal(journal.id, e.paperId), setEntries((all) => all.filter((x) => x.paperId !== e.paperId))))} onNo={() => setSure(null)} />
              ) : (
                <button type="button" disabled={busy} className="locus-control" onClick={() => setSure(`withdraw:${e.paperId}`)}>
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
        <p className="locus-meta mt-[72px] border-t border-rule pt-6 text-muted">% no. 1 is still empty.</p>
      )}
      {issues.slice(0, shownIssues).map((n) => {
        const inIssue = accepted.filter((e) => (e.issue ?? 1) === n).sort((a, b) => (a.decidedAt ?? 0) - (b.decidedAt ?? 0));
        return (
          <section key={n} className="mt-[72px] scroll-mt-[calc(var(--bar-h)+24px)]" id={`issue-${n}`} aria-labelledby={`issue-${n}-name`}>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-rule pb-4">
              <h2 id={`issue-${n}-name`} className="locus-title">
                <span className="locus-meta mr-3 font-normal tracking-normal text-muted">vol. {volumeOf(journal, inIssue[0]?.decidedAt ?? journal.createdAt)}</span>no. {n.toLocaleString()}
              </h2>
              {n === journal.currentIssue && <span className="locus-meta text-paper">% open</span>}
              <p className="locus-meta ml-auto text-muted">
                {inIssue.length} {inIssue.length === 1 ? "paper" : "papers"}
              </p>
            </div>
            <ol className="divide-y divide-rule border-b border-rule">
              {inIssue.map((e, i) => (
                <li key={e.paperId} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
                  <span className="locus-meta w-6 shrink-0 text-muted">{i + 1}</span>
                  <PaperLine paper={papers[e.paperId]} note={e.decidedAt ? `accepted ${shortDate(e.decidedAt)}` : undefined} />
                  {editor &&
                    (sure === `remove:${e.paperId}` ? (
                      <Confirm question={`take it out of no. ${n}?`} yes="yes, remove it" busy={busy} onYes={() => run(async () => (await removeFromJournal(journal.id, e.paperId), setEntries((all) => all.filter((x) => x.paperId !== e.paperId))))} onNo={() => setSure(null)} />
                    ) : (
                      <button type="button" disabled={busy} className="locus-control" title="Take it out of the journal" onClick={() => setSure(`remove:${e.paperId}`)}>
                        remove
                      </button>
                    ))}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      {issues.length > shownIssues && (
        <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
          <button type="button" onClick={() => setShownIssues(shownIssues + ISSUES)} className="locus-arrow">
            {Math.min(ISSUES, issues.length - shownIssues)} earlier {issues.length - shownIssues === 1 ? "issue" : "issues"} <span aria-hidden="true">↓</span>
          </button>
          <span>
            % {shownIssues} of {issues.length} issues
          </span>
        </p>
      )}
    </section>
  );
}

export default function JournalPage() {
  return (
    <>
      <SiteHeader active="journals" />
      <main className="flex-1 bg-ink text-paper">
        <Suspense fallback={<Rose size="page" className="mt-16" />}>
          <Content />
        </Suspense>
      </main>
    </>
  );
}
