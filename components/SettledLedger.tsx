"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MathText from "@/components/MathText";
import { getIdeasByIds, type Idea } from "@/lib/ideas";
import { getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { PROBLEM_COLORS, listProblems, type Problem } from "@/lib/social/problems";
import { hueVar } from "@/lib/locus/dayColor";

// The last pages of The Book: every problem that has been settled, with both names on it (who posed it and
// who settled it), in the order they fell. Nothing shows until one has been.

const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export default function SettledLedger({ className = "" }: { className?: string }) {
  const [rows, setRows] = useState<{ problem: Problem; idea: Idea; paper: PublicationSummary | null }[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const settled = ((await listProblems()) ?? []).filter((p) => p.status !== "open");
      if (settled.length === 0) return;
      const [ideas, papers] = await Promise.all([getIdeasByIds(settled.map((p) => p.ideaId)), getPublicationsByIds(settled.flatMap((p) => (p.solvedBy ? [p.solvedBy] : []))).catch(() => [])]);
      if (cancelled) return;
      const [ideaOf, paperOf] = [new Map(ideas.map((i) => [i.id, i])), new Map(papers.map((p) => [p.id, p]))];
      setRows(
        settled
          .flatMap((problem) => {
            const idea = ideaOf.get(problem.ideaId);
            return idea ? [{ problem, idea, paper: (problem.solvedBy && paperOf.get(problem.solvedBy)) || null }] : [];
          })
          .sort((a, b) => (a.problem.settledAt ?? 0) - (b.problem.settledAt ?? 0)),
      );
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  if (rows.length === 0) return null;
  return (
    <section id="settled" className={`scroll-mt-24 ${className}`} aria-labelledby="settled-head">
      <div className="flex items-baseline gap-4 border-b border-rule pb-3">
        <p className="font-mono text-[13px] text-muted">the last pages</p>
        <h2 id="settled-head" className="text-[34px] leading-none text-paper">
          Settled
        </h2>
        <p className="ml-auto font-mono text-[12.5px] text-muted">
          {rows.length} {rows.length === 1 ? "problem" : "problems"}
        </p>
      </div>
      <ol className="mt-5 flex flex-col divide-y divide-rule">
        {rows.map(({ problem, idea, paper }) => (
          <li key={problem.no} className="py-5">
            <p className="text-[19px] leading-8 text-paper">
              <b className="font-normal italic">Problem {problem.no}.</b> <MathText inline text={idea.body} />
            </p>
            <p className="mt-2 text-[16.5px] leading-7 text-soft">
              Posed by{" "}
              <Link href={`/u/${idea.authorId}`} className="text-paper underline-offset-4 hover:underline">
                {idea.authorName}
              </Link>
              , {day(problem.posedAt)}. <span style={{ color: hueVar(PROBLEM_COLORS[problem.status]) }}>{problem.status === "proved" ? "Proved" : "Refuted"}</span>
              {paper ? (
                <>
                  {" "}
                  by{" "}
                  <Link href={`/u/${paper.authorId}`} className="text-paper underline-offset-4 hover:underline">
                    {paper.authorName}
                  </Link>{" "}
                  in{" "}
                  <Link href={`/p/${paper.slug}`} className="italic text-paper underline-offset-4 hover:underline">
                    <MathText inline text={paper.title || "Untitled"} />
                  </Link>
                </>
              ) : null}
              {problem.settledAt ? `, ${day(problem.settledAt)}` : ""}. <span className="text-accent">∎</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
