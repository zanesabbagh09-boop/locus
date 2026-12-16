"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import { fieldColor, fieldMark } from "@/lib/fields";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleGazette } from "@/lib/dots/demo";
import { shortCount } from "@/lib/count";
import { gazetteEmail, gazetteOf, roman, weekAfter, weekBefore, weekFromKey, weekOf, type GazetteIssue, type Week } from "@/lib/gazette";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { gazetteMail, subscribeToGazette, unsubscribeFromGazette, type GazetteMail } from "@/lib/social/gazetteMail";
import Rose from "@/components/Rose";

// \gazette: one week on locus as an issue of a paper, set like the front matter of an old journal: a masthead
// with its volume and number, a lead paragraph (written from the week's counts), then what was published,
// stated, asked, posed, settled, accepted and refereed, each with dotted leaders out to who did it. Nobody
// edits it: the site writes it. Any past week has its own issue (/gazette/2026-w49). It can be copied whole
// as an email.
// Under the masthead, the week drawn: seven columns, monday to sunday; a dot a paper and a ring an idea, each in
// its field's color.
//
// Scale: a section lists its first LINES and says how many more there were; on a busy week a mark in the drawing
// stands for many. ?demo=N (development) is a made-up week of N papers.

const LINES = 12; // lines a section lists
const TALL = 8; // marks in a day's column, at most
const DAY = 86_400_000;
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

type DayMarks = { papers: (string | null)[]; ideas: (string | null)[]; nPapers: number; nIdeas: number }; // the marks' colors (null: not known one by one)
// The week, drawn. `days`: monday first.
function WeekDots({ days }: { days: DayMarks[] }) {
  const tallest = Math.max(1, ...days.map((d) => d.nPapers + d.nIdeas));
  const per = Math.max(1, Math.ceil(tallest / TALL));
  const papers = days.reduce((a, d) => a + d.nPapers, 0);
  const ideas = days.reduce((a, d) => a + d.nIdeas, 0);
  return (
    <figure className="mt-10">
      <figcaption className="locus-eyebrow">the week · a dot a paper, a ring an idea{per > 1 ? ` · a mark every ${shortCount(per)}` : ""}</figcaption>
      <div role="img" aria-label={`${papers.toLocaleString()} papers and ${ideas.toLocaleString()} ideas, a day at a time`} className="mt-4 grid h-[104px] grid-cols-7 items-end border-b border-rule pb-2">
        {days.map((d, i) => {
          const full = d.nPapers ? Math.max(1, Math.round(d.nPapers / per)) : 0;
          const rings = d.nIdeas ? Math.max(1, Math.round(d.nIdeas / per)) : 0;
          return (
            <span key={i} className="flex flex-col-reverse items-center gap-[4px]">
              {full + rings === 0 && <span className="h-[3px] w-[3px] rounded-full bg-faint" />}
              {Array.from({ length: Math.min(TALL, full) }, (_, k) => (
                <span key={`p${k}`} className="h-[7px] w-[7px] rounded-full" style={{ background: (per === 1 && d.papers[k]) || "var(--color-paper)" }} />
              ))}
              {Array.from({ length: Math.min(Math.max(0, TALL - full), rings) }, (_, k) => (
                <span key={`i${k}`} className="h-[7px] w-[7px] rounded-full border-[1.5px]" style={{ borderColor: (per === 1 && d.ideas[k]) || "var(--color-muted)" }} />
              ))}
            </span>
          );
        })}
      </div>
      <p className="locus-meta mt-2 grid grid-cols-7 text-center text-muted">
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </p>
    </figure>
  );
}
// "and 31 more": what a section left out.
const Rest = ({ n, what }: { n: number; what: string }) => (n > 0 ? <li className="locus-meta py-1.5 text-muted">% and {n.toLocaleString()} more {what}</li> : null);

const clock = () => Date.now();
const longDay = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const RULE = "locus-eyebrow mt-12 border-t border-rule pt-5";

// One line of the contents: what it is, dots, who.
function Entry({ href, children, who, mark }: { href: string; children: ReactNode; who?: string; mark?: ReactNode }) {
  return (
    <li className="flex items-baseline gap-2 py-1.5">
      {mark}
      <Link href={href} className="min-w-0 text-[17.5px] leading-snug text-paper underline-offset-4 [overflow-wrap:anywhere] hover:underline">
        <span className="line-clamp-2">{children}</span>
      </Link>
      <span aria-hidden="true" className="min-w-6 flex-1 -translate-y-1 border-b border-dotted border-rule-strong" />
      {who && <span className="locus-meta shrink-0 text-muted">{who}</span>}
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
  const { week } = shown;
  const demo = useDemo(); // ?demo=N: a made-up week of N papers (null: the real week)
  const [made, setMade] = useState<SampleGazette | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && demo !== null && week) import("@/lib/dots/demo").then((m) => setMade(m.sampleGazette(demo, week.start, LINES))).catch(() => {});
  }, [demo, week]);
  const sample = made !== null;
  // (the made-up week replaces what was published and said; the rest of the issue is left out of it)
  const issue: GazetteIssue | null = shown.issue && made ? { ...shown.issue, papers: made.papers, ideas: made.ideas, theorems: [], posed: [], settled: [], accepted: [], reports: [], lists: [], newcomers: [], top: [], candle: { minutes: 0, people: 0 }, lead: made.lead, quiet: made.totals.papers === 0 } : shown.issue;
  const totals = made ? made.totals : { papers: issue?.papers.length ?? 0, ideas: issue?.ideas.length ?? 0 };
  // the week a day at a time, monday first: each paper and idea in its field's color (or, in a made-up week, only how many)
  const days: DayMarks[] = Array.from({ length: 7 }, (_, d) => {
    const on = (ms: number) => !!week && Math.floor((ms - week.start) / DAY) === d;
    if (made) return { papers: [], ideas: [], nPapers: made.days[d].papers, nIdeas: made.days[d].ideas };
    const papers = (issue?.papers ?? []).filter((p) => on(p.publishedAt)).map((p) => fieldMark(p.field));
    const ideas = (issue?.ideas ?? []).filter((i) => on(i.createdAt)).map((i) => fieldMark(i.field));
    return { papers, ideas, nPapers: papers.length, nIdeas: ideas.length };
  });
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
    <>
    <SiteHeader active="gazette" />
    <main className="flex-1 bg-ink text-paper">
      <section className="locus-wrap max-w-[960px]! pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
        {!(issue && week) && (
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\gazette"}</span>
          </p>
        )}
        {asked === null && (
          <>
            <h1 className="locus-head mt-4">no such issue.</h1>
            <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-5 text-muted">
              % there&apos;s one a week.
              <Link href="/gazette" className="locus-arrow text-paper">
                this week&apos;s <span className="locus-arr">→</span>
              </Link>
            </p>
          </>
        )}
        {asked !== null && data !== null && (data === undefined || !week) && <Waiting className="mt-10">% going to press…</Waiting>}
        {data === null && <LoadError what="this week's issue" onRetry={retry} className="mt-8" />}
        {issue && week && (
          <article>
            <header>
              <p className="locus-eyebrow">
                <span className="normal-case tracking-normal">{"\\gazette"}</span> · vol. {roman(issue.volume)}, no. {issue.no} · {dated} · price: nothing
                {sample && " (sample)"}
              </p>
              <h1 className="locus-head mt-4">the locus gazette.</h1>
              <p className="locus-meta mt-4 text-muted">
                % written by the site, every monday
                {shown.last && !sample && ". quiet week: this is the last issue with news"}
              </p>
            </header>

            {future ? (
              <p className="locus-meta mt-[72px] border-t border-rule pt-6 text-muted">% this issue hasn&apos;t been written yet. it goes to press on {longDay(week.start).toLowerCase()}.</p>
            ) : (
              <>
                {!issue.quiet && <WeekDots days={days} />}
                <p className="mt-10 max-w-[60ch] text-[clamp(19px,1rem+0.5vw,23px)] leading-[1.45] text-paper">
                  {current && issue.quiet ? "Nothing has been published or asked this week so far." : issue.lead}
                  {current && !issue.quiet && " The week isn't over."}
                </p>

                {issue.papers.length > 0 && (
                  <>
                    <h2 className={RULE}>papers · {shortCount(totals.papers)}</h2>
                    <ol className="mt-3">
                      {issue.papers.slice(0, LINES).map((p) => (
                        <Entry key={p.id} href={`/p/${p.slug}`} who={`${p.authorName}, ${p.field.toLowerCase()}`} mark={<span aria-hidden="true" className="h-2 w-2 shrink-0 translate-y-[-2px] rounded-full" style={{ background: fieldColor(p.field) }} />}>
                          <MathText inline text={p.title || "Untitled"} />
                        </Entry>
                      ))}
                      <Rest n={totals.papers - Math.min(LINES, issue.papers.length)} what="papers" />
                    </ol>
                  </>
                )}
                {issue.theorems.length > 0 && (
                  <>
                    <h2 className={RULE}>results stated · {issue.theorems.length}</h2>
                    <ol className="mt-3">
                      {issue.theorems.slice(0, LINES).map((t) => (
                        <Entry key={`${t.paper.id}:${t.n}`} href={`/p/${t.paper.slug}/card/${t.n}`} who={t.paper.authorName}>
                          <b className="font-normal italic">
                            {t.env}
                            {t.title ? ` (${t.title})` : ""}.
                          </b>{" "}
                          <MathText inline text={t.tex} />
                        </Entry>
                      ))}
                      <Rest n={issue.theorems.length - LINES} what="results" />
                    </ol>
                  </>
                )}
                {issue.ideas.length > 0 && (
                  <>
                    <h2 className={RULE}>ideas and questions · {shortCount(totals.ideas)}</h2>
                    <ol className="mt-3">
                      {issue.ideas.slice(0, LINES).map((i) => (
                        <Entry key={i.id} href={`/#post-${i.id}`} who={i.authorName}>
                          <MathText inline text={i.body} />
                        </Entry>
                      ))}
                      <Rest n={totals.ideas - Math.min(LINES, issue.ideas.length)} what="ideas" />
                    </ol>
                  </>
                )}
                {issue.posed.length + issue.settled.length > 0 && (
                  <>
                    <h2 className={RULE}>problems</h2>
                    <ol className="mt-3">
                      {issue.settled.slice(0, LINES).map((x) => (
                        <Entry key={`s${x.problem.no}`} href={`/problems#problem-${x.problem.no}`} who={x.by ? `settled by ${x.by.authorName}` : "settled"} mark={<span className="locus-meta shrink-0 text-paper">∎ {x.problem.status}</span>}>
                          <b className="font-normal italic">Problem {x.problem.no}.</b> <MathText inline text={x.idea.body} />
                        </Entry>
                      ))}
                      {issue.posed.slice(0, LINES).map((x) => (
                        <Entry key={`p${x.problem.no}`} href={`/problems#problem-${x.problem.no}`} who={`posed by ${x.idea.authorName}`}>
                          <b className="font-normal italic">Problem {x.problem.no}.</b> <MathText inline text={x.idea.body} />
                        </Entry>
                      ))}
                      <Rest n={Math.max(0, issue.settled.length - LINES) + Math.max(0, issue.posed.length - LINES)} what="problems" />
                    </ol>
                  </>
                )}
                {issue.accepted.length + issue.reports.length > 0 && (
                  <>
                    <h2 className={RULE}>from the journals</h2>
                    <ol className="mt-3">
                      {issue.accepted.slice(0, LINES).map((a) => (
                        <Entry key={`${a.journal.id}:${a.paper.id}`} href={`/j/${a.journal.slug}`} who={`ed. ${a.journal.editorName}`}>
                          <i>{a.journal.name}</i> accepted <MathText inline text={a.paper.title || "Untitled"} />
                        </Entry>
                      ))}
                      {issue.reports.slice(0, LINES).map((r, n) => (
                        <Entry key={n} href={`/p/${r.paper.slug}#referee`} who={`${r.referee}, ${r.verdict}`}>
                          A referee&apos;s report on <MathText inline text={r.paper.title || "Untitled"} />
                        </Entry>
                      ))}
                      <Rest n={Math.max(0, issue.accepted.length - LINES) + Math.max(0, issue.reports.length - LINES)} what="from the journals" />
                    </ol>
                  </>
                )}
                {issue.lists.length > 0 && (
                  <>
                    <h2 className={RULE}>reading lists</h2>
                    <ol className="mt-3">
                      {issue.lists.slice(0, LINES).map((l) => (
                        <Entry key={l.id} href={`/l/${l.slug}`} who={`${l.ownerName}, ${l.paperIds.length} ${l.paperIds.length === 1 ? "paper" : "papers"}`}>
                          {l.title}
                        </Entry>
                      ))}
                      <Rest n={issue.lists.length - LINES} what="lists" />
                    </ol>
                  </>
                )}
                {(issue.top.length > 0 || issue.candle.minutes > 0 || issue.newcomers.length > 0) && (
                  <>
                    <h2 className={RULE}>notices</h2>
                    <div className="mt-4 grid gap-x-10 gap-y-6 text-[16.5px] leading-7 text-soft sm:grid-cols-3">
                      {issue.top.length > 0 && (
                        <div>
                          <p className="locus-eyebrow">most upvoted</p>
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
                          <p className="locus-eyebrow">by candlelight</p>
                          <p className="mt-1.5">
                            {issue.candle.minutes} minutes of writing in the scriptorium, by {issue.candle.people} {issue.candle.people === 1 ? "person" : "people"}.
                          </p>
                        </div>
                      )}
                      {issue.newcomers.length > 0 && (
                        <div>
                          <p className="locus-eyebrow">new here</p>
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
                  <p className="locus-meta mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
                    % nothing to report{current ? " yet" : ""}.
                    <Link href="/create" className="locus-arrow text-paper">
                      {current ? "be this week's front page" : "be the next front page"} <span className="locus-arr">→</span>
                    </Link>
                  </p>
                )}
              </>
            )}

            {mail !== "off" && (
              <p className="locus-meta mt-12 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
                {mail === "signed-out" ? (
                  <>
                    % want it in your inbox every monday?
                    <Link href="/sign-in" className="locus-arrow text-paper">
                      sign in <span className="locus-arr">→</span>
                    </Link>
                  </>
                ) : (
                  <>
                    {mail === "yes" ? "% it's emailed to you every monday. " : "% want it in your inbox every monday? "}
                    <button type="button" onClick={toggleMail} disabled={mailBusy} className="locus-control">
                      {mailBusy ? <Rose /> : mail === "yes" ? "stop sending it" : "email it to me"}
                    </button>
                  </>
                )}
              </p>
            )}
            <footer className="locus-meta mt-12 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3 border-t border-rule pt-5">
              <span className="flex gap-5">
                <Link href={`/gazette/${weekBefore(week).key}`} className="locus-control">
                  ← the week before
                </Link>
                {!current && !future && (
                  <Link href={`/gazette/${weekAfter(week).key}`} className="locus-control">
                    the week after →
                  </Link>
                )}
                {!current && (
                  <Link href={shown.last && today !== null ? `/gazette/${weekOf(today).key}` : "/gazette"} className="locus-control">
                    this week
                  </Link>
                )}
              </span>
              {!future && (
                <span className="flex gap-5">
                  <button type="button" onClick={email} className="locus-control" title="Copies the issue, formatted, to paste into an email or a newsletter">
                    {copied ? "copied ✓" : "copy it as an email"}
                  </button>
                  <a href={`mailto:?subject=${encodeURIComponent(gazetteEmail(issue, "https://locus.pub", dated).subject)}&body=${encodeURIComponent(gazetteEmail(issue, "https://locus.pub", dated).text.slice(0, 1700))}`} className="locus-control">
                    send it to someone
                  </a>
                </span>
              )}
            </footer>
          </article>
        )}
      </section>
    </main>
    </>
  );
}

export default function GazettePage() {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader active="gazette" />
          <main className="flex-1 bg-ink text-paper">
            <Rose size="page" className="mt-24" />
          </main>
        </>
      }
    >
      <Content />
    </Suspense>
  );
}
