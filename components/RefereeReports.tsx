"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import { BUTTON, ERROR, HINT, PRIMARY, SMALL } from "@/components/panelUi";
import NameFirst from "@/components/NameFirst";
import { NeedsName } from "@/lib/profile/name";
import { changeReport, fileReport, listReports, replyToReport, withdrawReport, REPORT_LIMITS, VERDICTS, type RefereeReport, type Verdict } from "@/lib/social/referee";
import { hueVar } from "@/lib/locus/dayColor";
import Rose from "@/components/Rose";
import { say } from "@/lib/say";
import { useHidden } from "@/lib/settings/useMuted";
import ReportLink from "@/components/ReportLink";
import InfoTip from "@/components/InfoTip";
import { fullDate } from "@/lib/date";
import { whatWentWrong } from "@/lib/wrong";

// \referee: formal reviews of the paper, under it. Each is a signed letter: what the paper claims, what
// worries the referee, a verdict stamped on it. One per referee; never by the author, who can reply under each.

const AREA = "w-full resize-y border border-rule bg-transparent px-3.5 py-3 text-[16.5px] leading-7 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";

function Stamp({ verdict }: { verdict: Verdict }) {
  const v = VERDICTS[verdict];
  return (
    <span className="inline-block -rotate-2 border-2 px-2 py-0.5 font-mono text-[12px] uppercase leading-none tracking-[0.22em]" style={{ color: hueVar(v.color), borderColor: hueVar(v.color) }}>
      {v.label}
    </span>
  );
}

function Report({ report, n, me, paperAuthorId, onEdit, onChange, onGone }: { report: RefereeReport; n: number; me: string | null; paperAuthorId: string; onEdit: () => void; onChange: (r: RefereeReport) => void; onGone: (id: string) => void }) {
  const [replying, setReplying] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false); // pressed withdraw: asked once more
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(whatWentWrong(e, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <article id={`report-${n}`} className="locus-box locus-still scroll-mt-24 px-5 py-5 sm:px-7">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-[23px] leading-none text-paper">referee {n}</h3>
        <Stamp verdict={report.verdict} />
        <p className="ml-auto flex items-center gap-2 text-[15px] text-soft">
          <Avatar name={report.refereeName} size={22} seed={report.refereeId} />
          <Link href={`/u/${report.refereeId}`} className="text-paper underline-offset-4 hover:underline">
            {report.refereeName}
          </Link>
          <span className="font-mono text-[12px] text-muted">{fullDate(report.createdAt)}</span>
        </p>
      </header>
      <p className="mt-4 font-mono text-[12px] text-muted">% what the paper claims</p>
      <MathText links text={report.summary} className="mt-1 text-[17.5px] leading-[1.6] text-paper [overflow-wrap:anywhere]" />
      {report.concerns && (
        <>
          <p className="mt-4 font-mono text-[12px] text-muted">% concerns</p>
          <MathText links text={report.concerns} className="mt-1 text-[17.5px] leading-[1.6] text-soft [overflow-wrap:anywhere]" />
        </>
      )}
      {report.reply && replying === null && (
        <div className="mt-5">
          <p className="font-mono text-[12px] text-muted">% the author replies{report.repliedAt ? `, ${fullDate(report.repliedAt)}` : ""}</p>
          <MathText links text={report.reply} className="mt-1 text-[17px] leading-[1.6] text-paper [overflow-wrap:anywhere]" />
        </div>
      )}
      {replying !== null && (
        <div className="mt-4">
          <textarea value={replying} onChange={(e) => setReplying(e.target.value.slice(0, REPORT_LIMITS.reply))} rows={4} autoFocus placeholder="Your reply to this referee." aria-label="Your reply" className={AREA} />
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              disabled={busy || !replying.trim()}
              className={PRIMARY}
              onClick={() =>
                run(async () => {
                  onChange(await replyToReport(report.id, replying));
                  setReplying(null);
                })
              }
            >
              {busy && <Rose label={null} />}
              reply
            </button>
            <button type="button" onClick={() => setReplying(null)} className={SMALL}>
              cancel
            </button>
          </div>
        </div>
      )}
      {me && replying === null && (
        <p className="mt-4 flex flex-wrap items-center gap-4 border-t border-rule pt-3">
          {me === paperAuthorId && (
            <button type="button" onClick={() => setReplying(report.reply ?? "")} className={BUTTON}>
              {report.reply ? "change your reply" : "reply to this referee"}
            </button>
          )}
          {me !== report.refereeId && <ReportLink small kind="referee report" targetId={report.id} paperId={report.paperId} />}
          {me === report.refereeId && !report.reply && (
            <button type="button" disabled={busy} className={BUTTON} onClick={onEdit}>
              change your report
            </button>
          )}
          {me === report.refereeId &&
            (leaving ? (
              <>
                <button type="button" autoFocus onClick={() => setLeaving(false)} className={BUTTON}>
                  keep it
                </button>
                <button type="button" disabled={busy} className={`${SMALL} text-error!`} onClick={() => run(async () => (await withdrawReport(report.id), onGone(report.id), say("report withdrawn")))}>
                  withdraw it for good{report.reply && ", and the author's reply"}
                </button>
              </>
            ) : (
              <button type="button" disabled={busy} className={SMALL} onClick={() => setLeaving(true)}>
                withdraw your report
              </button>
            ))}
        </p>
      )}
      {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
    </article>
  );
}

export default function RefereeReports({ paperId, paperAuthorId, me, onCount }: { paperId: string; paperAuthorId: string; me: string | null; onCount?: (n: number) => void }) {
  const hidden = useHidden(); // people you muted or blocked: their reports aren't shown to you
  const [reports, setReports] = useState<RefereeReport[] | null>(null); // null: not set up, or still loading
  const [writing, setWriting] = useState(false);
  const [changing, setChanging] = useState<RefereeReport | null>(null); // the form holds the report they already filed
  const [verdict, setVerdict] = useState<Verdict>("minor");
  const [summary, setSummary] = useState("");
  const [concerns, setConcerns] = useState("");
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listReports(paperId)
      .then((list) => {
        if (cancelled) return;
        setReports(list);
        onCount?.(list?.length ?? 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [paperId, onCount]);

  if (reports === null) return null;
  const shown = reports.filter((r) => !hidden.person(r.refereeId)).length;
  const mine = reports.some((r) => r.refereeId === me);
  const isAuthor = !!me && me === paperAuthorId;
  // Nothing to read and nothing they can do: the author sees no section until someone referees it.
  if (isAuthor && reports.length === 0) return null;
  const file = async () => {
    setBusy(true);
    setError(null);
    try {
      const report = await (changing ? changeReport(changing.id, verdict, summary, concerns) : fileReport(paperId, verdict, summary, concerns));
      setReports(changing ? reports.map((r) => (r.id === report.id ? report : r)) : [...reports, report]);
      onCount?.(reports.length + (changing ? 0 : 1));
      say(changing ? "report changed" : "report filed");
      setWriting(false);
      setChanging(null);
      setSummary("");
      setConcerns("");
    } catch (e) {
      if (e instanceof NeedsName) setNaming(true);
      else setError(whatWentWrong(e, "The report couldn't be filed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="referee" aria-labelledby="referee-head" className={`locus-hair scroll-mt-8 pt-10 ${reports.length === 0 ? "mb-14 lg:mb-20" : "mb-[72px] lg:mb-[136px]"}`}>
      <div className="max-w-3xl">
      <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
        <div>
          <h2 id="referee-head" className="locus-title locus-command mt-3">
            {"\\referee"}
          </h2>
          <p className="locus-meta mt-4 text-muted">
            {shown === 0 ? "no reports yet" : shown === 1 ? "1 report" : `${shown} reports`}{" "}
            <InfoTip label="what's a report?">a signed review: a summary, the concerns, a verdict</InfoTip>
          </p>
        </div>
        {!me ? (
          <Link href="/sign-in" className={BUTTON}>
            write a report
          </Link>
        ) : isAuthor || mine || writing ? null : (
          <button type="button" onClick={() => setWriting(true)} className={BUTTON}>
            write a report
          </button>
        )}
      </div>
      {reports.length > 0 && <div className="mt-4 flex flex-col gap-5">
        {reports.map((r, i) => r.id === changing?.id || hidden.person(r.refereeId) ? null : (
          <Report key={r.id} report={r} n={i + 1} me={me} paperAuthorId={paperAuthorId} onEdit={() => (setChanging(r), setWriting(true), setVerdict(r.verdict), setSummary(r.summary), setConcerns(r.concerns))} onChange={(next) => setReports(reports.map((x) => (x.id === next.id ? next : x)))} onGone={(id) => (setReports(reports.filter((x) => x.id !== id)), onCount?.(reports.length - 1))} />
        ))}
      </div>}

      {!me || isAuthor || (mine && !changing) || !writing ? null : (
        <div className="locus-box locus-still mt-4 px-5 py-5 sm:px-7">
          <p className="font-mono text-[13px] text-muted">{"\\begin{report}"}</p>
          <label className="mt-3 block">
            <span className="font-mono text-[12px] text-muted">% what does the paper claim, in your words?</span>
            <textarea value={summary} onChange={(e) => setSummary(e.target.value.slice(0, REPORT_LIMITS.summary))} rows={4} autoFocus placeholder="The paper shows that…" className={`mt-1 ${AREA}`} />
          </label>
          <label className="mt-3 block">
            <span className="font-mono text-[12px] text-muted">% concerns: gaps, errors, what would have to change (optional)</span>
            <textarea value={concerns} onChange={(e) => setConcerns(e.target.value.slice(0, REPORT_LIMITS.concerns))} rows={4} placeholder="In the proof of Lemma 2, …" className={`mt-1 ${AREA}`} />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[12.5px]">
            <span className="mr-1 text-muted">verdict</span>
            {(Object.keys(VERDICTS) as Verdict[]).map((v) => (
              <button key={v} type="button" onClick={() => setVerdict(v)} aria-pressed={verdict === v} className="border px-2.5 py-1 transition-colors" style={verdict === v ? { color: hueVar(VERDICTS[v].color), borderColor: hueVar(VERDICTS[v].color) } : { color: "var(--color-muted)", borderColor: "var(--color-rule)" }}>
                {VERDICTS[v].label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={file} disabled={busy || summary.trim().length < REPORT_LIMITS.summaryMin} className={PRIMARY}>
              {busy ? <><Rose label={null} /> filing</> : changing ? "keep the change" : "file the report"}
            </button>
            <button type="button" onClick={() => (setWriting(false), changing && (setChanging(null), setSummary(""), setConcerns("")))} className={SMALL}>
              cancel
            </button>
            <span className={HINT}>% signed and public</span>
          </div>
          {naming && <NameFirst className="mt-4" onCancel={() => setNaming(false)} then={() => (setNaming(false), file())} />}
          <p className="mt-3 font-mono text-[13px] text-muted">{"\\end{report}"}</p>
          {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
        </div>
      )}
      </div>
    </section>
  );
}
