"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import When from "@/components/When";
import { isFollowing, setFollowing } from "@/lib/social/follow";
import { fieldColor, fieldMark, fieldSlug, fieldsOf } from "@/lib/fields";
import { say } from "@/lib/say";
import { whatWentWrong } from "@/lib/wrong";
import type { PaperPage, PublicationSummary } from "@/lib/publications";
import type { PaperNext } from "@/lib/publications/links";
import type { Hit } from "@/lib/searchResults";

// A paper, opened like an article: its field, title, summary, who wrote it, one row of actions, then the paper on the
// same column. Under it: what you'd add, the discussion, what's known about the paper in rows that open, what to read next.
// The reading page (app/p/[slug]/ReadingPage.tsx) reads and decides everything and hands over the pieces.
export type Fold = { id: string; title: string; note?: ReactNode; body: ReactNode };
type Props = {
  p: PaperPage;
  me: string | null;
  mine: boolean;
  avatar?: string;
  color: string;
  abstract: string;
  facts: string[]; // "1 min read", "2 pages"
  origin: ReactNode; // where an imported paper came from, and its license: always in sight
  actions: ReactNode;
  inside: ReactNode; // its section titles, to press
  buildBox: ReactNode;
  pages: ReactNode; // the paper itself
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
function Summary({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 420;
  return (
    <div className="mt-5">
      <TexPreview text={text} className={`text-[clamp(18px,1rem+0.25vw,20px)] leading-[1.5] text-soft [&_.katex]:text-[1em] ${long && !all ? "line-clamp-4" : "block"}`} />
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
function ReadNext({ p, next, sample }: Pick<Props, "p" | "next" | "sample">) {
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
              <span className="calm-title block [--h2:22px]">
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
                <Link href={`/p/${x.slug}`} className="block underline-offset-4 hover:underline">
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
  const { p, me, mine, avatar, color, abstract, facts, origin, actions, inside, buildBox, pages, folds, edit, download, onBuild, discussion, comments, next, sample, over } = props;
  // An address that names something folded away (#history, #links, #cite, #referee) unfolds it.
  useEffect(() => {
    const unfold = () => {
      const id = window.location.hash.slice(1);
      const target = id && !id.startsWith("page-") ? document.getElementById(id) : null;
      const fold = target?.closest("details");
      if (!fold) return;
      fold.open = true;
      requestAnimationFrame(() => fold.scrollIntoView({ block: "start" }));
    };
    const first = requestAnimationFrame(unfold);
    window.addEventListener("hashchange", unfold);
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener("hashchange", unfold);
    };
  }, []);

  const field = (
    <span className="flex flex-wrap gap-x-4">
      {fieldsOf(p).map((f) => (
        <Link key={f} href={`/f/${fieldSlug(f)}`} style={{ color: f === p.field ? color : fieldColor(f) }} className="inline-flex min-h-10 items-center pointer-coarse:min-h-11 text-[16px] font-medium underline-offset-4 hover:underline">
          {f.toLowerCase()}
        </Link>
      ))}
    </span>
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
    <Link href={edit} className="locus-control font-mono">
      {"\\edit"}
    </Link>
  );
  const after = (
    <div className="calm-col pb-24 pt-12">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p className="calm-h2">{mine ? "what comes next?" : "what would you add?"}</p>
        <button type="button" onClick={onBuild} className="locus-control font-mono locus-primary calm-create">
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
        <section id="about-paper" aria-labelledby="about-head" className="mt-20 scroll-mt-24">
          <h2 id="about-head" className="calm-h2 mb-3">
            about this paper
          </h2>
          <Folds folds={folds} />
        </section>
      <ReadNext p={p} next={next} sample={sample} />
    </div>
  );

  return (
      <>
        <header className="calm-col pt-8 lg:pt-14">
          <div aria-hidden="true" className="paper-line" />
          {field}
          <h1 className="calm-h1 mt-1">
            <MathText inline text={p.title} />
          </h1>
          {abstract && <Summary text={abstract} />}
          <div className="mt-7 flex items-center gap-3.5">
            <Link href={`/u/${p.authorId}`} tabIndex={-1} aria-hidden="true" className="shrink-0">
              <Avatar url={avatar} name={p.authorName} size={46} seed={p.authorId} />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/u/${p.authorId}`} className="text-[18px] font-medium text-paper underline-offset-4 hover:underline">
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
          {inside}
        </header>
        <div id="paper" className="mx-auto mt-6 max-w-[var(--page)] scroll-mt-20 px-6 lg:px-0">
          {pages}
          <span id="paper-end" className="sr-only">
            the end of the paper
          </span>
        </div>
        {after}
        {over}
      </>
    );
}
