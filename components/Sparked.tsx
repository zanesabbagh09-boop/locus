"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import MathText from "@/components/MathText";
import Rose from "@/components/Rose";
import { ago } from "@/lib/date";
import { startPaperOn } from "@/lib/documents/buildOn";
import { fieldColor, fieldMark } from "@/lib/fields";
import type { Idea } from "@/lib/ideas";
import { say } from "@/lib/say";
import { texToPlain } from "@/lib/tex/plain";

// At the top of Discover's feed: the last time somebody built on somebody else's work, one line that keeps its own
// time; \spark, which opens a question at random with the box to answer it ready; and the questions nobody has
// answered yet, along one strip that scrolls sideways.
export type LastSpark = { by: string; on: string; what: "paper" | "idea" | "question"; how: "built on" | "cited" | "answered"; title: string; at: number; href: string };
const JUST = 2 * 24 * 60 * 60 * 1000;

export default function Sparked({ last, questions, now, onSpark, onOpen }: { last: LastSpark | null; questions: Idea[]; now: number; onSpark?: () => void; onOpen: (id: string) => void }) {
  const [at, setAt] = useState(now);
  useEffect(() => {
    const timer = window.setInterval(() => setAt(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!last && !onSpark && questions.length === 0) return null;
  return (
    <div className="border-b border-rule">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-1 py-1.5">
        <p className="locus-meta min-w-0 flex-1 text-muted">
          {last && (
            <a href={last.href} title={texToPlain(last.title)} className="group/last block py-2 sm:truncate">
              % {at - last.at < JUST ? "just sparked" : "last spark"}: <span className="text-soft underline-offset-4 group-hover/last:text-paper group-hover/last:underline">{last.by} {last.how} {last.on}&apos;s {last.what}</span>, {ago(last.at, Math.max(at, last.at), "ago")}
            </a>
          )}
        </p>
        {onSpark && (
          <button type="button" onClick={onSpark} title="A question at random, with the box to answer it open" className="locus-control shrink-0">
            {"\\spark"}
          </button>
        )}
      </div>
      {questions.length > 0 && <Questions questions={questions} now={at} onOpen={onOpen} />}
    </div>
  );
}

function Questions({ questions, now, onOpen }: { questions: Idea[]; now: number; onOpen: (id: string) => void }) {
  const router = useRouter();
  const [starting, setStarting] = useState<string | null>(null);
  const strip = useRef<HTMLUListElement>(null);
  async function answer(idea: Idea) {
    if (starting) return;
    setStarting(idea.id);
    try {
      router.push(`/documents/${await startPaperOn({ idea })}`);
    } catch {
      say("couldn't start a paper. try again in a moment", undefined, true);
      setStarting(null);
    }
  }
  return (
    <section aria-label="Open questions" className="border-t border-rule">
      <ul ref={strip} className="-mx-6 flex snap-x snap-proximity scroll-px-6 overflow-x-auto px-6 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {questions.map((idea) => (
          <li key={idea.id} className="flex w-[17.5rem] shrink-0 snap-start flex-col justify-between border-r border-rule py-5 pr-6 last:border-r-0 [&:not(:first-child)]:pl-6">
            <button type="button" onClick={() => onOpen(idea.id)} className="block w-full text-left underline-offset-4 hover:underline">
              <MathText inline text={idea.body} className="line-clamp-3 text-[17px] font-medium leading-[1.3] tracking-[-0.01em] text-paper [overflow-wrap:anywhere]" />
              <span className="locus-meta mt-2 block truncate" style={{ color: fieldColor(idea.field) }}>
                <span aria-hidden="true" className="mr-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(idea.field) }} />
                {idea.authorName}, {ago(idea.createdAt, Math.max(now, idea.createdAt), "ago")}
              </span>
            </button>
            <button type="button" onClick={() => answer(idea)} disabled={starting !== null} className="locus-link locus-meta mt-2 w-fit text-soft hover:text-paper">
              {starting === idea.id ? (
                <>
                  <Rose label={null} /> opening the editor
                </>
              ) : (
                "answer with a paper"
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
