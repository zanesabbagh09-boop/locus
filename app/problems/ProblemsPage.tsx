"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { texToPlain } from "@/lib/tex/plain";
import Ceremony from "@/components/Ceremony";
import { FEATURES } from "@/lib/features";
import { markSeen } from "@/lib/locus/seen";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import Avatar from "@/components/Avatar";
import { BUTTON, ERROR, HINT, PRIMARY } from "@/components/panelUi";

import { createClient } from "@/lib/supabase/client";
import { getIdeasByIds, postIdea, IDEA_MAX_LENGTH, type Idea } from "@/lib/ideas";
import { getPublicationBySlug, getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { avatarsFor } from "@/lib/profile/avatar";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleProblems } from "@/lib/dots/demo";
import { shortCount } from "@/lib/count";
import { listCredences, median, setCredence, type Credence } from "@/lib/social/credence";
import { listProblems, poseProblem, settleProblem, slugFromLink, withdrawProblem, type Problem, type ProblemStatus } from "@/lib/social/problems";
import Rose from "@/components/Rose";
import { nearLimit } from "@/components/CharCount";

// \problems: the wall of open problems. A problem is an idea its author has posed as one: it has a number
// (given once), a status stamped on it, and, once someone settles it, the paper that did and who wrote it.
// Posing one here shares it as an idea too, so it is discussed and upvoted on Discover like any other.

const STATUSES: ProblemStatus[] = ["open", "proved", "refuted"];
const PAGE = 8; // problems shown, and how many more a press adds
const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();

// The status, stamped like ink.
function Stamp({ status }: { status: ProblemStatus }) {
  return <span className={`inline-block -rotate-2 border-2 border-paper px-2 py-0.5 font-mono text-[11px] uppercase leading-none tracking-[0.26em] ${status === "open" ? "text-paper" : "bg-paper text-ink"}`}>{status}</span>;
}

// The wall, drawn: a mark a problem in the order they were posed, in its field's color. A ring is open; a full
// dot is settled. Pressing one goes to it. Past WALL problems a mark stands for many, and isn't pressed.
const WALL = 360;
function Wall({ marks, open, settled, onGo }: { marks: { no: number; color: string; settled: boolean }[] | null; open: number; settled: number; onGo: (no: number) => void }) {
  const total = open + settled;
  const per = marks ? 1 : Math.ceil(total / WALL);
  const full = Math.round(settled / per);
  const many = marks ? [] : Array.from({ length: Math.round(total / per) }, (_, i) => i < full);
  return (
    <figure className="mt-10">
      <figcaption className="locus-eyebrow">the wall · {per === 1 ? "a mark a problem" : `a mark every ${shortCount(per)}`} · a ring is open, a dot is settled</figcaption>
      <div className="mt-4 flex flex-wrap gap-[5px] border-b border-rule pb-5">
        {marks
          ? marks.map((m) => (
              <a
                key={m.no}
                href={`#problem-${m.no}`}
                onClick={(e) => {
                  e.preventDefault();
                  onGo(m.no);
                }}
                title={`problem ${m.no}${m.settled ? ", settled" : ", open"}`}
                aria-label={`Problem ${m.no}, ${m.settled ? "settled" : "open"}`}
                className="flex h-4 w-4 items-center justify-center transition-transform hover:scale-150 motion-reduce:transition-none"
              >
                <span className="block h-[9px] w-[9px] rounded-full" style={m.settled ? { background: m.color } : { border: `1.5px solid ${m.color}` }} />
              </a>
            ))
          : many.map((isSettled, i) => <span key={i} aria-hidden="true" className={`block h-[7px] w-[7px] rounded-full ${isSettled ? "bg-paper" : "border border-muted"}`} />)}
      </div>
    </figure>
  );
}

// What the room thinks: everyone's "how likely is this true", as a spread, its middle, and your own slider.
function CredenceRow({ values, mine, open, signedIn, onSet }: { values: number[]; mine: number | null; open: boolean; signedIn: boolean; onSet: (value: number) => Promise<void> }) {
  const [draft, setDraft] = useState<number | null>(null); // while the slider moves
  const [unsaved, setUnsaved] = useState(false); // the last one didn't reach the server
  const commit = () => {
    if (draft === null) return;
    setUnsaved(false);
    onSet(draft).catch(() => setUnsaved(true));
    setDraft(null);
  };
  const bins = Array.from({ length: 10 }, (_, k) => values.filter((v) => Math.min(9, Math.floor(v / 10)) === k).length);
  const most = Math.max(1, ...bins);
  const mid = median(values);
  const shown = draft ?? mine;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-3 font-mono text-[12.5px] text-muted">
      <span className="text-muted">credence</span>
      <svg width="74" height="22" viewBox="0 0 74 22" role="img" aria-label="How the room is spread, from certainly false (left) to certainly true (right)">
        {bins.map((n, k) => (
          <rect key={k} x={k * 7.4 + 0.7} y={21 - Math.max(1.5, (n / most) * 20)} width="6" height={Math.max(1.5, (n / most) * 20)} fill={n ? "var(--color-accent)" : "var(--color-rule)"} opacity={n ? 0.9 : 1} />
        ))}
      </svg>
      <span>
        {mid === null ? "no one has said yet" : (
          <>
            the room{open ? "" : " said"}: <span className="text-paper">{mid}%</span> true, {values.length} {values.length === 1 ? "voice" : "voices"}
          </>
        )}
      </span>
      {open && signedIn && (
        <label className="ml-auto flex items-center gap-2.5">
          <span>you{shown === null ? "?" : ":"}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={shown ?? 50}
            onChange={(e) => setDraft(Number(e.target.value))}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
            aria-label="How likely you think it's true, from 0 to 100"
            className="w-32 accent-[var(--color-paper)]"
          />
          <span className="w-9 tabular-nums text-paper">{shown === null ? "—" : `${shown}%`}</span>
        </label>
      )}
      {!open && mine !== null && <span className="ml-auto">you said {mine}%</span>}
      {unsaved && (
        <p role="alert" className="w-full text-right text-error">
          % couldn&apos;t save that. try again.
        </p>
      )}
    </div>
  );
}

function ProblemBox({
  problem,
  idea,
  paper,
  avatars,
  mine,
  onChange,
  onGone,
  credence,
}: {
  problem: Problem;
  idea: Idea;
  paper: PublicationSummary | null; // the paper that settled it
  avatars: Record<string, string>;
  mine: boolean;
  onChange: (p: Problem, paper: PublicationSummary | null) => void;
  onGone: (no: number) => void;
  credence: { values: number[]; mine: number | null; signedIn: boolean; onSet: (value: number) => Promise<void> } | null; // null: credences aren't set up
}) {
  const [settling, setSettling] = useState(false);
  const [verdict, setVerdict] = useState<"proved" | "refuted">("proved");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sure, setSure] = useState<"withdraw" | "reopen" | null>(null); // asking before something is undone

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
  const settle = () =>
    run(async () => {
      const slug = slugFromLink(link);
      if (!slug) throw new Error("Paste the link to the paper that settles it (locus.pub/p/…).");
      const by = await getPublicationBySlug(slug);
      if (!by) throw new Error("There's no paper at that link.");
      onChange(await settleProblem(problem.no, verdict, by.id), by);
      setSettling(false);
      setLink("");
    });
  const reopen = () => run(async () => onChange(await settleProblem(problem.no, "open", null), null));
  const withdraw = () =>
    run(async () => {
      await withdrawProblem(problem.no);
      onGone(problem.no);
    });

  return (
    <article id={`problem-${problem.no}`} className="scroll-mt-[calc(var(--bar-h)+72px)] border-t border-rule py-8" style={{ "--field": fieldColor(idea.field) } as CSSProperties}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="locus-title">
          <span className="locus-meta mr-2 font-normal tracking-normal text-muted">problem</span>
          {problem.no.toLocaleString()}
        </h2>
        <Stamp status={problem.status} />
        <p className="locus-meta ml-auto text-muted">
          <span style={{ color: fieldColor(idea.field) }}>{idea.field.toLowerCase()}</span>, posed {shortDate(problem.posedAt)}
        </p>
      </div>

      <MathText text={idea.body} className="mt-4 max-w-[72ch] text-[20px] leading-[1.5] text-paper [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden" />

      <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15.5px] text-soft">
        <Avatar url={avatars[idea.authorId]} name={idea.authorName} size={26} seed={idea.authorId} />
        <span>
          posed by{" "}
          <Link href={`/u/${idea.authorId}`} className="text-paper underline-offset-4 hover:underline">
            {idea.authorName}
          </Link>
        </span>
        <Link href={`/#post-${idea.id}`} className="locus-meta ml-auto text-paper underline decoration-current/40 underline-offset-4 hover:decoration-current">
          discuss it on {"\\discover"}
        </Link>
      </p>

      {/* settled: by which paper, and whose */}
      {problem.status !== "open" && (
        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-rule pt-4 text-[16px] text-soft">
          <span className="locus-meta text-paper">
            ∎ {problem.status}
          </span>
          {paper ? (
            <>
              <span>by</span>
              <Avatar url={avatars[paper.authorId]} name={paper.authorName} size={24} seed={paper.authorId} />
              <Link href={`/u/${paper.authorId}`} className="text-paper underline-offset-4 hover:underline">
                {paper.authorName}
              </Link>
              <span>in</span>
              <Link href={`/p/${paper.slug}`} className="italic text-paper underline-offset-4 hover:underline">
                <MathText inline text={paper.title || "Untitled"} />
              </Link>
            </>
          ) : (
            <span className="font-mono text-[12.5px] text-muted">% the paper that settled it is no longer published</span>
          )}
          {problem.settledAt && <span className="font-mono text-[12px] text-muted">, {shortDate(problem.settledAt)}</span>}
        </p>
      )}

      {credence && <CredenceRow values={credence.values} mine={credence.mine} open={problem.status === "open"} signedIn={credence.signedIn} onSet={credence.onSet} />}

      {/* the poser's own controls */}
      {mine && (
        <div className="mt-4 border-t border-rule pt-3">
          {settling ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[12.5px]">
                <span className="text-muted">it was</span>
                {(["proved", "refuted"] as const).map((v) => (
                  <button key={v} type="button" onClick={() => setVerdict(v)} aria-pressed={verdict === v} className={`border px-2.5 py-1 transition-colors ${verdict === v ? "border-paper text-paper" : "border-rule text-muted hover:text-soft"}`}>
                    {v}
                  </button>
                ))}
                <span className="text-muted">in the paper at</span>
              </div>
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !busy && settle()}
                placeholder="locus.pub/p/…"
                aria-label="A link to the paper that settles it"
                className="w-full max-w-xl border border-rule bg-transparent px-3 py-2 font-mono text-[13px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
              />
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={settle} disabled={busy || !link.trim()} className={PRIMARY}>
                  {busy ? <><Rose label={null} /> checking</> : "settle it ∎"}
                </button>
                <button type="button" onClick={() => setSettling(false)} className="locus-control">
                  cancel
                </button>
              </div>
            </div>
          ) : sure ? (
            <p className={HINT}>
              %{" "}
              {sure === "withdraw" ? (
                `take problem ${problem.no} off the wall? the idea stays on \\discover.`
              ) : (
                <>
                  open it again? it would no longer say it was settled by{" "}
                  {paper ? (
                    <i>
                      <MathText inline text={paper.title || "Untitled"} />
                    </i>
                  ) : (
                    "its paper"
                  )}
                  .
                </>
              )}{" "}
              <button type="button" disabled={busy} onClick={sure === "withdraw" ? withdraw : reopen} className="locus-control text-error">
                {sure === "withdraw" ? "yes, withdraw it" : "yes, open it again"}
              </button>
{" "}
              <button type="button" onClick={() => setSure(null)} className="locus-control">
                keep it
              </button>
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className={HINT}>% yours</span>
              {problem.status === "open" ? (
                <button type="button" onClick={() => setSettling(true)} className={BUTTON}>
                  someone settled it…
                </button>
              ) : (
                <button type="button" onClick={() => setSure("reopen")} disabled={busy} className="locus-control">
                  open it again
                </button>
              )}
              <button type="button" onClick={() => setSure("withdraw")} disabled={busy} title="Take it off the wall. The idea itself stays on Discover." className="locus-control">
                withdraw
              </button>
            </div>
          )}
          {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
        </div>
      )}
    </article>
  );
}

// State a new problem: it is shared as an idea and hung on the wall in one go.
function Composer({ onPosed }: { onPosed: (p: Problem, idea: Idea) => void }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [field, setField] = useState<string>(FIELDS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clipped, setClipped] = useState(false); // the last paste ran past the limit and was cut
  const left = IDEA_MAX_LENGTH - body.length;

  const pose = async () => {
    setBusy(true);
    setError(null);
    try {
      const idea = await postIdea(body, field);
      onPosed(await poseProblem(idea.id), idea);
      setBody("");
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That couldn't be posed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <p className="locus-meta mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
        % it gets the next number.
        <button type="button" onClick={() => setOpen(true)} className="locus-arrow text-paper">
          pose a problem <span className="locus-arr">→</span>
        </button>
      </p>
    );
  }
  return (
    <div className="mt-12 max-w-3xl border-t border-rule pt-8">
      <p className="locus-meta text-muted">{"\\begin{problem}"}</p>
      <textarea
        value={body}
        onChange={(e) => {
          setClipped(e.target.value.length > IDEA_MAX_LENGTH);
          setBody(e.target.value.slice(0, IDEA_MAX_LENGTH));
        }}
        rows={4}
        autoFocus
        placeholder="State it precisely. Math goes between dollar signs: $a^n + b^n = c^n$."
        aria-label="The problem"
        className="mt-3 w-full resize-y border border-rule bg-transparent px-3.5 py-3 text-[18px] leading-7 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
      />
      {body.trim() && (
        <div className="mt-3">
          <p className={HINT}>% as it will read</p>
          <MathText text={body} className="mt-1 text-[18px] leading-[1.55] text-paper" />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 font-mono text-[12.5px] text-muted">
          field
          <select value={field} onChange={(e) => setField(e.target.value)} className="border border-rule bg-ink px-2.5 py-1.5 font-mono text-[12.5px] text-paper outline-none focus:border-accent">
            {FIELDS.map((f) => (
              <option key={f} value={f}>
                {f.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <span aria-live="polite" className={`font-mono text-[12px] ${left < 60 ? "text-error" : "text-muted"}`}>
          {clipped ? `% cut at ${IDEA_MAX_LENGTH} characters` : nearLimit(IDEA_MAX_LENGTH - left, IDEA_MAX_LENGTH) ? `${left} left` : null}
        </span>
        <button type="button" onClick={pose} disabled={busy || !body.trim()} className={`ml-auto ${PRIMARY}`}>
          {busy ? <><Rose label={null} /> posing</> : "pose it"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="locus-control">
          cancel
        </button>
      </div>
      <p className="mt-3 font-mono text-[13px] text-muted">{"\\end{problem}"}</p>
      <p className={`mt-1 ${HINT}`}>% also posted on \discover, signed</p>
      {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
    </div>
  );
}

export default function ProblemsPage() {
  const [problems, setProblems] = useState<Problem[] | null | undefined>(undefined); // undefined: loading. null: no table yet
  const [ceremony, setCeremony] = useState<{ problem: Problem; paper: PublicationSummary } | null>(null); // a problem was just settled
  const [ideas, setIdeas] = useState<Record<string, Idea>>({});
  const [papers, setPapers] = useState<Record<string, PublicationSummary>>({});
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const [me, setMe] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [credences, setCredences] = useState<Credence[] | null>(null); // everyone's "how likely is it true". null: not set up
  const [status, setStatus] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read the wall again
  const retry = () => {
    setFailed(false);
    setProblems(undefined);
    setAttempt((a) => a + 1);
  };

  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => !cancelled && setMe(data.session?.user.id ?? null))
      .catch(() => {});
    (async () => {
      const list = await listProblems();
      if (cancelled) return;
      if (!list) return setProblems(null);
      listCredences()
        .then((all) => !cancelled && setCredences(all))
        .catch(() => {});
      const [stated, settledBy] = await Promise.all([getIdeasByIds(list.map((p) => p.ideaId)), getPublicationsByIds(list.flatMap((p) => (p.solvedBy ? [p.solvedBy] : []))).catch(() => [])]);
      const faces = await avatarsFor([...new Set([...stated.map((i) => i.authorId), ...settledBy.map((p) => p.authorId)])]).catch(() => ({}));
      if (cancelled) return;
      setIdeas(Object.fromEntries(stated.map((i) => [i.id, i])));
      setPapers(Object.fromEntries(settledBy.map((p) => [p.id, p])));
      setAvatars(faces);
      setProblems(list);
      markSeen(...list.map((x) => `problem:${x.no}`));
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const [limit, setLimit] = useState(PAGE);
  const asked = useDemo(); // ?demo=N: a made-up wall of N problems (null: the real one)
  const [made, setMade] = useState<SampleProblems | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null) import("@/lib/dots/demo").then((m) => setMade(m.sampleProblems(asked, Date.now(), PAGE * 2))).catch(() => {});
  }, [asked]);
  const sample = made !== null;
  const known = made ? made.ideas : ideas;

  // A problem whose idea is gone has nothing to show.
  const shown = useMemo(() => (made ? made.problems : (problems ?? [])).filter((p) => known[p.ideaId]), [problems, known, made]);
  const counts = useMemo(() => {
    const c: Record<ProblemStatus, number> = { open: 0, proved: 0, refuted: 0 };
    for (const p of shown) c[p.status]++;
    return c;
  }, [shown]);
  const openCount = made ? made.open : counts.open;
  const settledCount = made ? made.settled : counts.proved + counts.refuted;
  const whole = !made || made.count <= shown.length; // every problem is here (so each can have its own mark, and the filters count them all)
  const fields = useMemo(() => FIELDS.filter((f) => shown.some((p) => known[p.ideaId].field === f)), [shown, known]);
  const list = shown.filter((p) => (status === null || p.status === status) && (field === null || known[p.ideaId].field === field)).sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.no - a.no);
  const total = status === null && field === null && made ? made.count : list.length;
  // A mark on the wall was pressed: show that problem (whatever the filters hid), then go to it.
  const go = (no: number) => {
    const all = [...shown].sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.no - a.no);
    setStatus(null);
    setField(null);
    setLimit((l) => Math.max(l, all.findIndex((p) => p.no === no) + 1));
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`problem-${no}`)?.scrollIntoView({ block: "start" })));
  };

  const changed = useCallback((p: Problem, paper: PublicationSummary | null) => {
    setProblems((all) => (all ?? []).map((x) => (x.no === p.no ? p : x)));
    if (paper) setPapers((all) => ({ ...all, [paper.id]: paper }));
    if (FEATURES.ceremony && paper && p.status !== "open") setCeremony({ problem: p, paper });
  }, []);
  const gone = useCallback((no: number) => setProblems((all) => (all ?? []).filter((x) => x.no !== no)), []);
  // Your credence on a problem: shown at once, saved behind it. If the save fails, yours goes back to what it was.
  const say = useCallback(
    async (no: number, value: number) => {
      if (!me) return;
      const before = credences?.find((c) => c.problemNo === no && c.userId === me) ?? null;
      const without = (all: Credence[] | null) => (all ?? []).filter((c) => !(c.problemNo === no && c.userId === me));
      setCredences((all) => [...without(all), { problemNo: no, userId: me, credence: value }]);
      try {
        await setCredence(no, value);
      } catch (e) {
        setCredences((all) => (before ? [...without(all), before] : without(all)));
        throw e;
      }
    },
    [me, credences],
  );
  const posed = useCallback((p: Problem, idea: Idea) => {
    setIdeas((all) => ({ ...all, [idea.id]: idea }));
    setProblems((all) => [...(all ?? []), p]);
  }, []);

  return (
    <>
      <SiteHeader active="problems" />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\problems"}</span>
            {(sample || problems) && ` · ${openCount.toLocaleString()} open · ${settledCount.toLocaleString()} settled`}
            {sample && " (sample)"}
          </p>
          <h1 className="locus-head mt-4">open problems.</h1>
          <p className="locus-copy mt-4">stated here, not yet settled.</p>

          {problems === undefined && !failed && !sample && <Waiting className="mt-12">% reading the wall…</Waiting>}
          {failed && !sample && <LoadError what="the problems" onRetry={retry} className="mt-12" />}
          {(sample || (problems !== undefined && !failed)) && shown.length === 0 && <p className="locus-meta mt-[72px] border-t border-rule pt-6 text-muted">% no problems posed yet.</p>}

          {shown.length > 0 && (
            <>
              <Wall marks={whole ? [...shown].sort((a, b) => a.no - b.no).map((p) => ({ no: p.no, color: fieldMark(known[p.ideaId].field), settled: p.status !== "open" })) : null} open={openCount} settled={settledCount} onGo={go} />

              {/* one status, one field, or all of them */}
              <div className="sticky top-[var(--bar-h)] z-20 mt-10 border-y border-rule bg-ink">
                <div className="locus-filter" role="group" aria-label="Which problems">
                  <button type="button" aria-pressed={status === null && field === null} onClick={() => (setStatus(null), setField(null), setLimit(PAGE))}>
                    all <span className="tabular-nums text-muted">{shortCount(made ? made.count : shown.length)}</span>
                  </button>
                  {whole &&
                    STATUSES.filter((st) => counts[st] > 0).map((st) => (
                      <button key={st} type="button" aria-pressed={status === st} onClick={() => (setStatus(status === st ? null : st), setLimit(PAGE))}>
                        {st} <span className="tabular-nums text-muted">{counts[st]}</span>
                      </button>
                    ))}
                  {whole &&
                    fields.length > 1 &&
                    fields.map((f) => (
                      <button key={f} type="button" aria-pressed={field === f} onClick={() => (setField(field === f ? null : f), setLimit(PAGE))} style={{ color: fieldColor(f) }}>
                        {f.toLowerCase()}
                      </button>
                    ))}
                </div>
              </div>

              <div className="border-b border-rule [&>article:first-child]:border-t-0">
                {list.slice(0, limit).map((p) => (
                  <ProblemBox key={p.no} problem={p} idea={known[p.ideaId]} paper={(p.solvedBy && papers[p.solvedBy]) || null} avatars={avatars} mine={!sample && me === p.authorId} onChange={changed} onGone={gone} credence={sample ? null : credences && { values: credences.filter((c) => c.problemNo === p.no).map((c) => c.credence), mine: credences.find((c) => c.problemNo === p.no && c.userId === me)?.credence ?? null, signedIn: !!me, onSet: (value: number) => say(p.no, value) }} />
                ))}
              </div>
              {list.length === 0 && <p className="locus-meta mt-6 text-muted">% none like that. press it again to see them all.</p>}
              {Math.min(limit, list.length) < total && (
                <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
                  {limit < list.length && (
                    <button type="button" onClick={() => setLimit(limit + PAGE)} className="locus-arrow">
                      {Math.min(PAGE, list.length - limit)} more <span aria-hidden="true">↓</span>
                    </button>
                  )}
                  <span>
                    % {Math.min(limit, list.length).toLocaleString()} of {total.toLocaleString()}
                    {limit >= list.length && ": the newest"}
                  </span>
                </p>
              )}
            </>
          )}

          {problems && me && !sample && <Composer onPosed={posed} />}
          {problems && !me && !sample && (
            <p className="locus-meta mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
              % sign in to pose one of your own.
              <Link href="/sign-in" className="locus-arrow text-paper">
                sign in <span className="locus-arr">→</span>
              </Link>
            </p>
          )}
        </section>
      </main>
      {ceremony && ideas[ceremony.problem.ideaId] && (
        <Ceremony
          no={ceremony.problem.no}
          status={ceremony.problem.status}
          statement={ideas[ceremony.problem.ideaId].body}
          poser={ideas[ceremony.problem.ideaId].authorName}
          solver={ceremony.paper.authorName}
          paper={{ title: texToPlain(ceremony.paper.title) || "Untitled", slug: ceremony.paper.slug }}
          onClose={() => setCeremony(null)}
        />
      )}
    </>
  );
}
