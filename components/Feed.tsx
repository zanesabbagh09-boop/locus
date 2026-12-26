"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import GraphView from "@/components/GraphView";
import DotFrame from "@/components/dots/DotFrame";
import DotGlyph, { GlyphKey } from "@/components/dots/DotGlyph";
import { glyphOfSummary, sectionCount, type Glyph } from "@/lib/dots/glyph";
import { useGlyph } from "@/lib/dots/useGlyph";
import { fieldColor, fieldHex, fieldMark } from "@/lib/fields";
import SparkLine, { SparkRows } from "@/components/SparkLine";
import type { Sparks } from "@/lib/ideas/sparks";
import { MARK_NAME, tally as countMarks, type Mark } from "@/lib/dots/glyph";
import { useFieldColors } from "@/lib/fieldColors";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";
import { PROBLEM_COLORS, type ProblemStatus } from "@/lib/social/problems";
import { hueVar } from "@/lib/locus/dayColor";
import { sameDay } from "@/lib/date";
import When from "@/components/When";
import { CalmIdeaRow, CalmPaperRow } from "@/components/calm/CalmRow";
import { avatarsFor } from "@/lib/profile/avatar";
import type { Calm } from "@/lib/useCalm";

// Discover's feed: one list, rows between hairlines, each with its own date. A paper's row, on a 12-column grid:
//   columns 1–7   [1] \paper ● mathematics, dec 12       (mono, in the field's color)
//                 On the spectral gap of random lifts    (the row title: heavy, tight, 28–44px)
//                 Ada Lin                                (in the field's color)
//                 its abstract, two lines, math typeset
//                 the action icons
//   columns 9–12  a thin frame: its figure, drawn in points, or else its glyph (components/dots/DotGlyph.tsx)
// On a phone the frame goes under the abstract at full width. No boxes round rows, no pdf or source buttons.
// An idea that builds on a paper of the same day sits under it (opened from its spark line). On a later day it's
// a row of its own, that day, or nobody would see it's new; the paper still lists it. An idea on nothing here is a row too. Every row carries id="post-…" and data-post, so a link to /#post-… can find it.
// Pointing at a row tells the page (`onHot`), which lights its dot in the cloud; a dot pointed at in the cloud
// lights its row's hairline (`hot`). Only the first few rows are drawn; more are added as you scroll near the end.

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
const ROW = "locus-row scroll-mt-24 border-t border-rule py-12 transition-[border-color] duration-150 data-[hot]:border-paper";

// [1] \paper ● mathematics, dec 12, all of it in the field's color (its text version: 4.5:1 in both themes).
function Meta({ n, post, kind }: { n: number; post: FeedPost; kind: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <p className="locus-meta" style={{ color: fieldColor(post.field) }}>
        [{n}] {"\\" + kind}
        <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(post.field) }} />
        {post.field.toLowerCase()}, <When at={post.when} />
        {post.kind === "idea" && post.idea.editedAt && ", edited"}
      </p>
      {post.menu && <div className="-mr-3 -mt-2.5 shrink-0 sm:-mr-2 sm:-mt-2">{post.menu}</div>}
    </div>
  );
}

function Author({ post }: { post: FeedPost }) {
  if (!post.authorId) return <p className="mt-1 flex min-h-10 items-center text-[16px]" style={{ color: fieldColor(post.field) }}>{post.author}</p>; // (a preview, signed out)
  return (
    <p className="mt-1 text-[16px]">
      <Link href={`/u/${post.authorId}`} style={{ color: fieldColor(post.field) }} className="inline-flex min-h-10 items-center underline decoration-current/40 underline-offset-4 transition-[text-decoration-color] hover:decoration-current">
        {post.author}
      </Link>
    </p>
  );
}

// "★ best of the week, 41 upvotes": the lead row's line, under its title.
const Badge = ({ badge }: { badge: string | null }) => (badge ? <p className="locus-eyebrow mt-3 text-paper">★ {badge}</p> : null);

// What stands beside a paper: its figure, drawn in points like everything else here, or its glyph.
function PaperFrame({ p, glyph: given, legend, onMarked }: { p: PublicationSummary; glyph?: Glyph; legend: boolean; onMarked: (id: string) => void }) {
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  const box = useRef<HTMLAnchorElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && (setNear(true), watcher.disconnect()), { rootMargin: "600px 0px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  // (the figure is redrawn in points, in the field's color and greys of it: on this page the only color is a field's)
  const hex = fieldHex(p.field);
  const figure = useMemo(() => (p.featuredGraph ? { ...p.featuredGraph, style: "points" as const, look: undefined, series: p.featuredGraph.series.map((s, i) => ({ ...s, color: i === 0 ? hex : toward(hex, i) })) } : null), [p.featuredGraph, hex]);
  const fetched = useGlyph(p.id, p.updatedAt, !given && near && !figure);
  const read = given ?? fetched;
  const glyph = read ?? glyphOfSummary(p.sections ?? [], p.fragments ?? []);
  const color = fieldColor(p.field);
  const counts = countMarks(glyph);
  const sections = sectionCount(glyph);
  const marked = !figure && glyph.rows.some((row) => row.marks.length > 0);
  useEffect(() => {
    if (marked) onMarked(p.id);
  }, [marked, onMarked, p.id]);
  const said = [glyph.pages !== null && plural(glyph.pages, "page"), sections > 0 && plural(sections, "section"), ...(Object.keys(counts) as Mark[]).filter((mark) => counts[mark] > 0).map((mark) => plural(counts[mark], MARK_NAME[mark]))].filter(Boolean).join(", ");
  return (
    <>
    {!figure && <p className="sr-only">{said}</p>}
    <Link ref={box} href={`/p/${p.slug}`} tabIndex={-1} aria-hidden="true" className="block">
      {figure ? (
        <DotFrame caption={figure.title ? `figure 1: ${figure.title}` : "figure 1"}>{near && <GraphView graph={figure} color={fieldHex(p.field)} width={320} height={170} compact />}</DotFrame>
      ) : (
        <DotFrame caption={[glyph.pages !== null ? plural(glyph.pages, "page") : null, sections > 0 && plural(sections, "section")].filter(Boolean).join(", ")}>
          <DotGlyph glyph={glyph} color={color} label="" />
          {legend && <GlyphKey all glyph={{ ...glyph, pages: null }} color={color} className="mt-3 [&>span:first-child]:hidden" />}
        </DotFrame>
      )}
    </Link>
    </>
  );
}

// A step from a field's color toward grey: a figure's second and later series, told apart by tone.
function toward(hex: string, step: number) {
  const n = parseInt(hex.replace("#", ""), 16);
  const t = Math.min(1, 0.55 + 0.25 * (step - 1));
  const mix = (v: number) => Math.round(v + (138 - v) * t);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => mix(v).toString(16).padStart(2, "0")).join("")}`;
}

const NO_SPARKS: Sparks = { on: [], grew: [] };
const Thread = ({ post }: { post: FeedPost }) => (post.thread ? <div className="pb-2 pt-2">{post.thread}</div> : null);
type Hot = { hot: string | null; onHot?: (id: string | null) => void };
const pointing = (post: FeedPost, { hot, onHot }: Hot) => ({
  "data-hot": hot === post.id ? "" : undefined,
  onPointerEnter: (e: React.PointerEvent) => e.pointerType !== "touch" && onHot?.(post.id),
  onPointerLeave: () => onHot?.(null),
});

function Paper({ n, post, badge, ideas, open, onFold, glyph, legend, onMarked, ...hot }: { n: number; post: PaperPost; badge: string | null; ideas: { post: IdeaPost; elsewhere: boolean }[]; open: boolean; onFold: (id: string) => void; glyph?: Glyph; legend: boolean; onMarked: (id: string) => void } & Hot) {
  const p = post.p;
  const sparks = post.sparks ?? NO_SPARKS;
  const linked = sparks.on.length + sparks.grew.length > 0;
  const opening = p.abstract || p.excerpt; // (an excerpt with math in it was cut from the paper's source: lib/publications/excerpts.ts)
  return (
    <article {...ident(post)} {...pointing(post, hot)} className={ROW}>
      <div className="locus-grid gap-y-6 lg:grid-rows-[auto_1fr]">
        <div className="col-span-12 lg:col-span-7 lg:row-start-1">
          <Meta n={n} post={post} kind="paper" />
          <h2 className="locus-title mt-3 line-clamp-4">
            <Link data-open href={`/p/${p.slug}`} className="decoration-2 underline-offset-[6px] hover:underline">
              <MathText inline text={p.title} />
            </Link>
          </h2>
          <Badge badge={badge} />
          <Author post={post} />
          {opening && <TexPreview text={opening} className="locus-copy mt-4 line-clamp-2 [&_.katex]:text-[1em]" />}
          {linked && (
            <p className="mt-3">
              <SparkLine self={{ kind: "paper", field: p.field }} sparks={sparks} open={open} onToggle={() => onFold(p.id)} />
            </p>
          )}
        </div>
        <div className="col-span-12 lg:col-span-4 lg:col-start-9 lg:row-span-2 lg:row-start-1">
          <PaperFrame p={p} glyph={glyph} legend={legend} onMarked={onMarked} />
        </div>
        <div className="col-span-12 -ml-2.5 lg:col-span-7 lg:row-start-2 lg:self-start">{post.bar}</div>
      </div>
      <Thread post={post} />
      {open && linked && (
        <div className="mt-4 border-l border-rule-strong pl-5">
          <SparkRows label="it builds on" sparks={sparks.on} />
          <SparkRows label="and it sparked" sparks={sparks.grew.filter((s) => !ideas.some((x) => x.post.id === s.id))} />
          {ideas.map(({ post: idea, elsewhere }) => (
            <Reply key={idea.id} post={idea} elsewhere={elsewhere} />
          ))}
          <p className="border-t border-rule pt-2">
            <Link href={`/p/${p.slug}/tree`} className="locus-link locus-meta text-soft hover:text-paper">
              {"\\tree"}
            </Link>
          </p>
        </div>
      )}
    </article>
  );
}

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
      {(!elsewhere && post.editing) || <MathText text={post.idea.body} className="mt-1.5 max-w-[60ch] text-[16px] leading-[1.45] text-paper [overflow-wrap:anywhere]" />}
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

// An idea standing on its own. One that ends in "?" is an open \question.
function IdeaEntry({ n, post, badge, open, onFold, ...hot }: { n: number; post: IdeaPost; badge: string | null; open: boolean; onFold: (id: string) => void } & Hot) {
  const sparks = post.sparks ?? NO_SPARKS; // (what it builds on is said in its own line)
  const question = post.idea.body.trim().endsWith("?");
  return (
    <article {...ident(post)} {...pointing(post, hot)} className={ROW}>
      <div className="locus-grid">
        <div className="col-span-12 lg:col-span-9">
          <Meta n={n} post={post} kind={question ? "question" : "idea"} />
          {post.editing || <MathText text={post.idea.body} className="mt-3 max-w-[34ch] text-[clamp(20px,1rem+0.8vw,27px)] font-medium leading-[1.18] tracking-[-0.02em] text-paper locus-idea [overflow-wrap:anywhere]" />}
          <Badge badge={badge} />
          <Author post={post} />
          {post.problem && (
            <p className="locus-meta mt-2">
              <Link href={`/problems#problem-${post.problem.no}`} title="This is an open problem: see it on the wall" className="underline-offset-4 hover:underline" style={{ color: hueVar(PROBLEM_COLORS[post.problem.status]) }}>
                problem {post.problem.no}, {post.problem.status}
              </Link>
            </p>
          )}
          {post.parent && (
            <p className="mt-2 min-w-0">
              <Link href={`/p/${post.parent.slug}`} className="locus-link locus-meta max-w-full text-soft hover:text-paper">
                <span className="shrink-0">builds on</span>
                <span className="truncate font-sans text-[15px] font-bold tracking-[-0.02em] text-paper">
                  <MathText inline text={post.parent.title} />
                </span>
              </Link>
            </p>
          )}
          {post.from && (
            <p className="mt-2 min-w-0">
              <a href={`/#post-${post.from.id}`} className="locus-link locus-meta max-w-full text-soft hover:text-paper">
                <span className="shrink-0">builds on{post.from.body === null && " an idea"}</span>
                {post.from.body !== null && (
                  <span className="truncate font-sans text-[15px] font-bold tracking-[-0.02em] text-paper">
                    <MathText inline text={post.from.body} />
                  </span>
                )}
              </a>
            </p>
          )}
          {sparks.grew.length > 0 && (
            <p className="mt-2">
              <SparkLine self={{ kind: "idea", field: post.field }} sparks={{ on: [], grew: sparks.grew }} open={open} onToggle={() => onFold(post.id)} />
            </p>
          )}
          <div className="-ml-2.5 mt-3">{post.bar}</div>
        </div>
      </div>
      <Thread post={post} />
      {open && sparks.grew.length > 0 && (
        <div className="mt-4 border-l border-rule-strong pl-5">
          <SparkRows label={question ? "answers, and ideas on it" : "built on it"} sparks={sparks.grew} />
        </div>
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
  between,
  glyphs: given,
  hot = null,
  onHot,
  ref,
  calm = null,
  after,
}: {
  calm?: Calm; // the calmer rows (components/calm/)
  after?: { at: number; node: ReactNode }[]; // …and what stands between them, after so many rows
  posts: FeedPost[];
  leadId: string | null;
  badge: string | null;
  byDate?: boolean;
  footer?: ReactNode;
  between?: ReactNode;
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

  // The key to a glyph's marks is printed once: on the first paper drawn whose frame holds marks (not a figure, not a
  // bare list of sections). Which those are is known as their glyphs are read, so each says so when it is.
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const onMarked = useCallback((id: string) => setMarked((was) => (was.has(id) ? was : new Set(was).add(id))), []);
  const keyed = shown.find((post) => post.kind === "paper" && marked.has(post.id))?.id;
  // The calmer rows show who wrote each: their photos, asked for as the rows come.
  const [faces, setFaces] = useState<Record<string, string>>({});
  const authors = calm ? [...new Set(shown.map((post) => post.authorId).filter(Boolean))].join(",") : "";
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
  const calmEntry = (post: FeedPost) => {
    const sparks = post.sparks ?? NO_SPARKS;
    const ideas = replies.get(post.id) ?? [];
    const open = unfolded.has(post.id);
    const on = post.kind === "paper" ? sparks.on : NO_SPARKS.on;
    const links = on.length + sparks.grew.length;
    const row = {
      v: calm,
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
    return post.kind === "paper" ? <CalmPaperRow post={post} glyph={given?.[post.id]} {...row} /> : <CalmIdeaRow post={post} {...row} />;
  };
  if (calm)
    return (
      <div>
        {shown.map((post, i) => (
          <Fragment key={post.id}>
            {after?.find((x) => x.at === i)?.node}
            {calmEntry(post)}
          </Fragment>
        ))}
        {!more && after?.filter((x) => x.at >= shown.length).map((x) => <Fragment key={x.at}>{x.node}</Fragment>)}
        {more ? <div ref={end} aria-hidden="true" className="h-px" /> : footer}
      </div>
    );

  const entry = (post: FeedPost, n: number) =>
    post.kind === "paper" ? (
      <Paper n={n} post={post} legend={post.id === keyed} onMarked={onMarked} badge={post.id === leadId ? badge : null} ideas={replies.get(post.id) ?? []} open={unfolded.has(post.id)} onFold={fold} glyph={given?.[post.id]} hot={hot} onHot={onHot} />
    ) : (
      <IdeaEntry n={n} post={post} open={unfolded.has(post.id)} onFold={fold} badge={post.id === leadId ? badge : null} hot={hot} onHot={onHot} />
    );

  // Where the newest day ends: the first row from another day, or the end of the list.
  const turn = roots.findIndex((post) => !sameDay(post.when, roots[0].when));
  const pause = !byDate || !between ? -1 : turn === -1 ? roots.length : turn;

  return (
    <div className="-mt-px">{/* (the first row's hairline is the one over it) */}
      {shown.map((post, i) => (
        <Fragment key={post.id}>
          {i === pause && between}
          {entry(post, i + 1)}
        </Fragment>
      ))}
      {!more && pause === roots.length && between}
      <div className="border-t border-rule" />
      {more ? <div ref={end} aria-hidden="true" className="h-px" /> : footer}
    </div>
  );
}
