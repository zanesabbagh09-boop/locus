"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import LocusMark from "@/components/LocusMark";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import { HINT } from "@/components/panelUi";
import { fieldColor } from "@/lib/fields";
import { gazetteEmail, gazetteOf, roman, weekAfter, weekBefore, weekFromKey, weekOf, type GazetteIssue, type Week } from "@/lib/gazette";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { PROBLEM_COLORS } from "@/lib/social/problems";
import { gazetteMail, subscribeToGazette, unsubscribeFromGazette, type GazetteMail } from "@/lib/social/gazetteMail";
import { hueVar } from "@/lib/locus/dayColor";

// \gazette: one week on locus as an issue of a paper, set like the front matter of an old journal: a masthead
// with its volume and number, a lead paragraph (written from the week's counts), then what was published,
// stated, asked, posed, settled, accepted and refereed, each with dotted leaders out to who did it. Nobody
// edits it: the site writes it. Any past week has its own issue (/gazette/2026-w49). It can be copied whole
// as an email.

const clock = () => Date.now();
const longDay = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const RULE = "mt-10 flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.22em] text-muted before:h-px before:flex-1 before:bg-rule-strong after:h-px after:flex-1 after:bg-rule-strong";

// One line of the contents: what it is, dots, who.
function Entry({ href, children, who, mark }: { href: string; children: ReactNode; who?: string; mark?: ReactNode }) {
  return (
    <li className="flex items-baseline gap-2 py-1.5">
      {mark}
      <Link href={href} className="min-w-0 text-[17.5px] leading-snug text-paper underline-offset-4 [overflow-wrap:anywhere] hover:underline">
        <span className="line-clamp-2">{children}</span>
      </Link>
      <span aria-hidden="true" className="min-w-6 flex-1 -translate-y-1 border-b border-dotted border-rule-strong" />
      {who && <span className="shrink-0 font-mono text-[12px] text-muted">{who}</span>}
    </li>
  );
}

// Which issue to show. A week that was asked for by its address: that one. Otherwise this week's, unless
// nothing has happened in it yet: then the last issue that has news in it (`last`, and the page says so).
function issueFor(asked: Week | null | undefined, today: number | null, data: LocusData | null | undefined): { week: Week | null; issue: GazetteIssue | null; last: boolean } {
  if (asked) return { week: asked, issue: data ? gazetteOf(data, asked) : null, last: false };
  if (asked === null || today === null) return { week: null, issue: null, last: false };
  const now = weekOf(today);
  if (!data) return { week: now, issue: null, last: false };
  const first = gazetteOf(data, now);
  if (!first.quiet) return { week: now, issue: first, last: false };
  let back = now;
  for (let n = 0; n < 12; n++) {
    back = weekBefore(back);
    const earlier = gazetteOf(data, back);
    if (!earlier.quiet) return { week: back, issue: earlier, last: true };
  }
  return { week: now, issue: first, last: false };
}

function Content() {
  const params = useParams<{ week?: string }>();
  const [data, setData] = useState<LocusData | null | undefined>(undefined);
  const [today, setToday] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [mail, setMail] = useState<GazetteMail>("off"); // is it emailed to you? ("off": this site doesn't send it)
  const [mailBusy, setMailBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    gazetteMail().then((m) => !cancelled && setMail(m), () => {});
    return () => {
      cancelled = true;
    };
  }, []);
  async function toggleMail() {
    if (mailBusy) return;
    setMailBusy(true);
    try {
      if (mail === "yes") await unsubscribeFromGazette();
      else await subscribeToGazette();
      setMail(await gazetteMail());
    } catch {
      setMail(await gazetteMail().catch(() => "off" as const));
    } finally {
      setMailBusy(false);
    }
  }
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const frame = requestAnimationFrame(() => setToday(clock()));
    loadLocus(attempt > 0)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [attempt]);
  const retry = () => {
    setData(undefined);
    setAttempt((n) => n + 1);
  };
  const asked = useMemo(() => (params.week ? weekFromKey(params.week) : undefined), [params.week]); // undefined: this week. null: not a week
  const shown = useMemo(() => issueFor(asked, today, data), [asked, today, data]);
  const { week, issue } = shown;
  const dated = week ? `week of ${longDay(week.start)}` : "";
  const future = !!week && today !== null && week.start > today;
  const current = !!week && today !== null && week.start <= today && today < week.end;
  const email = () => {
    if (!issue) return;
    const mail = gazetteEmail(issue, window.location.origin, dated);
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    };
    // as formatted text where the browser can (it pastes into a mail program as it looks here), as plain text where it can't
    try {
      navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([mail.html], { type: "text/html" }), "text/plain": new Blob([mail.text], { type: "text/plain" }) })]).then(done, () => navigator.clipboard.writeText(mail.text).then(done, () => {}));
    } catch {
      navigator.clipboard?.writeText(mail.text).then(done, () => {});
    }
  };

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="gazette" />
      <section className="mx-auto max-w-[980px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[13px] text-muted">{"\\gazette"}</p>
        {asked === null && (
          <>
            <h1 className="mt-5 text-5xl leading-none">no such issue.</h1>
            <p className={`mt-4 ${HINT}`}>
              % issues are numbered by week, like /gazette/2026-w49.{" "}
              <Link href="/gazette" className="text-accent underline-offset-4 hover:underline">
                this week&apos;s →
              </Link>
            </p>
          </>
        )}
        {asked !== null && data !== null && (data === undefined || !week) && <Waiting className="mt-10">% going to press…</Waiting>}
        {data === null && <LoadError what="this week's issue" onRetry={retry} className="mt-8" />}
        {issue && week && shown.last && <p className={`mt-5 ${HINT}`}>% nothing has happened yet this week. this is the last issue with news in it.</p>}
        {issue && week && (
          <article className="mt-6">
            <header className="border-y-4 border-double border-rule-strong py-5 text-center">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 font-mono text-[11.5px] uppercase tracking-[0.18em] text-muted">
                <span>
                  Vol. {roman(issue.volume)} · No. {issue.no}
                </span>
                <span>{dated}</span>
                <span>price: nothing</span>
              </p>
              <LocusMark size={44} label={null} className="mx-auto mt-4 text-paper" />
              <h1 className="mt-3 text-[44px] leading-none tracking-[0.03em] md:text-7xl" style={{ fontVariantCaps: "small-caps" }}>
                The Locus Gazette
              </h1>
              <p className="mt-3 font-mono text-[12px] text-muted">% a week on locus, as a paper. nobody edits it: the site writes it every monday.</p>
            </header>

            {future ? (
              <p className="mt-10 text-center text-[20px] text-soft">This issue hasn&apos;t been written yet. It goes to press on {longDay(week.start)}.</p>
            ) : (
              <>
                <p className="mx-auto mt-8 max-w-[44rem] text-[21px] leading-9 text-paper first-letter:float-left first-letter:mr-2 first-letter:mt-1 first-letter:text-[64px] first-letter:leading-[0.8] first-letter:text-accent">
                  {current && issue.quiet ? "A quiet week so far. Nothing has been published, nothing asked." : issue.lead}
                  {current && !issue.quiet && " The week isn't over."}
                </p>

                {issue.papers.length > 0 && (
                  <>
                    <h2 className={RULE}>Papers</h2>
                    <ol className="mt-3">
                      {issue.papers.map((p) => (
                        <Entry key={p.id} href={`/p/${p.slug}`} who={`${p.authorName} · ${p.field.toLowerCase()}`} mark={<span aria-hidden="true" className="h-2 w-2 shrink-0 translate-y-[-2px] rounded-full" style={{ background: fieldColor(p.field) }} />}>
                          <MathText inline text={p.title || "Untitled"} />
                        </Entry>
                      ))}
                    </ol>
                  </>
                )}
                {issue.theorems.length > 0 && (
                  <>
                    <h2 className={RULE}>Results stated</h2>
                    <ol className="mt-3">
                      {issue.theorems.slice(0, 12).map((t) => (
                        <Entry key={`${t.paper.id}:${t.n}`} href={`/p/${t.paper.slug}/card/${t.n}`} who={t.paper.authorName}>
                          <b className="font-normal italic">
                            {t.env}
                            {t.title ? ` (${t.title})` : ""}.
                          </b>{" "}
                          <MathText inline text={t.tex} />
                        </Entry>
                      ))}
                    </ol>
                  </>
                )}
                {issue.ideas.length > 0 && (
                  <>
                    <h2 className={RULE}>Ideas and questions</h2>
                    <ol className="mt-3">
                      {issue.ideas.slice(0, 12).map((i) => (
                        <Entry key={i.id} href={`/#post-${i.id}`} who={i.authorName}>
                          <MathText inline text={i.body} />
                        </Entry>
                      ))}
                    </ol>
                  </>
                )}
                {issue.posed.length + issue.settled.length > 0 && (
                  <>
                    <h2 className={RULE}>Problems</h2>
                    <ol className="mt-3">
                      {issue.settled.map((x) => (
                        <Entry key={`s${x.problem.no}`} href={`/problems#problem-${x.problem.no}`} who={x.by ? `settled by ${x.by.authorName}` : "settled"} mark={<span className="shrink-0 font-mono text-[12px]" style={{ color: hueVar(PROBLEM_COLORS[x.problem.status]) }}>∎ {x.problem.status}</span>}>
                          <b className="font-normal italic">Problem {x.problem.no}.</b> <MathText inline text={x.idea.body} />
                        </Entry>
                      ))}
                      {issue.posed.map((x) => (
                        <Entry key={`p${x.problem.no}`} href={`/problems#problem-${x.problem.no}`} who={`posed by ${x.idea.authorName}`}>
                          <b className="font-normal italic">Problem {x.problem.no}.</b> <MathText inline text={x.idea.body} />
                        </Entry>
                      ))}
                    </ol>
                  </>
                )}
                {issue.accepted.length + issue.reports.length > 0 && (
                  <>
                    <h2 className={RULE}>From the journals</h2>
                    <ol className="mt-3">
                      {issue.accepted.map((a) => (
                        <Entry key={`${a.journal.id}:${a.paper.id}`} href={`/j/${a.journal.slug}`} who={`ed. ${a.journal.editorName}`}>
                          <i>{a.journal.name}</i> accepted <MathText inline text={a.paper.title || "Untitled"} />
                        </Entry>
                      ))}
                      {issue.reports.map((r, n) => (
                        <Entry key={n} href={`/p/${r.paper.slug}#referee`} who={`${r.referee} · ${r.verdict}`}>
                          A referee&apos;s report on <MathText inline text={r.paper.title || "Untitled"} />
                        </Entry>
                      ))}
                    </ol>
                  </>
                )}
                {issue.lists.length > 0 && (
                  <>
                    <h2 className={RULE}>Reading lists</h2>
                    <ol className="mt-3">
                      {issue.lists.map((l) => (
                        <Entry key={l.id} href={`/l/${l.slug}`} who={`${l.ownerName} · ${l.paperIds.length} ${l.paperIds.length === 1 ? "paper" : "papers"}`}>
                          {l.title}
                        </Entry>
                      ))}
                    </ol>
                  </>
                )}
                {(issue.top.length > 0 || issue.candle.minutes > 0 || issue.newcomers.length > 0) && (
                  <>
                    <h2 className={RULE}>Notices</h2>
                    <div className="mt-4 grid gap-x-10 gap-y-6 text-[16.5px] leading-7 text-soft sm:grid-cols-3">
                      {issue.top.length > 0 && (
                        <div>
                          <p className="font-mono text-[12px] text-muted">most upvoted</p>
                          <ol className="mt-1.5 list-decimal pl-5">
                            {issue.top.map((t) => (
                              <li key={t.href}>
                                <Link href={t.href} className="line-clamp-2 text-paper underline-offset-4 hover:underline">
                                  <MathText inline text={t.title} />
                                </Link>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                      {issue.candle.minutes > 0 && (
                        <div>
                          <p className="font-mono text-[12px] text-muted">by candlelight</p>
                          <p className="mt-1.5">
                            {issue.candle.minutes} minutes of writing in the scriptorium, by {issue.candle.people} {issue.candle.people === 1 ? "person" : "people"}.
                          </p>
                        </div>
                      )}
                      {issue.newcomers.length > 0 && (
                        <div>
                          <p className="font-mono text-[12px] text-muted">new here</p>
                          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                            {issue.newcomers.slice(0, 8).map((who) => (
                              <li key={who.id}>
                                <Link href={`/u/${who.id}`} className="flex items-center gap-1.5 text-paper underline-offset-4 hover:underline">
                                  <CrestMark seed={who.id} size={20} />
                                  {who.name}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </>
                )}
                {issue.quiet && (
                  <p className={`mt-8 text-center ${HINT}`}>
                    % nothing to report{current ? " yet" : ""}.{" "}
                    <Link href="/create" className="text-accent underline-offset-4 hover:underline">
                      {current ? "write something, and be this week's front page →" : "write something, and be on the next front page →"}
                    </Link>
                  </p>
                )}
              </>
            )}

            {mail !== "off" && (
              <p className="mt-12 text-center font-mono text-[12.5px] text-muted">
                {mail === "signed-out" ? (
                  <>
                    % want it in your inbox every monday?{" "}
                    <Link href="/sign-in" className="text-accent underline-offset-4 hover:underline">
                      sign in →
                    </Link>
                  </>
                ) : (
                  <>
                    {mail === "yes" ? "% it's emailed to you every monday. " : "% want it in your inbox every monday? "}
                    <button type="button" onClick={toggleMail} disabled={mailBusy} className="text-accent underline-offset-4 hover:underline">
                      {mailBusy ? "…" : mail === "yes" ? "stop sending it" : "email it to me"}
                    </button>
                  </>
                )}
              </p>
            )}
            <footer className="mt-12 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3 border-t-4 border-double border-rule-strong pt-4 font-mono text-[12.5px]">
              <span className="flex gap-5">
                <Link href={`/gazette/${weekBefore(week).key}`} className="text-accent underline-offset-4 hover:underline">
                  ← the week before
                </Link>
                {!current && !future && (
                  <Link href={`/gazette/${weekAfter(week).key}`} className="text-accent underline-offset-4 hover:underline">
                    the week after →
                  </Link>
                )}
                {!current && (
                  <Link href={shown.last && today !== null ? `/gazette/${weekOf(today).key}` : "/gazette"} className="text-muted underline-offset-4 hover:text-paper hover:underline">
                    this week
                  </Link>
                )}
              </span>
              {!future && (
                <span className="flex gap-5">
                  <button type="button" onClick={email} className="text-accent underline-offset-4 hover:underline" title="Copies the issue, formatted, to paste into an email or a newsletter">
                    {copied ? "copied ✓" : "copy it as an email"}
                  </button>
                  <a href={`mailto:?subject=${encodeURIComponent(gazetteEmail(issue, "https://locus.pub", dated).subject)}&body=${encodeURIComponent(gazetteEmail(issue, "https://locus.pub", dated).text.slice(0, 1700))}`} className="text-muted underline-offset-4 hover:text-paper hover:underline">
                    send it to someone
                  </a>
                </span>
              )}
            </footer>
          </article>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

export default function GazettePage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-ink" />}>
      <Content />
    </Suspense>
  );
}
