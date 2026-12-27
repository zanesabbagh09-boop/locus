"use client";

import { useState, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MathText from "@/components/MathText";
import When from "@/components/When";
import { startPaperOn } from "@/lib/documents/buildOn";
import { FIELDS } from "@/lib/fields";
import { say } from "@/lib/say";
import type { Idea } from "@/lib/ideas";
import { texToPlain } from "@/lib/tex/plain";

// Discover, laid out. The page (app/page.tsx) reads and decides everything. One column: a low band of the cloud with
// the headline and \\create in it, one line of filters, the posts; the open questions after the third, the last two
// weeks after the seventh.
export type Asked = { idea: Idea; about: string | null }; // a question nobody has answered (about: what it was asked of)
export type LastSpark = { by: string; on: string; what: "paper" | "idea" | "question"; how: "built on" | "cited" | "answered"; title: string; at: number; href: string }; // the last time somebody built on somebody else's work
type Filters = {
  modes: { key: string; label: string }[];
  mode: string;
  onMode: (key: string) => void;
  field: string;
  yours: boolean; // they've picked fields of their own
  onField: (field: string) => void;
};
type Props = {
  cloud: ReactNode;
  heading: string;
  filters: Filters;
  sectionRef: Ref<HTMLElement>;
  questions: Asked[];
  last: LastSpark | null;
  onSpark?: () => void;
  onOpen: (id: string) => void;
  notices: ReactNode;
  feed: (after: { at: number; node: ReactNode }[]) => ReactNode;
  between: ReactNode; // the fortnight, drawn
  signedOut: boolean;
};

const fieldName = (field: string) => (field === "ALL" ? "all fields" : field === "YOURS" ? "your fields" : field.toLowerCase());

const Create = ({ className = "" }: { className?: string }) => (
  <Link href="/create" className={`locus-control font-mono locus-primary calm-create ${className}`}>
    {"\\create"}
  </Link>
);

function Tabs({ modes, mode, onMode }: Filters) {
  return (
    <div role="group" aria-label="Order the feed" className="flex gap-4 sm:gap-6">
      {modes.map((m) => (
        <button key={m.key} type="button" aria-pressed={mode === m.key} onClick={() => onMode(m.key)} className="calm-tab">
          {m.label}
        </button>
      ))}
    </div>
  );
}

function FieldPick({ field, yours, onField, className = "" }: Filters & { className?: string }) {
  return (
    <select aria-label="Field" value={field} onChange={(e) => onField(e.target.value)} className={`calm-pick ${className}`}>
      {[...(yours ? ["YOURS"] : []), "ALL", ...FIELDS].map((f) => (
        <option key={f} value={f}>
          {fieldName(f)}
        </option>
      ))}
    </select>
  );
}

// Questions nobody has answered, a few at a time; and \spark, which picks one.
function Questions({ questions, last, onSpark, onOpen }: Pick<Props, "questions" | "last" | "onSpark" | "onOpen">) {
  const router = useRouter();
  const [all, setAll] = useState(false);
  const [starting, setStarting] = useState(false);
  if (!last && !onSpark && questions.length === 0) return null;
  async function answer(idea: Idea) {
    setStarting(true);
    try {
      router.push(`/documents/${await startPaperOn({ idea })}`);
    } catch {
      say("couldn't start a paper. try again in a moment", undefined, true);
      setStarting(false);
    }
  }
  return (
    <section aria-label="Open questions" className="py-8">
      <h2 className="calm-h2">questions waiting for an answer</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {questions.slice(0, all ? undefined : 3).map(({ idea, about }) => (
          <li key={idea.id}>
            <button type="button" onClick={() => onOpen(idea.id)} className="relative block max-w-full text-left text-[18px] after:absolute after:inset-x-0 after:-inset-y-2 leading-[1.4] text-paper underline-offset-4 hover:underline">
              <MathText inline text={idea.body} className="line-clamp-3 [overflow-wrap:anywhere]" />
            </button>
            <p className="calm-small flex flex-wrap items-center gap-x-3">
              <span className="min-w-0 truncate">
                {idea.authorName}
                {about && (
                  <>
                    , on <MathText inline text={about} />
                  </>
                )}
              </span>
              <button type="button" disabled={starting} aria-label={`Answer with a paper: ${texToPlain(idea.body).slice(0, 80)}`} onClick={() => answer(idea)} className="calm-act underline decoration-rule-strong underline-offset-4">
                answer it
              </button>
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex flex-wrap items-center gap-x-5">
        {onSpark && (
          <button type="button" onClick={onSpark} title="One at random, with the box to answer it open" className="calm-act font-mono text-paper">
            {"\\spark"}
          </button>
        )}
        <Link href="/publish#idea" className="calm-act">
          ask your own
        </Link>
        {questions.length > 3 && (
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="calm-act">
            {all ? "fewer" : `all ${questions.length}`}
          </button>
        )}
      </p>
      {last && (
        <p className="calm-small mt-2">
          <a href={last.href} className="underline-offset-4 hover:text-paper hover:underline">
            {last.by} {last.how} {last.on}&apos;s {last.what}, <When at={last.at} />
          </a>
        </p>
      )}
    </section>
  );
}

// Where the page ends: write one, or read what this is.
const End = ({ signedOut }: { signedOut: boolean }) => (
  <section id="contents" tabIndex={-1} className="calm-col flex flex-wrap items-center gap-x-8 gap-y-4 pb-24 pt-12 outline-none">
    <p className="calm-h2 mr-auto">{signedOut ? "every idea starts as a point." : "what are you working on?"}</p>
    <Link href={signedOut ? "/about" : "/library"} className="calm-act text-[15px] underline underline-offset-4">
      {signedOut ? "what locus is" : "your documents"}
    </Link>
    <Create />
  </section>
);

export default function CalmDiscover(props: Props) {
  const { cloud, heading, filters, sectionRef, questions, last, onSpark, onOpen, notices, feed, between, signedOut } = props;
  const asks = { questions, last, onSpark, onOpen };
  const fortnight = between && { at: 7, node: <div className="py-8">{between}</div> };

  return (
      <>
        <section className="calm-cloud h-[196px] sm:h-[224px]">
          <div className="locus-cloud-field">{cloud}</div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0">
            <div className="calm-col flex items-end justify-between gap-6 pb-4">
              <h1 className="calm-h1">{heading}</h1>
              <Create className="pointer-events-auto shrink-0 max-sm:hidden" />
            </div>
          </div>
        </section>
        <section ref={sectionRef} id="feed" tabIndex={-1} className="calm-col outline-none">
          <p className="locus-if-out calm-sum pb-1">papers and ideas, open to anyone. write one, or build on someone else&apos;s.</p>
          <Create className="mb-1 mt-2 flex w-full sm:hidden" />
          <div className="flex items-center justify-between gap-2 border-b border-rule">
            <Tabs {...filters} />
            <FieldPick {...filters} className="text-right" />
          </div>
          {notices}
          {feed([{ at: 3, node: <Questions {...asks} /> }, ...(fortnight ? [fortnight] : [])])}
        </section>
        <End signedOut={signedOut} />
      </>
    );
}
