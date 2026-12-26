"use client";

import { useState, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import When from "@/components/When";
import type { FeedPost } from "@/components/Feed";
import type { Asked, LastSpark } from "@/components/Sparked";
import { startPaperOn } from "@/lib/documents/buildOn";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { say } from "@/lib/say";
import type { Idea } from "@/lib/ideas";
import { texToPlain } from "@/lib/tex/plain";
import { stay } from "@/lib/useCalm";
import { Byline, firstLine } from "./CalmRow";
import Fonts from "./Fonts";
import "./calm.css";

// Discover, calmer (?v=a or ?v=b in development). The page (app/page.tsx) reads and decides everything; this only
// lays it out.
//   a  one column: a low band of the cloud with the headline and \create in it, one line of filters, the posts.
//   b  the best paper of the week opens the page, over the cloud; under it the posts, and beside them a quiet rail.
type Filters = {
  modes: { key: string; label: string }[];
  mode: string;
  onMode: (key: string) => void;
  field: string;
  yours: boolean; // they've picked fields of their own
  onField: (field: string) => void;
};
type Props = {
  v: "a" | "b";
  cloud: ReactNode;
  heading: string;
  filters: Filters;
  sectionRef: Ref<HTMLElement>;
  questions: Asked[];
  last: LastSpark | null;
  onSpark?: () => void;
  onOpen: (id: string) => void;
  notices: ReactNode;
  lead: { post: FeedPost; face?: string; note: string | null } | null; // b
  feed: (after: { at: number; node: ReactNode }[], skip: string | null) => ReactNode;
  between: ReactNode; // the fortnight, drawn
  signedOut: boolean;
};

const fieldName = (field: string) => (field === "ALL" ? "all fields" : field === "YOURS" ? "your fields" : field.toLowerCase());

const Create = ({ className = "" }: { className?: string }) => (
  <Link href="/create" className={`locus-control locus-primary calm-create ${className}`}>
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
function Questions({ questions, last, onSpark, onOpen, narrow }: Pick<Props, "questions" | "last" | "onSpark" | "onOpen"> & { narrow?: boolean }) {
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
    <section aria-label="Open questions" className={narrow ? "" : "py-8"}>
      <h2 className={narrow ? "text-[17px] font-bold text-paper" : "calm-h2"}>questions waiting for an answer</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {questions.slice(0, all ? undefined : 3).map(({ idea, about }) => (
          <li key={idea.id}>
            <button type="button" onClick={() => onOpen(idea.id)} className={`block max-w-full text-left text-paper underline-offset-4 hover:underline ${narrow ? "text-[15.5px] leading-[1.4]" : "text-[18px] leading-[1.4]"}`}>
              <MathText inline text={idea.body} className="line-clamp-3 [overflow-wrap:anywhere]" />
            </button>
            <p className="calm-small flex flex-wrap items-center gap-x-3">
              <span className="min-w-0 truncate">
                {idea.authorName}
                {about && !narrow && (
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
  const { v, cloud, heading, filters, sectionRef, questions, last, onSpark, onOpen, notices, lead, feed, between, signedOut } = props;
  const asks = { questions, last, onSpark, onOpen };
  const fortnight = between && { at: 7, node: <div className="py-8">{between}</div> };

  if (v === "a")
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
          {feed([{ at: 3, node: <Questions {...asks} /> }, ...(fortnight ? [fortnight] : [])], null)}
        </section>
        <End signedOut={signedOut} />
        <Fonts />
      </>
    );

  const p = lead?.post.kind === "paper" ? lead.post.p : null;
  return (
    <>
      <section className="calm-cloud calm-front pt-[var(--bar-h)] sm:min-h-[460px]">
        <div className="locus-cloud-field">{cloud}</div>
        <h1 className="sr-only">{heading}</h1>
        <div className="calm-wide pointer-events-none relative flex flex-col justify-end pb-8 max-sm:pt-[96px] sm:min-h-[396px]">
          {lead && p && (
            <article id={`post-${lead.post.id}`} data-post={lead.post.id} data-post-key={`paper:${lead.post.id}`} data-shown-paper={lead.post.id} data-shown-author={lead.post.authorId} tabIndex={-1} className="pointer-events-auto flex w-fit max-w-[36rem] flex-col">
              <Byline post={lead.post} face={lead.face} note={lead.note} size={32} />
              <h2 className="calm-h1 mt-2 line-clamp-3 pb-[0.1em]">
                <Link data-open href={stay(`/p/${p.slug}`, v)} className="decoration-2 underline-offset-[6px] hover:underline">
                  <MathText inline text={p.title} />
                </Link>
              </h2>
              {(p.abstract || p.excerpt) && <TexPreview text={firstLine(p.abstract || p.excerpt)} className="calm-sum mt-2 block text-[18px]! [&_.katex]:text-[1em]" />}
              <div className="mt-2">{lead.post.bar}</div>
              {lead.post.thread && <div className="pt-2">{lead.post.thread}</div>}
            </article>
          )}
        </div>
      </section>
      <section ref={sectionRef} id="feed" tabIndex={-1} className="calm-wide grid gap-x-20 outline-none lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0">
          <Create className="mb-2 flex w-full lg:hidden" />
          <div className="flex items-center justify-between gap-4">
            <Tabs {...filters} />
            <FieldPick {...filters} className="text-right lg:hidden" />
          </div>
          {notices}
          {feed([{ at: 3, node: <div className="lg:hidden"><Questions {...asks} /></div> }, ...(fortnight ? [fortnight] : [])], p ? lead!.post.id : null)}
        </div>
        <aside aria-label="Fields and questions" className="max-lg:hidden">
          <div className="sticky top-[calc(var(--bar-h)+1rem)] flex flex-col gap-10 pb-10">
            <Create className="flex w-full" />
            <div role="group" aria-label="Field" className="-mt-3 flex flex-col">
              {[...(filters.yours ? ["YOURS"] : []), "ALL", ...FIELDS].map((f) => (
                <button key={f} type="button" aria-pressed={filters.field === f} onClick={() => filters.onField(f)} className="calm-tab flex min-h-9! items-center gap-3 text-left text-[15px]!" style={filters.field === f && f !== "ALL" && f !== "YOURS" ? { color: fieldColor(f) } : undefined}>
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: f === "ALL" || f === "YOURS" ? "var(--color-muted)" : fieldMark(f) }} />
                  {fieldName(f)}
                </button>
              ))}
            </div>
            <Questions {...asks} narrow />
          </div>
        </aside>
      </section>
      <End signedOut={signedOut} />
      <Fonts />
    </>
  );
}

