"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import type { FeedPost, IdeaPost } from "@/components/Feed";
import { Byline, firstLine } from "@/components/calm/CalmRow";
import Tile from "@/components/calm/Tile";
import type { Glyph } from "@/lib/dots/glyph";
import { documentPaint, FIELDS, fieldColor, fieldsOf } from "@/lib/fields";

// Three ways Discover could look, to pick from (/?look=line, front or margin). Nothing is filled in: the color is in lines,
// words and the drawings, which stand on the page itself. The posts, votes, threads and filters are the page's own.
// line: a line runs down through every post, taking each one's color. front: a newspaper's front page. margin: a plain list,
// and the figure of the paper you're at drawn large beside it.
export const LOOKS = ["line", "front", "margin"] as const;
export type Look = (typeof LOOKS)[number];

export type Piece = { post: FeedPost; glyph?: Glyph; face?: string; note: string | null; attrs: Record<string, unknown>; sparked: ReactNode; folded: ReactNode };
type After = { at: number; node: ReactNode }[];

const paint = (post: FeedPost) => documentPaint(post.id, post.kind === "paper" ? fieldsOf(post.p) : [post.field]);

const Picture = ({ x }: { x: Piece }) =>
  x.post.kind === "paper" ? (
    <Link href={`/p/${x.post.p.slug}`} tabIndex={-1} aria-hidden="true" className="look-picture">
      <Tile p={x.post.p} glyph={x.glyph} bare />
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

// A post's words: who, what, a sentence, and what you can do. (`mid`: goes between the title and the sentence)
function Words({ x, sum = true, mid }: { x: Piece; sum?: boolean; mid?: ReactNode }) {
  const { post } = x;
  const line = post.kind === "paper" ? post.p.abstract || post.p.excerpt : "";
  return (
    <>
      <Byline post={post} face={x.face} note={x.note} />
      {post.kind === "paper" ? (
        <h2 className="look-title">
          <Link data-open href={`/p/${post.p.slug}`} className="decoration-2 underline-offset-[6px] hover:underline">
            <MathText inline text={post.p.title} />
          </Link>
        </h2>
      ) : (
        <>
          {post.editing || <MathText text={post.idea.body} className="look-said" />}
          <On post={post} />
        </>
      )}
      {mid}
      {sum && line && <TexPreview text={firstLine(line)} className="calm-sum mt-2 block max-w-[56ch] [&_.katex]:text-[1em]" />}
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

// ---------- line ----------

function Line({ pieces, after }: { pieces: Piece[]; after: After }) {
  return pieces.map((x, i) => {
    const next = pieces[i + 1];
    const tone = paint(x.post)["--tone"];
    return (
      <Fragment key={x.post.id}>
        {after.filter((a) => a.at === i).map((a) => <div key={a.at} className="look-break">{a.node}</div>)}
        <article {...x.attrs} data-side={i % 2 ? "right" : "left"} data-idea={x.post.kind === "idea" || undefined} className="look-stop scroll-mt-24" style={{ "--tone": tone, "--next": next ? paint(next.post)["--tone"] : "transparent" } as CSSProperties}>
          <span aria-hidden="true" className="look-dot" />
          <div className="look-stop-words">
            <Words x={x} />
            <Open x={x} />
          </div>
          <Picture x={x} />
        </article>
      </Fragment>
    );
  });
}

// ---------- front ----------

function Front({ pieces, after, more }: { pieces: Piece[]; after: After; more: boolean }) {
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
    <article key={x.post.id} {...x.attrs} data-lead={big || undefined} className="look-story scroll-mt-24" style={paint(x.post) as CSSProperties}>
      <Words x={x} sum={x.post.kind === "paper"} mid={<Picture x={x} />} />
      <Open x={x} />
    </article>
  );
  return (
    <>
      <div className="look-lead">
        {story(lead, true)}
        {side.length > 0 && <div className="look-side">{side.map((x) => story(x))}</div>}
      </div>
      {after[0]?.node}
      {rows.map((row, r) => (
        <Fragment key={row[0].post.id}>
          {r === 1 && after[1]?.node}
          <div className="look-thirds">{row.map((x) => story(x))}</div>
        </Fragment>
      ))}
      {rows.length < 2 && after[1]?.node}
    </>
  );
}

// ---------- margin ----------

function Margin({ pieces, after }: { pieces: Piece[]; after: After }) {
  const list = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState<string | null>(null);
  // The post you're at: the line that picks it moves down the screen as you go down the list, so the first and the last both get their turn.
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const el = list.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const top = 64;
      const far = Math.min(1, Math.max(0, (top - box.top) / Math.max(1, box.height - (window.innerHeight - top))));
      const line = top + 60 + (window.innerHeight - top - 120) * far;
      const rows = [...el.querySelectorAll<HTMLElement>("[data-shown-paper]")];
      const at = rows.filter((row) => row.getBoundingClientRect().top <= line).pop() ?? rows[0];
      if (at?.dataset.post) setNow(at.dataset.post);
    };
    const ask = () => (frame ||= requestAnimationFrame(look));
    ask();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, [pieces.length]);
  const papers = pieces.filter((x) => x.post.kind === "paper");
  const shown = papers.find((x) => x.post.id === now) ?? papers[0];
  return (
    <div className="look-margin">
      <div ref={list} className="min-w-0">
        {pieces.map((x, i) => {
          const point = () => x.post.kind === "paper" && setNow(x.post.id);
          return (
            <Fragment key={x.post.id}>
              {after.find((a) => a.at === i)?.node}
              <article {...x.attrs} onPointerMove={(e) => e.pointerType === "mouse" && point()} onFocus={point} data-at={shown?.post.id === x.post.id || undefined} className="look-item scroll-mt-24" style={paint(x.post) as CSSProperties}>
                <Words x={x} mid={<div className="look-inline"><Picture x={x} /></div>} />
                <Open x={x} />
              </article>
            </Fragment>
          );
        })}
        {after.filter((a) => a.at >= pieces.length).map((a) => <Fragment key={a.at}>{a.node}</Fragment>)}
      </div>
      {shown && (
        <div className="look-aside">
          <div key={shown.post.id} className="look-now">
            <Picture x={shown} />
          </div>
        </div>
      )}
    </div>
  );
}

export function LookFeed({ look, ...rest }: { look: Look; pieces: Piece[]; after: After; more: boolean }) {
  return look === "line" ? <Line {...rest} /> : look === "front" ? <Front {...rest} /> : <Margin {...rest} />;
}

// ---------- the fields, as words in their colors ----------

export function FieldWords({ share, field, yours, onField }: { share: Record<string, number>; field: string; yours: boolean; onField: (field: string) => void }) {
  const word = (key: string, name: string, color: string, some: boolean) => (
    <button key={key} type="button" aria-pressed={field === key} data-none={!some || undefined} onClick={() => onField(key)} className="look-word" style={{ "--tone": color } as CSSProperties}>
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

// To go from one to the next while choosing.
export function LookSwitch({ look, onLook }: { look: Look; onLook: (look: Look) => void }) {
  return (
    <div role="group" aria-label="Which demo" className="look-switch">
      {LOOKS.map((l, i) => (
        <button key={l} type="button" aria-pressed={look === l} onClick={() => onLook(l)}>
          {i + 1} {l}
        </button>
      ))}
    </div>
  );
}
