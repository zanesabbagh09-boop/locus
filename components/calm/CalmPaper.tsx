"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import When from "@/components/When";
import { isFollowing, setFollowing } from "@/lib/social/follow";
import { fieldMark, fieldSlug } from "@/lib/fields";
import { say } from "@/lib/say";
import { whatWentWrong } from "@/lib/wrong";
import type { PaperPage, PublicationSummary } from "@/lib/publications";
import type { PaperNext } from "@/lib/publications/links";
import type { Hit } from "@/lib/searchResults";
import { stay } from "@/lib/useCalm";
import Fonts from "./Fonts";
import "./calm.css";

// A paper, opened like an article (?v=a or ?v=b in development): title, summary, who wrote it, then the paper.
// Everything else is one press away.
//   a  a left-set opening on the column of the paper's own text; what's known about the paper in rows under it.
//   b  a centered title page; one bar at the foot of the screen, whose "about" opens the same rows at the side.
// The reading page (app/p/[slug]/ReadingPage.tsx) reads and decides everything and hands over the pieces.
export type Fold = { id: string; title: string; note?: ReactNode; body: ReactNode };
type Props = {
  v: "a" | "b";
  p: PaperPage;
  me: string | null;
  mine: boolean;
  avatar?: string;
  color: string;
  abstract: string;
  facts: string[]; // "1 min read", "2 pages"
  origin: ReactNode; // where an imported paper came from, and its license: always in sight
  actions: ReactNode;
  buildBox: ReactNode;
  pages: (tools: ReactNode) => ReactNode; // the paper itself
  folds: Fold[];
  edit?: string;
  download: string;
  onBuild: () => void;
  discussion: ReactNode;
  comments: number;
  next: PaperNext;
  sample: boolean;
  over: ReactNode; // the replay, the talk: over everything
};

// Follow, in a word. Signed out, it asks you in; on your own paper it isn't there.
function Follow({ authorId, me, paperId }: { authorId: string; me: string | null; paperId: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (!me || me === authorId) return;
    let cancelled = false;
    isFollowing(me, authorId)
      .then((f) => !cancelled && setOn(f))
      .catch(() => !cancelled && setOn(false));
    return () => {
      cancelled = true;
    };
  }, [me, authorId]);
  if (me === authorId) return null;
  if (!me)
    return (
      <Link href="/sign-in" className="locus-control">
        follow
      </Link>
    );
  return (
    <button
      type="button"
      aria-pressed={on === true}
      disabled={on === null}
      className="locus-control min-w-24"
      onClick={async () => {
        const to = !on;
        setOn(to);
        try {
          await setFollowing(me, authorId, to, paperId);
        } catch (e) {
          say(whatWentWrong(e, "that didn't go through", "you can't follow them"), undefined, true);
          setOn(!to);
        }
      }}
    >
      {on ? "following" : "follow"}
    </button>
  );
}

// The summary: the abstract, a few lines of it when it's long.
function Summary({ text, center }: { text: string; center?: boolean }) {
  const [all, setAll] = useState(false);
  const long = text.length > 420;
  return (
    <div className={`mt-5 ${center ? "mx-auto max-w-[38rem]" : ""}`}>
      <TexPreview text={text} className={`block text-[clamp(18px,1rem+0.25vw,20px)] leading-[1.5] text-soft [&_.katex]:text-[1em] ${long && !all ? "line-clamp-4" : ""}`} />
      {long && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="calm-act underline underline-offset-4">
          {all ? "less" : "all of it"}
        </button>
      )}
    </div>
  );
}

function Folds({ folds }: { folds: Fold[] }) {
  return (
    <div className="divide-y divide-rule">
      {folds.map((f) => (
        <details key={f.id} id={`about-${f.id}`} className="calm-fold group/calm scroll-mt-24">
          <summary>
            {f.title}
            <span className="calm-small">{f.note}</span>
          </summary>
          <div>{f.body}</div>
        </details>
      ))}
    </div>
  );
}

// What to read next: the nearest papers and the author's others, in one short list.
function ReadNext({ v, p, next, sample }: Pick<Props, "v" | "p" | "next" | "sample">) {
  const [near, setNear] = useState<Hit[]>([]);
  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    fetch(`/api/related?paper=${p.id}`)
      .then((r) => (r.ok ? r.json() : { papers: [] }))
      .then((read: { papers: Hit[] }) => !cancelled && setNear(read.papers))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [p.id, sample]);
  type Row = { id: string; slug: string; title: string; author: string; at: number; field: string };
  const own = (x: PublicationSummary): Row => ({ id: x.id, slug: x.slug, title: x.title, author: x.authorName, at: x.publishedAt, field: x.field });
  const rows = [...(next.next ? [own(next.next)] : []), ...near.map((x): Row => ({ id: x.id, slug: x.slug ?? "", title: x.title, author: x.authorName, at: x.at, field: x.field })), ...next.byAuthor.map(own), ...next.inField.map(own)]
    .filter((x, i, list) => x.id !== p.id && list.findIndex((y) => y.id === x.id) === i)
    .slice(0, 5);
  if (rows.length === 0) return null;
  return (
    <nav aria-label="Read next" className="mt-20">
      <h2 className="calm-h2">read next{sample && " (sample)"}</h2>
      <ul className="mt-4 flex flex-col gap-5">
        {rows.map((x) => {
          const inner = (
            <>
              <span className="calm-title block text-[22px]!">
                <MathText inline text={x.title || "Untitled"} />
              </span>
              <span className="calm-small mt-1 flex items-center gap-2">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: fieldMark(x.field) }} />
                {x.author}, <When at={x.at} />
              </span>
            </>
          );
          return (
            <li key={x.id}>
              {sample ? inner : (
                <Link href={stay(`/p/${x.slug}`, v)} className="block underline-offset-4 hover:underline">
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-6">
        <Link href={`/u/${p.authorId}`} className="calm-act underline underline-offset-4">
          more by {p.authorName}
        </Link>
        <Link href={`/f/${fieldSlug(p.field)}`} className="calm-act underline underline-offset-4">
          more in {p.field.toLowerCase()}
        </Link>
      </p>
    </nav>
  );
}

export default function CalmPaper(props: Props) {
  const { v, p, me, mine, avatar, color, abstract, facts, origin, actions, buildBox, pages, folds, edit, download, onBuild, discussion, comments, next, sample, over } = props;
  const [about, setAbout] = useState(false); // b: the side panel
  const drawer = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const open = () => {
    opener.current = document.activeElement as HTMLElement | null;
    setAbout(true);
  };
  useEffect(() => {
    if (!about) return;
    drawer.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && setAbout(false);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      opener.current?.focus();
    };
  }, [about]);
  // An address that names something folded away (#history, #links, #cite, #referee) unfolds it.
  useEffect(() => {
    const unfold = () => {
      const id = window.location.hash.slice(1);
      const target = id && !id.startsWith("page-") ? document.getElementById(id) : null;
      const fold = target?.closest("details");
      if (!fold) return;
      fold.open = true;
      if (v === "b") setAbout(true);
      requestAnimationFrame(() => fold.scrollIntoView({ block: "start" }));
    };
    const first = requestAnimationFrame(unfold);
    window.addEventListener("hashchange", unfold);
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener("hashchange", unfold);
    };
  }, [v]);

  const field = (
    <Link href={`/f/${fieldSlug(p.field)}`} style={{ color }} className="inline-flex min-h-10 items-center text-[15px] font-medium underline-offset-4 hover:underline">
      {p.field.toLowerCase()}
    </Link>
  );
  const when = (
    <>
      <When at={p.publishedAt} />
      {facts.map((f) => (
        <span key={f}>, {f}</span>
      ))}
    </>
  );
  const editLink = edit && (
    <Link href={edit} className="locus-control">
      {"\\edit"}
    </Link>
  );
  const after = (
    <div className="calm-col pb-24 pt-12">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p className="calm-h2">{mine ? "what comes next?" : "what would you add?"}</p>
        <button type="button" onClick={onBuild} className="locus-control locus-primary calm-create">
          {"\\buildon"}
        </button>
      </div>
      {buildBox}
      <section id="discussion" aria-labelledby="discussion-head" className="mt-16 scroll-mt-24">
        <h2 id="discussion-head" className="calm-h2">
          {comments === 0 ? "discussion" : comments === 1 ? "1 comment" : `${comments.toLocaleString()} comments`}
        </h2>
        <div className="mt-2">{discussion}</div>
      </section>
      {v === "a" && (
        <section id="about-paper" aria-labelledby="about-head" className="mt-20 scroll-mt-24">
          <h2 id="about-head" className="calm-h2 mb-3">
            about this paper
          </h2>
          <Folds folds={folds} />
        </section>
      )}
      <ReadNext v={v} p={p} next={next} sample={sample} />
    </div>
  );

  if (v === "a")
    return (
      <>
        <header className="calm-col pt-8 lg:pt-14">
          {field}
          <h1 className="calm-h1 mt-1 text-[clamp(38px,1.4rem+3.1vw,66px)]!">
            <MathText inline text={p.title} />
          </h1>
          {abstract && <Summary text={abstract} />}
          <div className="mt-7 flex items-center gap-3.5">
            <Link href={`/u/${p.authorId}`} tabIndex={-1} aria-hidden="true" className="shrink-0">
              <Avatar url={avatar} name={p.authorName} size={46} seed={p.authorId} />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/u/${p.authorId}`} className="text-[17px] font-medium text-paper underline-offset-4 hover:underline">
                {p.authorName}
              </Link>
              <p className="calm-small">{when}</p>
            </div>
            <Follow authorId={p.authorId} me={me} paperId={p.id} />
          </div>
          {origin}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-rule py-1">
            {actions}
            <div className="flex items-center gap-2 max-sm:pb-1">
              {editLink}
              <a href={download} className="locus-control">
                <span><span className="max-sm:hidden">download </span>pdf</span>
              </a>
            </div>
          </div>
        </header>
        <div id="paper" className="mx-auto mt-6 max-w-[var(--calm-page)] scroll-mt-20 px-6 lg:px-0">
          {pages(null)}
          <span id="paper-end" className="sr-only">
            the end of the paper
          </span>
        </div>
        {after}
        {over}
        <Fonts />
      </>
    );

  return (
    <>
      <header className="mx-auto w-full max-w-[56rem] px-6 pb-4 pt-10 text-center lg:pt-20">
        {field}
        <h1 className="calm-h1 mt-2 text-[clamp(36px,1.3rem+3.4vw,68px)]!">
          <MathText inline text={p.title} />
        </h1>
        {abstract && <Summary center text={abstract} />}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
          <Link href={`/u/${p.authorId}`} className="inline-flex min-h-10 items-center gap-3 text-[17px] font-medium text-paper underline-offset-4 hover:underline">
            <Avatar url={avatar} name={p.authorName} size={36} seed={p.authorId} />
            {p.authorName}
          </Link>
          <Follow authorId={p.authorId} me={me} paperId={p.id} />
          {editLink}
        </div>
        <p className="calm-small mt-3">{when}</p>
        {origin}
      </header>
      <div id="paper" className="mx-auto mt-6 max-w-[var(--calm-page)] scroll-mt-20 px-6 lg:px-0">
        {pages(
          <>
            <span className="px-2 sm:px-3">{actions}</span>
            <button type="button" aria-expanded={about} aria-haspopup="dialog" onClick={open} className="calm-act border-l border-rule px-3 text-paper sm:px-4">
              about<span className="max-sm:hidden"> this paper</span>
            </button>
          </>,
        )}
        <span id="paper-end" className="sr-only">
          the end of the paper
        </span>
      </div>
      {after}
      {/* kept in the page while it's shut: what it holds is read once, and a link can still open into it */}
      <aside ref={drawer} role="dialog" aria-label="About this paper" tabIndex={-1} hidden={!about} className="calm-drawer outline-none">
        <div className="flex items-center justify-between gap-4 pb-3">
          <p className="calm-h2">about this paper</p>
          <button type="button" onClick={() => setAbout(false)} className="calm-act">
            close
          </button>
        </div>
        <a href={download} className="locus-control locus-primary mb-4 flex w-full">
          download pdf
        </a>
        <Folds folds={folds} />
      </aside>
      {over}
      <Fonts />
    </>
  );
}
