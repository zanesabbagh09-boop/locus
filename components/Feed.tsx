"use client";

import Link from "next/link";
import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import { PaperVisual } from "@/components/FeedCards";
import { fieldColor } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";
import { PROBLEM_COLORS, type ProblemStatus } from "@/lib/social/problems";

// Discover's feed: letters, in threads.
// One wide reading column. Every paper is set like a letter (who wrote it, a big title, how it opens, the top
// of its first page, a statement from inside it), and the ideas that build on it sit underneath as replies,
// joined to it by a line. An idea that builds on nothing here is a letter of its own, set as a quotation.
// Each letter is a blueprint box (globals.css: .locus-box) with its corners marked in its field's color.
// Every post carries id="post-…" and data-post, so the flower can find it and light it.
// Only the first few letters are drawn; more are added as you scroll near the end (every paper draws the top of
// its first page, so drawing a hundred at once is slow). `footer` shows once they're all out.

type Common = {
  id: string;
  date: string; // "dec 5"
  field: string;
  author: string;
  authorId: string;
  avatar?: string;
  bar: ReactNode; // vote, discuss, build on, cite…
  thread: ReactNode; // the open discussion, if it's open
};
export type PaperPost = Common & { kind: "paper"; p: PublicationSummary };
export type IdeaPost = Common & { kind: "idea"; idea: Idea; parent: PublicationSummary | null; problem?: { no: number; status: ProblemStatus } | null }; // problem: it hangs on \problems
export type FeedPost = PaperPost | IdeaPost;

const tone = (field: string) => ({ "--field": fieldColor(field) }) as CSSProperties;
const ident = (post: FeedPost) => ({ id: `post-${post.id}`, "data-post": post.id });
const LINK = "underline-offset-4 hover:underline";
const UPRIGHT = new Set(["Definition", "Remark", "Example", "Note"]); // set upright in LaTeX; the rest are italic

function Byline({ post, size, tag }: { post: FeedPost; size: number; tag?: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-soft">
      <Avatar url={post.avatar} name={post.author} size={size} color={fieldColor(post.field)} seed={post.authorId} />
      <Link href={`/u/${post.authorId}`} className={`text-paper ${LINK}`}>
        {post.author}
      </Link>
      <span className="font-mono text-[12px] text-muted">
        · {post.date} · <span style={{ color: fieldColor(post.field) }}>{post.field.toLowerCase()}</span>
      </span>
      {post.kind === "idea" && post.problem && (
        <Link
          href={`/problems#problem-${post.problem.no}`}
          title="This is an open problem: see it on the wall"
          className="-rotate-1 border px-1.5 py-0.5 font-mono text-[10.5px] uppercase leading-none tracking-[0.2em] transition-opacity hover:opacity-75"
          style={{ color: PROBLEM_COLORS[post.problem.status], borderColor: PROBLEM_COLORS[post.problem.status] }}
        >
          problem {post.problem.no} · {post.problem.status}
        </Link>
      )}
      {tag && <span className="ml-auto font-mono text-[12px] text-muted">{tag}</span>}
    </p>
  );
}

const Foot = ({ post }: { post: FeedPost }) => (
  <>
    <div className="mt-2 flex flex-wrap items-center gap-1">{post.bar}</div>
    {post.thread && <div className="pb-2">{post.thread}</div>}
  </>
);

// A statement from inside the paper (its first theorem, or an equation), set the way the paper sets it.
function Inside({ p }: { p: PublicationSummary }) {
  const f = p.fragments?.find((x) => x.kind === "theorem") ?? p.fragments?.[0];
  if (!f) return null;
  return (
    <div className="mt-5 border-l-2 border-[var(--field)] pl-5">
      <p className="flex items-baseline justify-between gap-3 font-mono text-[12px] text-muted">
        <span>% from inside</span>
        <Link href={`/p/${p.slug}/card/${p.fragments.indexOf(f) + 1}`} title="This statement by itself: a card with its own link and picture" className="transition-colors hover:text-accent">
          its card ↗
        </Link>
      </p>
      {f.kind === "theorem" ? (
        <p className="mt-1.5 text-[17.5px] leading-[1.6] text-paper [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden">
          <b>{f.env}</b>
          {f.title && (
            <>
              {" "}
              (<MathText inline text={f.title} />)
            </>
          )}
          <b>.</b> <MathText inline text={f.tex} className={UPRIGHT.has(f.env) ? undefined : "italic"} />
        </p>
      ) : (
        <MathText text={`$$${f.tex}$$`} className="overflow-x-auto overflow-y-hidden text-[18px] text-paper [&_.katex-display]:my-2" />
      )}
    </div>
  );
}

function Paper({ post, badge }: { post: PaperPost; badge: string | null }) {
  const p = post.p;
  const opening = p.abstract || p.excerpt;
  return (
    <article {...ident(post)} className="scroll-mt-24">
      <Byline post={post} size={30} tag={"\\paper"} />
      {badge && <p className="mt-3 font-mono text-[12.5px] text-accent">★ {badge}</p>}
      <h2 className="mt-3 text-[30px] leading-[1.12] text-paper sm:text-[36px]">
        <Link href={`/p/${p.slug}`} className="underline-offset-[6px] hover:underline">
          <MathText inline text={p.title} />
        </Link>
      </h2>
      {opening && <MathText inline text={opening} className="mt-3 line-clamp-4 text-[18.5px] leading-[1.65] text-soft hyphens-auto" />}
      <figure className="mt-6 border border-rule bg-ink p-3">
        <PaperVisual p={p} size="lead" />
      </figure>
      <Inside p={p} />
      <Link href={`/p/${p.slug}`} className={`mt-5 inline-block font-mono text-[13px] text-accent ${LINK}`}>
        keep reading →
      </Link>
      <Foot post={post} />
    </article>
  );
}

// An idea standing on its own: a quotation. One that ends in "?" is an open question.
function Letter({ post, badge }: { post: IdeaPost; badge: string | null }) {
  const question = post.idea.body.trim().endsWith("?");
  return (
    <article {...ident(post)} className="scroll-mt-24">
      <Byline post={post} size={30} tag={question ? "\\question" : "\\idea"} />
      {badge && <p className="mt-3 font-mono text-[12.5px] text-accent">★ {badge}</p>}
      <div className={`mt-4 border-l-2 border-[var(--field)] pl-5 ${question ? "border-dashed" : ""}`}>
        <MathText text={post.idea.body} className="text-[22px] leading-[1.5] text-paper" />
      </div>
      {post.parent && (
        <p className="mt-3 truncate font-mono text-[12px] text-muted">
          ↳ builds on{" "}
          <Link href={`/p/${post.parent.slug}`} className={`font-serif text-[15px] italic text-soft ${LINK}`}>
            <MathText inline text={post.parent.title} />
          </Link>
        </p>
      )}
      <Foot post={post} />
    </article>
  );
}

// An idea under the paper it builds on.
function Reply({ post, last }: { post: IdeaPost; last: boolean }) {
  return (
    <article {...ident(post)} className="relative scroll-mt-24 pb-1 pl-9 pt-5" style={tone(post.field)}>
      {/* the line down from the paper, with an elbow across to this reply */}
      <span aria-hidden="true" className={`absolute left-0 top-0 w-px bg-rule-strong ${last ? "h-[2.1rem]" : "h-full"}`} />
      <span aria-hidden="true" className="absolute left-0 top-[2.1rem] h-px w-6 bg-rule-strong" />
      <Byline post={post} size={24} />
      <MathText text={post.idea.body} className="mt-2 text-[18px] leading-[1.55] text-paper" />
      <Foot post={post} />
    </article>
  );
}

const STEP = 10; // letters drawn at first, and added each time you near the end
export type FeedHandle = { showAll: () => void }; // draw every letter now (to scroll to one that isn't out yet)

export default function Feed({ posts, leadId, badge, footer, ref }: { posts: FeedPost[]; leadId: string | null; badge: string | null; footer?: ReactNode; ref?: Ref<FeedHandle> }) {
  const [count, setCount] = useState(STEP);
  const end = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({ showAll: () => flushSync(() => setCount(Number.MAX_SAFE_INTEGER)) }), []);

  const here = new Set(posts.filter((x) => x.kind === "paper").map((x) => x.id));
  const under = (post: FeedPost) => (post.kind === "idea" && post.parent && here.has(post.parent.id) ? post.parent.id : null); // the paper this idea sits under
  const replies = new Map<string, IdeaPost[]>();
  const place = new Map<string, number>(); // a thread sits where its newest piece is: a fresh reply brings its paper back up
  posts.forEach((post, i) => {
    const root = under(post) ?? post.id;
    if (!place.has(root)) place.set(root, i);
    if (post.kind === "idea" && root !== post.id) replies.set(root, [...(replies.get(root) ?? []), post]);
  });
  const roots = posts
    .filter((post) => under(post) === null)
    .sort((a, b) => (a.id === leadId ? -1 : b.id === leadId ? 1 : (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0))); // the best of the week leads

  const more = roots.length > count;
  // Near the end of what's drawn: draw the next few. (Watched again after each step, in case the end is still in view.)
  useEffect(() => {
    const el = end.current;
    if (!el || !more) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setCount((c) => c + STEP), { rootMargin: "900px 0px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [more, count]);

  return (
    <div className="mx-auto mt-6 flex max-w-[780px] flex-col gap-5">
      {roots.slice(0, count).map((post) => {
        const list = replies.get(post.id) ?? [];
        const lead = post.id === leadId ? badge : null;
        return (
          <section key={post.id} className={`locus-box px-5 pb-4 pt-6 sm:px-8 ${post.kind === "idea" && post.idea.body.trim().endsWith("?") ? "border-dashed" : ""}`} style={tone(post.field)}>
            {post.kind === "paper" ? <Paper post={post} badge={lead} /> : <Letter post={post} badge={lead} />}
            {list.length > 0 && (
              <div className="mt-4 border-t border-rule pt-4">
                <p className="font-mono text-[12px] text-muted">
                  % {list.length} {list.length === 1 ? "idea builds" : "ideas build"} on this
                </p>
                <div className="ml-3">
                  {list.map((reply, i) => (
                    <Reply key={reply.id} post={reply} last={i === list.length - 1} />
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })}
      {more ? <div ref={end} aria-hidden="true" className="h-px" /> : footer}
    </div>
  );
}
