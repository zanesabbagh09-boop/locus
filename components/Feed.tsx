"use client";

import Link from "next/link";
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import MathText from "@/components/MathText";
import { DeskStrip, deskBlocks } from "@/components/FeedCards";
import { fieldColor } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";
import { PROBLEM_COLORS, type ProblemStatus } from "@/lib/social/problems";
import { hueVar } from "@/lib/locus/dayColor";

// Discover's feed: the desk. Entries set like an arXiv listing, newest first and grouped by day:
//   [1]  \paper  ● mathematics  dec 10   [pdf][source][replay] (boxed controls)
//   On the spectral gap of random lifts          (Fira Sans, 600, 40px)
//   ★ best of the week                           (only the lead entry)
//   Ada Lin
//   3 ideas build on it →
//   the action icons (their counts are the paper's counts)
// and beside each paper (under it, on a phone), its desk (FeedCards: DeskStrip): a featured photo, a statement,
// its figure, the newest idea, other photos. Laid out like Are.na: the words on the left (two fifths), the
// blocks on the right.
// Ideas that build on a paper here sit under it (opened from "N ideas build on it"); an idea that builds on nothing
// here is an entry of its own. Every entry carries id="post-…" and data-post, so a link to /#post-… can find it.
// Only the first few entries are drawn; more are added as you scroll near the end. `footer` shows once all are out.

type Common = {
  id: string;
  when: number; // ms since 1970: groups the feed by day
  date: string; // "dec 5"
  field: string;
  author: string;
  authorId: string;
  bar: ReactNode; // the post row: upvote, downvote, comment, cite, read later, build on
  menu?: ReactNode; // the ⋯ at its top right: report, delete
  thread: ReactNode; // the open discussion, if it's open
};
export type PaperPost = Common & { kind: "paper"; p: PublicationSummary };
export type IdeaPost = Common & { kind: "idea"; idea: Idea; parent: PublicationSummary | null; problem?: { no: number; status: ProblemStatus } | null }; // problem: it hangs on \problems
export type FeedPost = PaperPost | IdeaPost;

// (a paper's row also says which paper, for its author's dashboard: "shown", lib/track/useImpressions.ts)
const ident = (post: FeedPost) => ({ id: `post-${post.id}`, "data-post": post.id, ...(post.kind === "paper" ? { "data-shown-paper": post.id, "data-shown-author": post.authorId } : {}) });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// [1]  \paper  ● mathematics  dec 10   [pdf][source][replay] (boxed controls)
function Meta({ n, post, kind, links }: { n: number; post: FeedPost; kind: string; links?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <MetaLine n={n} post={post} kind={kind} links={links} />
      {post.menu && <div className="-mr-3 -mt-2.5 shrink-0 sm:-mr-2 sm:-mt-1">{post.menu}</div>}
    </div>
  );
}
function MetaLine({ n, post, kind, links }: { n: number; post: FeedPost; kind: string; links?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="font-mono text-[13.5px] leading-6 text-muted">
        [{n}]&nbsp; <span className="text-soft">{"\\" + kind}</span>
        <span aria-hidden="true" className="ml-4 mr-1.5 inline-block h-2 w-2 rounded-full align-[0.05em]" style={{ background: fieldColor(post.field) }} />
        {post.field.toLowerCase()}
        <span className="ml-4 whitespace-nowrap">{post.date}</span>
      </p>
      {links && <div className="flex flex-wrap gap-1.5">{links}</div>}
    </div>
  );
}

function Author({ post }: { post: FeedPost }) {
  return (
    <p className="mt-2.5 text-[16.5px] text-soft">
      <Link href={`/u/${post.authorId}`} className="underline decoration-rule-strong underline-offset-4 transition-colors hover:text-paper hover:decoration-soft">
        {post.author}
      </Link>
    </p>
  );
}

// "★ best of the week · 41 upvotes": the lead entry's badge, on a line of its own under its title.
const Badge = ({ badge }: { badge: string | null }) => (badge ? <p className="mt-2 font-mono text-[13px] text-accent">★ {badge}</p> : null);

// "3 ideas build on it →": opens them under the paper. (Upvotes and comments are counted on the icons.)
function IdeasToggle({ ideas, open, onIdeas }: { ideas: number; open: boolean; onIdeas: () => void }) {
  if (ideas === 0) return null;
  return (
    <p className="mt-3">
      <button type="button" aria-expanded={open} onClick={onIdeas} className="locus-control">
        {plural(ideas, "idea builds", "ideas build")} on it
      </button>
    </p>
  );
}

const Bar = ({ post, className = "" }: { post: FeedPost; className?: string }) => <div className={`mt-2 ${className}`}>{post.bar}</div>;
const Thread = ({ post }: { post: FeedPost }) => (post.thread ? <div className="pb-2">{post.thread}</div> : null);
const Foot = ({ post }: { post: FeedPost }) => (
  <>
    <Bar post={post} />
    <Thread post={post} />
  </>
);

function Paper({ n, post, badge, ideas }: { n: number; post: PaperPost; badge: string | null; ideas: IdeaPost[] }) {
  const p = post.p;
  const [open, setOpen] = useState(false);
  const newest = ideas[0];
  const blocks = deskBlocks(p, newest ? { id: newest.id, body: newest.idea.body, author: newest.author, date: newest.date } : null, () => setOpen(true));
  // Wide: two columns, the words (meta, title, author, then the icons) on the left, the desk on the right.
  // Phone: one column, the desk between the words and the icons.
  return (
    <article {...ident(post)} className="scroll-mt-24 border-t border-rule pb-7 pt-6">
      <div className="lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10">
        <div className="lg:col-start-1 lg:row-start-1">
          <Meta
            n={n}
            post={post}
            kind="paper"
            links={
              <>
                <a href={p.pdfUrl} className="locus-control">
                  pdf
                </a>
                <a href={`/p/${p.slug}/source`} className="locus-control">
                  source
                </a>
                <Link href={`/p/${p.slug}?replay`} className="locus-control">
                  replay
                </Link>
              </>
            }
          />
          <h2 className="mt-2.5 max-w-[900px] text-[28px] font-semibold leading-[1.12] tracking-[-0.005em] text-paper sm:text-[34px] lg:text-[40px]">
            <Link href={`/p/${p.slug}`} className="decoration-1 underline-offset-[7px] hover:underline">
              <MathText inline text={p.title} />
            </Link>
          </h2>
          <Badge badge={badge} />
          <Author post={post} />
          <IdeasToggle ideas={ideas.length} open={open} onIdeas={() => setOpen((o) => !o)} />
        </div>
        <DeskStrip blocks={blocks} className="mt-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-1" />
        <Bar post={post} className="lg:col-start-1 lg:row-start-2 lg:self-start" />
      </div>
      <Thread post={post} />
      {open && ideas.length > 0 && (
        <div className="mt-2 border-l border-rule-strong pl-5">
          <p className="font-mono text-[12px] text-muted">% {plural(ideas.length, "idea builds", "ideas build")} on this</p>
          {ideas.map((idea) => (
            <Reply key={idea.id} post={idea} />
          ))}
        </div>
      )}
    </article>
  );
}

// An idea under the paper it builds on.
function Reply({ post }: { post: IdeaPost }) {
  return (
    <article {...ident(post)} className="scroll-mt-24 border-t border-rule pb-1 pt-4 first-of-type:border-t-0">
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[12.5px] text-muted">
          <Link href={`/u/${post.authorId}`} className="text-soft underline-offset-4 hover:underline">
            {post.author}
          </Link>
          , {post.date}
        </p>
        {post.menu && <div className="-mr-3 -mt-3 shrink-0 sm:-mr-2 sm:-mt-1.5">{post.menu}</div>}
      </div>
      <MathText text={post.idea.body} className="mt-1.5 max-w-[760px] text-[16px] leading-[1.55] text-paper" />
      <Foot post={post} />
    </article>
  );
}

// An idea standing on its own. One that ends in "?" is an open \question.
function IdeaEntry({ n, post, badge }: { n: number; post: IdeaPost; badge: string | null }) {
  const question = post.idea.body.trim().endsWith("?");
  return (
    <article {...ident(post)} className="scroll-mt-24 border-t border-rule pb-7 pt-6">
      <Meta n={n} post={post} kind={question ? "question" : "idea"} />
      <MathText text={post.idea.body} className="mt-2.5 max-w-[820px] text-[19px] leading-[1.5] text-paper" />
      <Badge badge={badge} />
      <Author post={post} />
      {post.problem && (
        <p className="mt-1 font-mono text-[13px]">
          <Link href={`/problems#problem-${post.problem.no}`} title="This is an open problem: see it on the wall" className="underline-offset-4 hover:underline" style={{ color: hueVar(PROBLEM_COLORS[post.problem.status]) }}>
            problem {post.problem.no}, {post.problem.status}
          </Link>
        </p>
      )}
      {post.parent && (
        <p className="mt-1 truncate font-mono text-[13px] text-muted">
          ↳ builds on{" "}
          <Link href={`/p/${post.parent.slug}`} className="font-sans text-[14.5px] italic text-soft underline-offset-4 hover:underline">
            <MathText inline text={post.parent.title} />
          </Link>
        </p>
      )}
      <Foot post={post} />
    </article>
  );
}

// "thu, dec 10" for a day heading.
const dayKey = (ms: number) => new Date(ms).toDateString();
const dayLabel = (ms: number) => new Date(ms).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();

const STEP = 10; // entries drawn at first, and added each time you near the end
export type FeedHandle = { showAll: () => void }; // draw every entry now (to scroll to one that isn't out yet)

// byDay: newest first, under day headings. Off (top, controversial, a search): one numbered list, in the given order.
export default function Feed({ posts, leadId, badge, byDay = true, footer, ref }: { posts: FeedPost[]; leadId: string | null; badge: string | null; byDay?: boolean; footer?: ReactNode; ref?: Ref<FeedHandle> }) {
  const [count, setCount] = useState(STEP);
  const end = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({ showAll: () => flushSync(() => setCount(Number.MAX_SAFE_INTEGER)) }), []);

  const here = new Set(posts.filter((x) => x.kind === "paper").map((x) => x.id));
  const under = (post: FeedPost) => (post.kind === "idea" && post.parent && here.has(post.parent.id) ? post.parent.id : null); // the paper this idea sits under
  const replies = new Map<string, IdeaPost[]>(); // newest first, as the posts come
  posts.forEach((post) => {
    const root = under(post);
    if (root && post.kind === "idea") replies.set(root, [...(replies.get(root) ?? []), post]);
  });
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

  const entry = (post: FeedPost, n: number) =>
    post.kind === "paper" ? (
      <Paper key={post.id} n={n} post={post} badge={post.id === leadId ? badge : null} ideas={replies.get(post.id) ?? []} />
    ) : (
      <IdeaEntry key={post.id} n={n} post={post} badge={post.id === leadId ? badge : null} />
    );

  // Day groups, in order. (Counted from everything loaded, not only what's drawn so far.)
  const days: { key: string; label: string; posts: FeedPost[]; papers: number; ideas: number }[] = [];
  if (byDay)
    for (const post of roots) {
      const key = dayKey(post.when);
      let day = days.at(-1);
      if (!day || day.key !== key) days.push((day = { key, label: dayLabel(post.when), posts: [], papers: 0, ideas: 0 }));
      day.posts.push(post);
      if (post.kind === "paper") day.papers++;
      else day.ideas++;
    }

  let n = 0;
  return (
    <div className="mt-6">
      {byDay
        ? days.map((day) => {
            const drawn = day.posts.filter((post) => shown.includes(post));
            if (drawn.length === 0) return null;
            const tally = [day.papers && plural(day.papers, "paper"), day.ideas && plural(day.ideas, "idea")].filter(Boolean).join(", ");
            return (
              <section key={day.key} aria-label={day.label}>
                <h3 className="pb-1 font-mono text-[clamp(1.25rem,1rem+0.8vw,1.375rem)] font-normal leading-tight text-soft [section+section>&]:pt-1">
                  {day.label} <span className="text-[14px] font-normal text-muted">({tally})</span>
                </h3>
                {drawn.map((post) => entry(post, ++n))}
              </section>
            );
          })
        : shown.map((post) => entry(post, ++n))}
      {more ? <div ref={end} aria-hidden="true" className="h-px" /> : footer}
    </div>
  );
}
