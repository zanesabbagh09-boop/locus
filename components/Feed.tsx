"use client";

import Link from "next/link";
import { Fragment, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import MathText from "@/components/MathText";
import SparkLine, { SparkRows } from "@/components/SparkLine";
import type { Glyph } from "@/lib/dots/glyph";
import type { Sparks } from "@/lib/ideas/sparks";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";
import type { ProblemStatus } from "@/lib/social/problems";
import { sameDay } from "@/lib/date";
import When from "@/components/When";
import { CalmIdeaRow, CalmPaperRow } from "@/components/calm/CalmRow";
import { LookFeed, type Look } from "@/components/calm/Looks";
import { avatarsFor } from "@/lib/profile/avatar";

// Discover's feed: one list with space between its rows, each with its own date (components/calm/CalmRow.tsx draws them).
// Ideas shared the same day as the paper they build on are folded under it. Ten rows are drawn, and ten more each time
// you near the end.

type Common = {
  id: string;
  when: number; // ms since 1970
  field: string;
  author: string;
  authorId: string;
  bar: ReactNode; // the post row: upvote, downvote, comment, cite, read later, build on
  menu?: ReactNode; // the ⋯ at its top right: report, delete
  thread: ReactNode; // the open discussion, if it's open
  sparks?: Sparks; // what it builds on, and what was built on it
};
export type PaperPost = Common & { kind: "paper"; p: PublicationSummary };
export type IdeaPost = Common & { kind: "idea"; idea: Idea; parent: PublicationSummary | null; from?: { id: string; body: string | null } | null; editing?: ReactNode; problem?: { no: number; status: ProblemStatus } | null }; // from: the idea it builds on (body: null when it isn't in the feed); editing: the box its words are being changed in; problem: it hangs on \problems
export type FeedPost = PaperPost | IdeaPost;

// (a paper's row also says which paper, for its author's dashboard: "shown", lib/track/useImpressions.ts)
const ident = (post: FeedPost) => ({ id: `post-${post.id}`, "data-post": post.id, "data-post-key": `${post.kind}:${post.id}`, tabIndex: -1, ...(post.kind === "paper" ? { "data-shown-paper": post.id, "data-shown-author": post.authorId } : {}) });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const NO_SPARKS: Sparks = { on: [], grew: [] };
const Thread = ({ post }: { post: FeedPost }) => (post.thread ? <div className="pb-2 pt-2">{post.thread}</div> : null);
type Hot = { hot: string | null; onHot?: (id: string | null) => void };
const pointing = (post: FeedPost, { hot, onHot }: Hot) => ({
  "data-hot": hot === post.id ? "" : undefined,
  onPointerEnter: (e: React.PointerEvent) => e.pointerType !== "touch" && onHot?.(post.id),
  onPointerLeave: () => onHot?.(null),
});

// An idea under the paper it builds on. One with a row of its own further up is only quoted here, and leads there.
function Reply({ post, elsewhere }: { post: IdeaPost; elsewhere: boolean }) {
  const [open, setOpen] = useState(false);
  const grew = post.sparks?.grew ?? NO_SPARKS.grew;
  return (
    <article {...(elsewhere ? {} : ident(post))} className="scroll-mt-24 border-t border-rule pb-1 pt-4 first-of-type:border-t-0">
      <div className="flex items-start justify-between gap-3">
        <p className="locus-meta text-muted">
          <Link href={`/u/${post.authorId}`} className="text-soft underline-offset-4 hover:underline">
            {post.author}
          </Link>,{" "}
          <When at={post.when} />
          {post.idea.editedAt && ", edited"}
        </p>
        {post.menu && !elsewhere && <div className="-mr-3 -mt-3 shrink-0 sm:-mr-2 sm:-mt-1.5">{post.menu}</div>}
      </div>
      {(!elsewhere && post.editing) || <MathText text={post.idea.body} className="mt-1.5 max-w-[60ch] text-[17px] leading-[1.45] text-paper [overflow-wrap:anywhere]" />}
      {elsewhere ? (
        <a href={`#post-${post.id}`} className="locus-link locus-meta mb-3 mt-2 text-soft hover:text-paper">
          open it
        </a>
      ) : (
        <>
          {grew.length > 0 && (
            <p>
              <SparkLine self={{ kind: "idea", field: post.field }} sparks={{ on: [], grew }} open={open} onToggle={() => setOpen((o) => !o)} />
            </p>
          )}
          {open && (
            <div className="border-l border-rule-strong pl-5">
              <SparkRows label="it sparked" sparks={grew} />
            </div>
          )}
          <div className="-ml-2.5 mt-1">{post.bar}</div>
          <Thread post={post} />
        </>
      )}
    </article>
  );
}

const STEP = 10; // rows drawn at first, and added each time you near the end
// showAll: draw every row now (to scroll to one that isn't out yet). unfold: open the paper an idea is tucked under.
export type FeedHandle = { showAll: () => void; unfold: (ideaId: string) => void };

// byDate: the posts come newest first (off: "top", in its own order).
// `between`: what goes after the newest day's rows (the fortnight's timeline), when they're by date. `glyphs`: glyphs already at hand (the demo's).
export default function Feed({
  posts,
  leadId,
  badge,
  byDate = true,
  footer,
  glyphs: given,
  hot = null,
  onHot,
  ref,
  after,
  opens = false,
  look = null,
}: {
  look?: Look | null; // one of the demos
  opens?: boolean; // the first paper is drawn larger (Discover)
  after?: { at: number; node: ReactNode }[]; // …and what stands between them, after so many rows
  posts: FeedPost[];
  leadId: string | null;
  badge: string | null;
  byDate?: boolean;
  footer?: ReactNode;
  glyphs?: Record<string, Glyph>;
  hot?: string | null;
  onHot?: (id: string | null) => void;
  ref?: Ref<FeedHandle>;
}) {
  const [count, setCount] = useState(STEP);
  const end = useRef<HTMLDivElement>(null);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set()); // papers whose ideas are open
  const fold = (id: string) => setUnfolded((was) => new Set(was.has(id) ? [...was].filter((x) => x !== id) : [...was, id]));

  const here = new Map(posts.filter((x) => x.kind === "paper").map((x) => [x.id, x.when]));
  // the paper this idea sits under
  const under = (post: FeedPost) => {
    const paper = post.kind === "idea" ? post.parent?.id : undefined;
    return paper && here.has(paper) && (!byDate || sameDay(here.get(paper)!, post.when)) ? paper : null;
  };
  const replies = new Map<string, { post: IdeaPost; elsewhere: boolean }[]>(); // newest first, as the posts come; elsewhere: it has a row of its own
  posts.forEach((post) => {
    if (post.kind === "idea" && post.parent && here.has(post.parent.id)) replies.set(post.parent.id, [...(replies.get(post.parent.id) ?? []), { post, elsewhere: under(post) === null }]);
  });
  useImperativeHandle(ref, () => ({
    showAll: () => flushSync(() => setCount(Number.MAX_SAFE_INTEGER)),
    unfold: (ideaId) => {
      const paper = [...replies].find(([, ideas]) => ideas.some((x) => x.post.id === ideaId && !x.elsewhere))?.[0];
      if (paper && !unfolded.has(paper)) flushSync(() => fold(paper));
    },
  }));
  const roots = posts.filter((post) => under(post) === null);
  const shown = roots.slice(0, count);

  const more = roots.length > count;
  // Near the end of what's drawn: draw the next few. (Watched again after each step, in case the end is still in view.)
  useEffect(() => {
    const el = end.current;
    if (!el || !more) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setCount((c) => c + STEP), { rootMargin: "900px 0px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [more, count]);

  // The calmer rows show who wrote each: their photos, asked for as the rows come.
  const [faces, setFaces] = useState<Record<string, string>>({});
  const authors = [...new Set(shown.map((post) => post.authorId).filter(Boolean))].join(",");
  useEffect(() => {
    if (!authors) return;
    let cancelled = false;
    avatarsFor(authors.split(","))
      .then((found) => !cancelled && setFaces((was) => ({ ...was, ...found })))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authors]);
  const rowOf = (post: FeedPost) => {
    const sparks = post.sparks ?? NO_SPARKS;
    const ideas = replies.get(post.id) ?? [];
    const open = unfolded.has(post.id);
    const on = post.kind === "paper" ? sparks.on : NO_SPARKS.on;
    const links = on.length + sparks.grew.length;
    return {
      face: faces[post.authorId],
      note: post.id === leadId ? badge : null,
      attrs: { ...ident(post), ...pointing(post, { hot, onHot }) },
      sparked: links > 0 && (
        <button type="button" aria-expanded={open} onClick={() => fold(post.id)} className="calm-act underline decoration-rule-strong underline-offset-4">
          {sparks.grew.length > 0 ? `${plural(sparks.grew.length, "work")} built on this` : `builds on ${plural(on.length, "work")}`}
        </button>
      ),
      folded: open && links > 0 && (
        <div className="mt-2 pl-10">
          <SparkRows label="it builds on" sparks={on} />
          <SparkRows label="built on it" sparks={sparks.grew.filter((s) => !ideas.some((x) => x.post.id === s.id))} />
          {ideas.map(({ post: idea, elsewhere }) => (
            <Reply key={idea.id} post={idea} elsewhere={elsewhere} />
          ))}
          {post.kind === "paper" && (
            <Link href={`/p/${post.p.slug}/tree`} className="calm-act underline underline-offset-4">
              see the whole family tree
            </Link>
          )}
        </div>
      ),
    };
  };
  const entry = (post: FeedPost, first: boolean) => {
    const row = rowOf(post);
    return post.kind === "paper" ? <CalmPaperRow big={first && opens} post={post} glyph={given?.[post.id]} {...row} /> : <CalmIdeaRow post={post} {...row} />;
  };
  if (look)
    return (
      <div className="look">
        <LookFeed look={look} pieces={shown.map((post) => ({ post, glyph: given?.[post.id], ...rowOf(post) }))} after={after ?? []} more={more} />
        {more ? <div ref={end} aria-hidden="true" className="h-px" /> : footer && <div className="locus-wrap">{footer}</div>}
      </div>
    );
  return (
      <div className="calm-feed">
        {shown.map((post, i) => (
          <Fragment key={post.id}>
            {after?.find((x) => x.at === i)?.node}
            {entry(post, i === 0)}
          </Fragment>
        ))}
        {!more && after?.filter((x) => x.at >= shown.length).map((x) => <Fragment key={x.at}>{x.node}</Fragment>)}
        {more ? <div ref={end} aria-hidden="true" className="h-px" /> : footer}
      </div>
    );
}
