"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { texToPlain } from "@/lib/tex/plain";
import Ceremony from "@/components/Ceremony";
import { FEATURES } from "@/lib/features";
import { markSeen } from "@/lib/locus/seen";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import Avatar from "@/components/Avatar";
import { Rose } from "@/components/Petals";
import { BUTTON, ERROR, HINT, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { getIdeasByIds, postIdea, IDEA_MAX_LENGTH, type Idea } from "@/lib/ideas";
import { getPublicationBySlug, getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { avatarsFor } from "@/lib/profile/avatar";
import { FIELDS, fieldColor } from "@/lib/fields";
import { listCredences, median, setCredence, type Credence } from "@/lib/social/credence";
import { listProblems, poseProblem, settleProblem, slugFromLink, withdrawProblem, PROBLEM_COLORS, type Problem, type ProblemStatus } from "@/lib/social/problems";
import { hueVar } from "@/lib/locus/dayColor";

// \problems: the wall of open problems. A problem is an idea its author has posed as one: it has a number
// (given once), a status stamped on it, and, once someone settles it, the paper that did and who wrote it.
// Posing one here shares it as an idea too, so it is discussed and upvoted on Discover like any other.

const STATUSES: ProblemStatus[] = ["open", "proved", "refuted"];
const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();

// The status, stamped like ink.
function Stamp({ status }: { status: ProblemStatus }) {
  return (
    <span className="inline-block -rotate-2 border-2 px-2 py-0.5 font-mono text-[11px] uppercase leading-none tracking-[0.26em]" style={{ color: hueVar(PROBLEM_COLORS[status]), borderColor: hueVar(PROBLEM_COLORS[status]) }}>
      {status}
    </span>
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
            the room{open ? "" : " said"}: <span className="text-paper">{mid}%</span> true · {values.length} {values.length === 1 ? "voice" : "voices"}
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
            className="w-32 accent-[var(--color-accent)]"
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
    <article id={`problem-${problem.no}`} className="locus-box locus-still locus-rise scroll-mt-24 px-5 py-5 sm:px-7 sm:py-6" style={{ "--field": fieldColor(idea.field) } as CSSProperties}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-[30px] leading-none text-paper">
          <span className="font-mono text-[13px] text-muted">problem </span>
          {problem.no}
        </h2>
        <Stamp status={problem.status} />
        <p className="ml-auto font-mono text-[12px] text-muted">
          <span style={{ color: fieldColor(idea.field) }}>{idea.field.toLowerCase()}</span> · posed {shortDate(problem.posedAt)}
        </p>
      </div>

      <MathText text={idea.body} className="mt-4 text-[20px] leading-[1.55] text-paper [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden" />

      <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15.5px] text-soft">
        <Avatar url={avatars[idea.authorId]} name={idea.authorName} size={26} seed={idea.authorId} />
        <span>
          posed by{" "}
          <Link href={`/u/${idea.authorId}`} className="text-paper underline-offset-4 hover:underline">
            {idea.authorName}
          </Link>
        </span>
        <Link href={`/#post-${idea.id}`} className="ml-auto font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
          discuss it on {"\\discover"} →
        </Link>
      </p>

      {/* settled: by which paper, and whose */}
      {problem.status !== "open" && (
        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-rule pt-4 text-[16px] text-soft">
          <span className="font-mono text-[12.5px]" style={{ color: hueVar(PROBLEM_COLORS[problem.status]) }}>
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
          {problem.settledAt && <span className="font-mono text-[12px] text-muted">· {shortDate(problem.settledAt)}</span>}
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
                  <button key={v} type="button" onClick={() => setVerdict(v)} aria-pressed={verdict === v} className="border px-2.5 py-1 transition-colors" style={verdict === v ? { color: hueVar(PROBLEM_COLORS[v]), borderColor: hueVar(PROBLEM_COLORS[v]) } : { color: "var(--color-faint)", borderColor: "var(--color-rule)" }}>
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
                  {busy ? "checking…" : "settle it ∎"}
                </button>
                <button type="button" onClick={() => setSettling(false)} className={SMALL}>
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
              <button type="button" disabled={busy} onClick={sure === "withdraw" ? withdraw : reopen} className="text-error underline-offset-4 hover:underline disabled:opacity-40">
                {sure === "withdraw" ? "yes, withdraw it" : "yes, open it again"}
              </button>{" "}
              ·{" "}
              <button type="button" onClick={() => setSure(null)} className="underline-offset-4 hover:text-paper hover:underline">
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
                <button type="button" onClick={() => setSure("reopen")} disabled={busy} className={SMALL}>
                  open it again
                </button>
              )}
              <button type="button" onClick={() => setSure("withdraw")} disabled={busy} title="Take it off the wall. The idea itself stays on Discover." className={SMALL}>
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
      <button type="button" onClick={() => setOpen(true)} className="group mt-8 flex w-full items-center gap-4 border border-dashed border-rule-strong px-5 py-4 text-left transition-colors hover:border-accent">
        <span className="text-[26px] leading-none text-accent transition-transform group-hover:rotate-90">+</span>
        <span>
          <span className="block text-[19px] text-paper">Pose a problem</span>
          <span className={HINT}>% something you can state but can&apos;t settle. it gets the next number.</span>
        </span>
      </button>
    );
  }
  return (
    <div className="locus-box locus-still mt-8 px-5 py-5 sm:px-7">
      <p className="font-mono text-[13px] text-muted">{"\\begin{problem}"}</p>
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
        <div className="mt-3 border-l-2 border-rule-strong pl-4">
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
          {clipped ? `% cut at ${IDEA_MAX_LENGTH} characters` : `${left} left`}
        </span>
        <button type="button" onClick={pose} disabled={busy || !body.trim()} className={`ml-auto ${PRIMARY}`}>
          {busy ? "posing…" : "pose it"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={SMALL}>
          cancel
        </button>
      </div>
      <p className="mt-3 font-mono text-[13px] text-muted">{"\\end{problem}"}</p>
      <p className={`mt-1 ${HINT}`}>% it is shared on \discover as an idea too, under your name, so people can discuss it.</p>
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

  // A problem whose idea is gone has nothing to show.
  const shown = useMemo(() => (problems ?? []).filter((p) => ideas[p.ideaId]), [problems, ideas]);
  const counts = useMemo(() => {
    const c: Record<ProblemStatus, number> = { open: 0, proved: 0, refuted: 0 };
    for (const p of shown) c[p.status]++;
    return c;
  }, [shown]);
  const fields = useMemo(() => FIELDS.filter((f) => shown.some((p) => ideas[p.ideaId].field === f)), [shown, ideas]);
  const list = shown.filter((p) => (status === null || p.status === status) && (field === null || ideas[p.ideaId].field === field)).sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.no - a.no);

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
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="problems" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <p className="font-mono text-[13px] text-muted">{"\\problems"}</p>
            <h1 className="mt-5 text-6xl leading-none md:text-8xl">Open problems.</h1>
            <p className="mt-6 max-w-xl text-[19px] leading-8 text-soft">
              Things people here can state but can&apos;t settle. Each one has a number and keeps it. Settle one in a paper, and the paper and your name go on it for good.
            </p>
            <ol className="mt-7 grid max-w-xl gap-px border border-rule bg-rule sm:grid-cols-3">
              {[
                ["posed", "Someone states a problem. It gets the next number."],
                ["worked on", "It's discussed and built on, like any idea."],
                ["settled", "A paper proves or refutes it, and is stamped on it."],
              ].map(([step, text], i) => (
                <li key={step} className="bg-ink px-4 py-3">
                  <p className="font-mono text-[12.5px] text-paper">
                    <span className="text-muted">{i + 1}.</span> {step}
                  </p>
                  <p className="mt-1 text-[14px] leading-5 text-soft">{text}</p>
                </li>
              ))}
            </ol>
          </div>
          <figure className="flex min-w-0 flex-col items-center">
            <Rose petals={STATUSES.map((s) => ({ key: s, label: s, color: PROBLEM_COLORS[s], count: counts[s] }))} active={status} onPick={setStatus} size={300} noun={["problem", "problems"]} title="The problems by status, as a flower" />
            <figcaption className={`mt-2 text-center ${HINT}`}>% a petal for each status. press one to see only those.</figcaption>
          </figure>
        </div>

        {problems && me && <Composer onPosed={posed} />}
        {problems && !me && (
          <p className={`mt-8 ${HINT}`}>
            %{" "}
            <Link href="/sign-in" className="text-accent underline-offset-4 hover:underline">
              sign in
            </Link>{" "}
            to pose one of your own.
          </p>
        )}

        {problems === undefined && !failed && <Waiting className="mt-12">% reading the wall…</Waiting>}
        {failed && <LoadError what="the problems" onRetry={retry} className="mt-12" />}
        {problems !== undefined && !failed && shown.length === 0 && (
          <div className="mt-12 border-l-2 border-rule-strong py-1 pl-5">
            <p className="text-[19px] text-soft">No problems posed yet.</p>
            <p className={`mt-1 ${HINT}`}>% the first one is problem 1.</p>
          </div>
        )}

        {fields.length > 1 && (
          <div className="mt-10 flex flex-wrap gap-2 font-mono text-[12.5px]">
            <button type="button" onClick={() => setField(null)} aria-pressed={field === null} className={`border px-2.5 py-1 transition-colors ${field === null ? "border-accent text-accent" : "border-rule text-muted hover:text-soft"}`}>
              every field
            </button>
            {fields.map((f) => (
              <button key={f} type="button" onClick={() => setField(field === f ? null : f)} aria-pressed={field === f} className="border px-2.5 py-1 transition-colors" style={field === f ? { color: fieldColor(f), borderColor: fieldColor(f) } : { color: "var(--color-faint)", borderColor: "var(--color-rule)" }}>
                {f.toLowerCase()}
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-5">
          {list.map((p) => (
            <ProblemBox key={p.no} problem={p} idea={ideas[p.ideaId]} paper={(p.solvedBy && papers[p.solvedBy]) || null} avatars={avatars} mine={me === p.authorId} onChange={changed} onGone={gone} credence={credences && { values: credences.filter((c) => c.problemNo === p.no).map((c) => c.credence), mine: credences.find((c) => c.problemNo === p.no && c.userId === me)?.credence ?? null, signedIn: !!me, onSet: (value) => say(p.no, value) }} />
          ))}
        </div>
        {shown.length > 0 && list.length === 0 && <p className={`mt-6 ${HINT}`}>% none like that. press the petal again to see them all.</p>}
      </section>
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
      <SiteFooter />
    </main>
  );
}
