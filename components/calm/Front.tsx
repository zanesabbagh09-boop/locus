"use client";

import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import type { FeedPost, IdeaPost, PaperPost } from "@/components/Feed";
import { Byline, firstLine } from "@/components/calm/CalmRow";
import Story, { type Teaser } from "@/components/calm/Teaser";
import Tile from "@/components/calm/Tile";
import type { Glyph } from "@/lib/dots/glyph";
import { documentPaint, FIELDS, fieldColor, fieldsOf } from "@/lib/fields";

// Discover's posts as a newspaper's front page: a lead with two beside it, then rows of three, each under a thin line of its
// color. Nothing is filled in: the color is in the lines, the words and the drawings, which stand on the page itself.
export type Piece = { post: FeedPost; glyph?: Glyph; face?: string; note: string | null; attrs: Record<string, unknown>; sparked: ReactNode; folded: ReactNode };
type After = { at: number; node: ReactNode }[];

const paint = (post: FeedPost) => documentPaint(post.id, post.kind === "paper" ? fieldsOf(post.p) : [post.field]);

const Picture = ({ x }: { x: Piece }) =>
  x.post.kind === "paper" ? (
    <Link href={`/p/${x.post.p.slug}`} tabIndex={-1} aria-hidden="true" className="front-picture">
      <Tile p={x.post.p} glyph={x.glyph} />
    </Link>
  ) : null;

// what an idea was said about
function On({ post }: { post: IdeaPost }) {
  const on = post.parent ? { href: `/p/${post.parent.slug}`, text: post.parent.title } : post.from ? { href: `#post-${post.from.id}`, text: post.from.body ?? "an idea" } : null;
  return on ? (
    <p className="calm-small mt-1.5 truncate">
      on{" "}
      <Link href={on.href} className="text-soft underline decoration-rule-strong underline-offset-4 hover:text-paper">
        <MathText inline text={on.text} />
      </Link>
    </p>
  ) : null;
}

const Title = ({ post }: { post: PaperPost }) => (
  <h2 className="front-title">
    <Link data-open href={`/p/${post.p.slug}`} className="decoration-2 underline-offset-[6px] hover:underline">
      <MathText inline text={post.p.title} />
    </Link>
  </h2>
);

// A post's words: who, what, a sentence, and what you can do. (`mid`: goes between the title and the sentence)
function Words({ x, mid, teaser, big }: { x: Piece; mid: ReactNode; teaser: Teaser | null; big: boolean }) {
  const { post } = x;
  if (teaser && post.kind === "paper")
    return (
      <>
        <Byline post={post} face={x.face} note={x.note} />
        <Story p={post.p} teaser={teaser} big={big} picture={mid} title={<Title post={post} />} />
        <div className="mt-1">{post.bar}</div>
        {x.sparked}
      </>
    );
  const line = post.kind === "paper" ? post.p.abstract || post.p.excerpt : "";
  return (
    <>
      <Byline post={post} face={x.face} note={x.note} />
      {post.kind === "paper" ? (
        <Title post={post} />
      ) : (
        <>
          {post.editing || <MathText text={post.idea.body} className="front-said" />}
          <On post={post} />
          {post.problem && (
            <p className="calm-small mt-1">
              <Link href={`/problems#problem-${post.problem.no}`} className="text-soft underline underline-offset-4">
                problem {post.problem.no}, {post.problem.status}
              </Link>
            </p>
          )}
        </>
      )}
      {mid}
      {line && <TexPreview text={firstLine(line)} className="calm-sum mt-2 block max-w-[56ch] [&_.katex]:text-[1em]" />}
      <div className="mt-1.5">{post.bar}</div>
      {x.sparked}
    </>
  );
}
const Open = ({ x }: { x: Piece }) =>
  x.post.thread || x.folded ? (
    <div className="max-w-(--column) pb-4 pt-2">
      {x.post.thread}
      {x.folded}
    </div>
  ) : null;

// (`opens`: the first is the lead. Without it they come one under another, as /publish shows the one you're writing.)
export default function Front({ pieces, after, more, opens, teaser }: { pieces: Piece[]; after: After; more: boolean; opens: boolean; teaser: Teaser | null }) {
  const [lead, ...rest] = pieces;
  if (!lead) return null;
  const side = rest.slice(0, 2);
  const rows: Piece[][] = [];
  for (let i = 2; i < rest.length; i += 3) {
    const row = rest.slice(i, i + 3);
    if (row.length < 3 && more) break; // (the rest of this row is about to come)
    rows.push(row);
  }
  const story = (x: Piece, big = false) => (
    <article key={x.post.id} {...x.attrs} data-lead={big || undefined} className="front-story scroll-mt-24" style={paint(x.post) as CSSProperties}>
      <Words x={x} teaser={teaser} big={big} mid={<Picture x={x} />} />
      <Open x={x} />
    </article>
  );
  if (!opens) return pieces.map((x) => story(x));
  return (
    <>
      <div className="front-lead">
        {story(lead, true)}
        {side.length > 0 && <div className="front-side">{side.map((x) => story(x))}</div>}
      </div>
      {after[0]?.node}
      {rows.map((row, r) => (
        <Fragment key={row[0].post.id}>
          {r === 1 && after[1]?.node}
          <div className="front-thirds">{row.map((x) => story(x))}</div>
        </Fragment>
      ))}
      {rows.length < 2 && after[1]?.node}
    </>
  );
}

// The fields, as words in their colors: press one to see only its posts. One with nothing in it is grey.

export function FieldWords({ share, field, yours, onField }: { share: Record<string, number>; field: string; yours: boolean; onField: (field: string) => void }) {
  const word = (key: string, name: string, color: string, some: boolean) => (
    <button key={key} type="button" aria-pressed={field === key} data-none={!some || undefined} onClick={() => onField(key)} className="front-word" style={{ "--tone": color } as CSSProperties}>
      {name}
    </button>
  );
  return (
    <div role="group" aria-label="Which field" className="flex flex-wrap gap-x-5">
      {word("ALL", "all", "var(--color-head)", true)}
      {yours && word("YOURS", "yours", "var(--color-head)", true)}
      {FIELDS.map((f) => word(f, f.toLowerCase(), fieldColor(f), (share[f] ?? 0) > 0))}
    </div>
  );
}
