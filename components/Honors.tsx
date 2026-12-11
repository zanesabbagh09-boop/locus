"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import CrestMark from "@/components/Crest";
import { HINT, SMALL } from "@/components/panelUi";
import { buildCounts } from "@/lib/ideas";
import { primeOf } from "@/lib/profile/crest";
import type { PublicationSummary } from "@/lib/publications";
import { isNamed, resultName } from "@/lib/publications/book";
import { postKey } from "@/lib/social/endorse";
import { journalsEditedBy } from "@/lib/social/journals";
import { listProblems } from "@/lib/social/problems";
import { countReportsBy } from "@/lib/social/referee";
import { FEATURES } from "@/lib/features";

// \honors: what someone has earned here, the way an academy records it. Not points: each honor is a fact
// (a first paper, a named result, a settled problem, a journal founded) with a certificate you can keep.
// Everything is worked out from what's already public; nothing is stored. On your own profile you also see
// the ones you haven't earned yet, and what each takes.

type Honor = { key: string; title: string; why: string; earned: boolean; when?: number };
const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

function Certificate({ honor, name, userId, onClose }: { honor: Honor; name: string; userId: string; onClose: () => void }) {
  const sheet = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const save = () => {
    const svg = sheet.current;
    if (!svg) return;
    const theme = getComputedStyle(document.documentElement);
    const text = new XMLSerializer().serializeToString(svg).replace(/var\((--[\w-]+)\)/g, (_, v: string) => theme.getPropertyValue(v).trim() || "#000");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
    link.download = `locus-${honor.key}.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  };
  const serif = "var(--font-cm-serif), 'CMU Serif', 'Latin Modern Roman', Georgia, serif";
  return (
    <div role="dialog" aria-modal="true" aria-label={`Certificate: ${honor.title}`} className="fixed inset-0 z-[75] flex flex-col items-center justify-center gap-4 bg-black/75 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <svg ref={sheet} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" className="locus-fade-fast h-auto w-full max-w-[860px] shadow-[0_30px_90px_rgba(0,0,0,0.7)]" style={{ fontFamily: serif }}>
        <rect width="1000" height="700" fill="#fdf6e3" />
        <rect x="26" y="26" width="948" height="648" fill="none" stroke="#073642" strokeWidth="3" />
        <rect x="38" y="38" width="924" height="624" fill="none" stroke="#073642" strokeWidth="1" />
        {[
          [26, 26],
          [974, 26],
          [26, 674],
          [974, 674],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill="#fdf6e3" stroke="#073642" strokeWidth="2" />
        ))}
        <text x="500" y="112" textAnchor="middle" fontSize="27" letterSpacing="14" fill="#b58900">
          LOCUS
        </text>
        <line x1="380" y1="132" x2="620" y2="132" stroke="#b58900" strokeWidth="1" />
        <text x="500" y="190" textAnchor="middle" fontSize="23" fontStyle="italic" fill="#586e75">
          this certifies that
        </text>
        <text x="500" y="270" textAnchor="middle" fontSize={name.length > 26 ? 50 : 66} fill="#073642">
          {name}
        </text>
        <text x="500" y="330" textAnchor="middle" fontSize="23" fontStyle="italic" fill="#586e75">
          has earned
        </text>
        <text x="500" y="404" textAnchor="middle" fontSize={honor.title.length > 26 ? 42 : 54} fontStyle="italic" fill="#073642">
          {honor.title}
        </text>
        <text x="500" y="452" textAnchor="middle" fontSize="22" fill="#586e75">
          {honor.why}
        </text>
        <g transform="translate(456 492)">
          <CrestMark seed={userId} size={88} />
        </g>
        <text x="88" y="618" fontSize="19" fill="#586e75">
          {honor.when ? shortDate(honor.when) : ""}
        </text>
        <text x="912" y="618" textAnchor="end" fontSize="19" fill="#586e75">
          no. {primeOf(userId).toLocaleString()}
        </text>
        <text x="500" y="640" textAnchor="middle" fontSize="15" letterSpacing="3" fill="#93a1a1">
          locus.pub
        </text>
      </svg>
      <p className="flex items-center gap-5 font-mono text-[13px]">
        <button type="button" onClick={save} className="border border-accent px-3.5 py-1.5 text-accent transition-colors hover:bg-accent hover:text-ink">
          save it ↓
        </button>
        <button type="button" onClick={onClose} className="text-[#93a1a1] underline-offset-4 hover:underline">
          close
        </button>
      </p>
    </div>
  );
}

export default function Honors({
  userId,
  name,
  papers,
  votes,
  rings,
  citations,
  mine,
}: {
  userId: string;
  name: string;
  papers: PublicationSummary[];
  votes: Record<string, number>; // post → endorsements
  rings: number; // sittings sealed in the scriptorium
  citations: number;
  mine: boolean;
}) {
  const [extra, setExtra] = useState<{ builds: Record<string, number>; posed: number; settled: number | null; journal: string | null; reports: number } | null>(null);
  const [showing, setShowing] = useState<Honor | null>(null);
  const [all, setAll] = useState(false);
  const paperIds = papers.map((p) => p.id).join(",");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [builds, problems, journals, reports] = await Promise.all([buildCounts().catch(() => ({}) as Record<string, number>), FEATURES.problems ? listProblems().catch(() => null) : null, FEATURES.journals ? journalsEditedBy(userId).catch(() => []) : [], countReportsBy(userId).catch(() => 0)]);
      if (cancelled) return;
      const ids = new Set(paperIds.split(","));
      setExtra({
        builds,
        posed: (problems ?? []).filter((p) => p.authorId === userId).length,
        settled: (problems ?? []).find((p) => p.solvedBy && ids.has(p.solvedBy))?.no ?? null,
        journal: journals[0]?.name ?? null,
        reports,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, paperIds]);

  const honors = useMemo<Honor[]>(() => {
    const byDate = [...papers].sort((a, b) => a.publishedAt - b.publishedAt);
    const endorsements = papers.reduce((sum, p) => sum + (votes[postKey("paper", p.id)] ?? 0), 0);
    const theorems = papers.filter((p) => p.fragments.some((f) => f.kind === "theorem"));
    const inBook = theorems.find((p) => (votes[postKey("paper", p.id)] ?? 0) > 0);
    const named = extra ? theorems.find((p) => isNamed(extra.builds[p.id] ?? 0)) : undefined;
    const namedEnv = named?.fragments.find((f) => f.kind === "theorem");
    return [
      { key: "first-paper", title: "A First Paper", why: "for publishing a first paper", earned: papers.length >= 1, when: byDate[0]?.publishedAt },
      { key: "five-papers", title: "Five Papers", why: "for publishing five papers", earned: papers.length >= 5, when: byDate[4]?.publishedAt },
      { key: "endorsed", title: "Ten Upvotes", why: "for work ten readers upvoted", earned: endorsements >= 10 },
      { key: "the-book", title: "A Page in The Book", why: "for a theorem readers upvoted", earned: !!inBook, when: inBook?.publishedAt },
      {
        key: "named",
        title: named && namedEnv?.kind === "theorem" ? resultName(named.authorName, namedEnv.env) : "A Named Result",
        why: "for a result others built on, which now carries the author's name",
        earned: !!named,
        when: named?.publishedAt,
      },
      { key: "cited", title: "Cited", why: "for a paper another paper here cites", earned: citations >= 1 },
      // (the problem and journal honors only while those parts are on: lib/features.ts)
      ...(FEATURES.problems
        ? [
            { key: "poser", title: "Poser of Problems", why: "for stating a problem nobody had settled", earned: (extra?.posed ?? 0) >= 1 },
            { key: "settler", title: "A Problem Settled", why: extra?.settled ? `for settling Problem ${extra.settled}` : "for settling an open problem in a paper", earned: !!extra?.settled },
          ]
        : []),
      ...(FEATURES.journals ? [{ key: "editor", title: "Editor", why: extra?.journal ? `for founding ${extra.journal}` : "for founding a journal", earned: !!extra?.journal }] : []),
      { key: "referee", title: "Referee", why: "for refereeing a paper", earned: (extra?.reports ?? 0) >= 1 },
      { key: "ten-sittings", title: "Ten Sittings", why: "for ten sittings by candlelight", earned: rings >= 10 },
      { key: "fifty-sittings", title: "Fifty Sittings", why: "for fifty sittings by candlelight", earned: rings >= 50 },
    ];
  }, [papers, votes, extra, citations, rings]);

  const earned = honors.filter((h) => h.earned);
  if (earned.length === 0 && !mine) return null;
  const shown = all ? honors : earned;
  return (
    <section id="honors" aria-label="Honors" className="mt-8 scroll-mt-24 border border-rule px-5 py-5 sm:px-7">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-[13px] text-muted">
        {"\\honors"}
        <span className="text-muted">
          % {earned.length === 0 ? "none yet" : `${earned.length} earned`}. press one for its certificate.
        </span>
        {mine && (
          <button type="button" onClick={() => setAll(!all)} className={`ml-auto ${SMALL}`}>
            {all ? "only the ones earned" : `the other ${honors.length - earned.length} ›`}
          </button>
        )}
      </p>
      <ul className="mt-4 grid gap-px border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((h) => (
          <li key={h.key} className="bg-ink">
            <button type="button" disabled={!h.earned} onClick={() => setShowing(h)} className={`flex h-full w-full flex-col px-4 py-3.5 text-left transition-colors enabled:hover:bg-panel ${h.earned ? "" : "opacity-45"}`}>
              <span className="text-[19px] italic leading-tight text-paper">
                {h.earned && <span className="mr-1.5 not-italic text-accent">❦</span>}
                {h.title}
              </span>
              <span className="mt-1 font-mono text-[11.5px] leading-5 text-muted">{h.earned ? h.why : `% not yet: ${h.why.replace(/^for /, "")}`}</span>
            </button>
          </li>
        ))}
      </ul>
      {earned.length === 0 && !all && <p className={`mt-1 ${HINT}`}>% only you see this: publish a paper and the first one is yours.</p>}
      {showing && <Certificate honor={showing} name={name} userId={userId} onClose={() => setShowing(null)} />}
    </section>
  );
}
