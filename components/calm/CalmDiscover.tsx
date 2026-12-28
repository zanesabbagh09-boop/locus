"use client";

import { useState, type CSSProperties, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MathText from "@/components/MathText";
import When from "@/components/When";
import { startPaperOn } from "@/lib/documents/buildOn";
import FieldBar from "@/components/calm/FieldBar";
import { FieldWords, LookSwitch, type Look } from "@/components/calm/Looks";
import { fieldColor } from "@/lib/fields";
import { say } from "@/lib/say";
import type { Idea } from "@/lib/ideas";
import { texToPlain } from "@/lib/tex/plain";

// Discover, laid out. The page (app/page.tsx) reads and decides everything. The cloud with the headline and
// \\create in it, landing on a bar of the fields' colors (FieldBar.tsx) that picks one; then the posts, each paper beside a
// block of its color (Tile.tsx); the open questions after the third, the last two weeks after the seventh.
export type Asked = { idea: Idea; about: string | null }; // a question nobody has answered (about: what it was asked of)
export type LastSpark = { by: string; on: string; what: "paper" | "idea" | "question"; how: "built on" | "cited" | "answered"; title: string; at: number; href: string }; // the last time somebody built on somebody else's work
type Filters = {
  modes: { key: string; label: string }[];
  mode: string;
  onMode: (key: string) => void;
  field: string;
  share: Record<string, number>; // how many posts each field has in the feed
  yours: boolean; // they've picked fields of their own
  onField: (field: string) => void;
};
type Props = {
  look: Look | null; // one of the demos (Looks.tsx)
  onLook: (look: Look) => void;
  cloud: ReactNode;
  heading: ReactNode;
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

const Create = ({ className = "" }: { className?: string }) => (
  <Link href="/create" className={`locus-control font-mono locus-primary calm-create ${className}`}>
    {"\\create"}
  </Link>
);

function Tabs({ modes, mode, onMode }: Filters) {
  return (
    <div role="group" aria-label="Order the feed" className="flex gap-5 sm:gap-7">
      {modes.map((m) => (
        <button key={m.key} type="button" aria-pressed={mode === m.key} onClick={() => onMode(m.key)} className="calm-tab calm-tab-big">
          {m.label}
        </button>
      ))}
    </div>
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
    <section aria-label="Open questions" className="py-10">
      <h2 className="calm-h2 calm-h2-big">questions waiting for an answer</h2>
      <ul className="mt-5">
        {questions.slice(0, all ? undefined : 3).map(({ idea, about }) => (
          <li key={idea.id} className="calm-ask" style={{ "--tone": fieldColor(idea.field) } as CSSProperties}>
            <button type="button" onClick={() => onOpen(idea.id)} className="block max-w-full text-left text-[21px] font-bold leading-[1.3] tracking-[-0.01em] decoration-1 underline-offset-4 hover:underline sm:text-[24px]">
              <MathText inline text={idea.body} className="line-clamp-3 [overflow-wrap:anywhere]" />
            </button>
            <p className="flex flex-wrap items-center justify-between gap-x-6 text-[15px]">
              <span className="min-w-0 truncate">
                {idea.authorName}
                {about && (
                  <>
                    , on <MathText inline text={about} />
                  </>
                )}
              </span>
              <button type="button" disabled={starting} aria-label={`Answer with a paper: ${texToPlain(idea.body).slice(0, 80)}`} onClick={() => answer(idea)} className="min-h-10 text-[16px] font-medium underline underline-offset-4 pointer-coarse:min-h-11">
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
  <section id="contents" tabIndex={-1} className="locus-wrap flex flex-wrap items-center gap-x-8 gap-y-4 pb-24 pt-12 outline-none">
    <p className="calm-h2 calm-h2-big mr-auto">{signedOut ? "every idea starts as a point." : "what are you working on?"}</p>
    <Link href={signedOut ? "/about" : "/library"} className="calm-act text-[16px] underline underline-offset-4">
      {signedOut ? "what locus is" : "your documents"}
    </Link>
    <Create />
  </section>
);

export default function CalmDiscover(props: Props) {
  const { look, onLook, cloud, heading, filters, sectionRef, questions, last, onSpark, onOpen, notices, feed, between, signedOut } = props;
  const asks = { questions, last, onSpark, onOpen };
  const fortnight = between && { at: 7, node: <div className="py-10">{between}</div> };

  return (
      <>
        <section className="calm-cloud flex min-h-[260px] flex-col justify-end sm:min-h-[380px]">
          <div className="locus-cloud-field">{cloud}</div>
          <div className="pointer-events-none relative">
            <div className="locus-wrap flex items-end justify-between gap-6 pb-8 pt-16">
              <h1 className="calm-h1 locus-big min-w-0">{heading}</h1>
              <Create className="pointer-events-auto shrink-0 max-sm:hidden" />
            </div>
          </div>
        </section>
        {(!look || look === "posters") && <FieldBar share={filters.share} field={filters.field} yours={filters.yours} onField={filters.onField} />}
        <section ref={sectionRef} id="feed" tabIndex={-1} className={look ? "pt-6 outline-none" : "locus-wrap pt-6 outline-none"}>
          <div className={look ? "locus-wrap pb-6" : undefined}>
          <p className="locus-if-out calm-sum pb-1">papers and ideas, open to anyone. write one, or build on someone else&apos;s.</p>
          <Create className="mb-1 mt-2 flex w-full sm:hidden" />
          <div className={look ? "flex flex-wrap items-center justify-between gap-x-10" : undefined}>
            <Tabs {...filters} />
            {look && look !== "posters" && <FieldWords share={filters.share} field={filters.field} yours={filters.yours} onField={filters.onField} />}
          </div>
          {notices}
          </div>
          {feed([{ at: 3, node: <Questions {...asks} /> }, ...(fortnight ? [fortnight] : [])])}
        </section>
        <End signedOut={signedOut} />
        {look && <LookSwitch look={look} onLook={onLook} />}
      </>
    );
}
