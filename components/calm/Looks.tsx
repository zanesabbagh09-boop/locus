"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import When from "@/components/When";
import type { FeedPost, IdeaPost, PaperPost } from "@/components/Feed";
import { Byline, firstLine } from "@/components/calm/CalmRow";
import Tile, { ALL_LIGHT } from "@/components/calm/Tile";
import type { Glyph } from "@/lib/dots/glyph";
import { documentPaint, FIELDS, fieldColor, fieldsOf } from "@/lib/fields";

// Three ways Discover could look, to pick from (/?look=wall, posters or window). The posts, votes, threads and filters are
// the page's own; only the layout differs. wall: many at once, each post a block. posters: one at a time, each
// as tall as the screen. window: a plain list, and beside it one large picture of the paper you're at.
export const LOOKS = ["wall", "posters", "window"] as const;
export type Look = (typeof LOOKS)[number];

export type Piece = { post: FeedPost; glyph?: Glyph; face?: string; note: string | null; attrs: Record<string, unknown>; sparked: ReactNode; folded: ReactNode };
type After = { at: number; node: ReactNode }[];

const paint = (post: FeedPost) => documentPaint(post.id, post.kind === "paper" ? fieldsOf(post.p) : [post.field]) as CSSProperties;
const lit = (post: FeedPost) => ({ ...paint(post), ...ALL_LIGHT }) as CSSProperties;
const fieldNames = (post: FeedPost) => (post.kind === "paper" ? fieldsOf(post.p) : [post.field]).map((f) => f.toLowerCase()).join(", ");

// Who, when and in what, in the block's one light color.
function Who({ x }: { x: Piece }) {
  const { post } = x;
  const name = (
    <>
      <Avatar url={x.face} name={post.author} size={28} seed={post.authorId || null} />
      <span className="truncate font-bold">{post.author}</span>
    </>
  );
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-x-3 text-[16px]">
      {post.authorId ? (
        <Link href={`/u/${post.authorId}`} className="inline-flex min-h-10 min-w-0 items-center gap-2.5 underline-offset-4 hover:underline pointer-coarse:min-h-11">
          {name}
        </Link>
      ) : (
        <span className="inline-flex min-w-0 items-center gap-2.5">{name}</span>
      )}
      <span>
        <When at={post.when} />
        {post.kind === "idea" && post.idea.editedAt && ", edited"}
        {x.note && `, ${x.note}`}
      </span>
      <span>{fieldNames(post)}</span>
    </div>
  );
}

const Title = ({ post, className }: { post: PaperPost; className: string }) => (
  <h2 className={className}>
    <Link data-open href={`/p/${post.p.slug}`} className="decoration-2 underline-offset-[6px] hover:underline">
      <MathText inline text={post.p.title} />
    </Link>
  </h2>
);
const Picture = ({ x, post }: { x: Piece; post: PaperPost }) => (
  <Link href={`/p/${post.p.slug}`} tabIndex={-1} aria-hidden="true" className="look-picture">
    <Tile p={post.p} glyph={x.glyph} huge />
  </Link>
);
// what an idea was said about
function On({ post }: { post: IdeaPost }) {
  const on = post.parent ? { href: `/p/${post.parent.slug}`, text: post.parent.title } : post.from ? { href: `#post-${post.from.id}`, text: post.from.body ?? "an idea" } : null;
  return on ? (
    <p className="mt-2 truncate text-[15px]">
      on{" "}
      <Link href={on.href} className="underline underline-offset-4">
        <MathText inline text={on.text} />
      </Link>
    </p>
  ) : null;
}
// (an open discussion, or what was built on it: on the page's own ground, under the block)
const Open = ({ x }: { x: Piece }) =>
  x.post.thread || x.folded ? (
    <div className="locus-wrap py-6">
      <div className="max-w-(--column)">
        {x.post.thread}
        {x.folded}
      </div>
    </div>
  ) : null;

// ---------- wall ----------

const ROWS = [[7, 5], [4, 4, 4], [5, 7], [4, 4, 4]]; // of twelve
function Wall({ pieces, after, more }: { pieces: Piece[]; after: After; more: boolean }) {
  const rows: { from: number; spans: number[] }[] = [];
  for (let i = 0, r = 0; i < pieces.length; r++) {
    const plan = ROWS[r % ROWS.length];
    const left = pieces.length - i;
    if (left < plan.length && more) break; // (the rest of this row is about to come)
    rows.push({ from: i, spans: left < plan.length ? Array(left).fill(12 / left) : plan });
    i += plan.length;
  }
  return rows.map(({ from, spans }) => {
    const row = pieces.slice(from, from + spans.length);
    const next = from + spans.length;
    return (
      <Fragment key={row[0].post.id}>
        <div className="look-row" style={{ "--cols": spans.map((s) => `minmax(0, ${s}fr)`).join(" ") } as CSSProperties}>
          {row.map((x, i) => (
            <article key={x.post.id} {...x.attrs} data-wide={spans[i] > 4 || undefined} data-idea={x.post.kind === "idea" || undefined} className="look-block scroll-mt-24" style={x.post.kind === "paper" ? lit(x.post) : paint(x.post)}>
              {x.post.kind === "paper" ? (
                <>
                  <Picture x={x} post={x.post} />
                  <Title post={x.post} className="look-title line-clamp-4" />
                  <Who x={x} />
                </>
              ) : (
                <>
                  {x.post.editing || <MathText text={x.post.idea.body} className="look-said my-auto" />}
                  <On post={x.post} />
                  <Who x={x} />
                </>
              )}
              <div>{x.post.bar}</div>
              {x.sparked}
            </article>
          ))}
        </div>
        {row.map((x) => (
          <Open key={x.post.id} x={x} />
        ))}
        {after.filter((a) => a.at > from && a.at <= next).map((a) => (
          <div key={a.at} className="locus-wrap py-8">
            {a.node}
          </div>
        ))}
      </Fragment>
    );
  });
}

// ---------- posters ----------

function Posters({ pieces, after }: { pieces: Piece[]; after: After }) {
  return pieces.map((x, i) => (
    <Fragment key={x.post.id}>
      {after.filter((a) => a.at === i).map((a) => (
        <div key={a.at} className="locus-wrap py-12">
          {a.node}
        </div>
      ))}
      <article {...x.attrs} data-idea={x.post.kind === "idea" || undefined} className="look-poster scroll-mt-16" style={x.post.kind === "paper" ? lit(x.post) : paint(x.post)}>
        <div className="locus-wrap look-poster-in">
          {x.post.kind === "paper" ? (
            <>
              <div className="look-poster-words">
                <Who x={x} />
                <Title post={x.post} className={`look-poster-title ${x.post.p.title.length > 48 ? "look-poster-long" : ""}`} />
                {(x.post.p.abstract || x.post.p.excerpt) && <TexPreview text={firstLine(x.post.p.abstract || x.post.p.excerpt)} className="mt-5 block max-w-[46ch] text-[19px] leading-[1.45] [&_.katex]:text-[1em]" />}
                <div className="mt-4">{x.post.bar}</div>
                {x.sparked}
              </div>
              <Picture x={x} post={x.post} />
            </>
          ) : (
            <div className="look-poster-words">
              <Who x={x} />
              {x.post.editing || <MathText text={x.post.idea.body} className="look-poster-said" />}
              <On post={x.post} />
              <div className="mt-4">{x.post.bar}</div>
              {x.sparked}
            </div>
          )}
        </div>
      </article>
      <Open x={x} />
    </Fragment>
  ));
}

// ---------- window ----------

function Window({ pieces, after }: { pieces: Piece[]; after: After }) {
  const papers = pieces.filter((x): x is Piece & { post: PaperPost } => x.post.kind === "paper");
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [{ now, was }, setAt] = useState<{ now: string | null; was: string | null }>({ now: null, was: null });
  const show = (id: string) => setAt((at) => (at.now === id ? at : { now: id, was: at.now }));
  // The paper you're at: the line that picks it moves down the screen as you go down the list, so the first and the last both get their turn.
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const el = list.current;
      const side = panel.current;
      if (!el || !side) return;
      const over = side.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const top = over.left <= box.left ? over.bottom : 64; // (on a phone the picture is over the list)
      const far = Math.min(1, Math.max(0, (top - box.top) / Math.max(1, box.height - (window.innerHeight - top))));
      const line = top + 60 + (window.innerHeight - top - 120) * far;
      const rows = [...el.querySelectorAll<HTMLElement>("[data-shown-paper]")];
      const at = rows.filter((row) => row.getBoundingClientRect().top <= line).pop() ?? rows[0];
      if (at?.dataset.post) show(at.dataset.post);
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
  const shown = papers.find((x) => x.post.id === now) ?? papers[0];
  const under = papers.find((x) => x.post.id === was);
  return (
    <div className="look-window" data-alone={papers.length === 0 || undefined}>
      <div ref={list} className="min-w-0">
        {pieces.map((x, i) => (
          <Fragment key={x.post.id}>
            {after.find((a) => a.at === i)?.node}
            <article
              {...x.attrs}
              onPointerMove={(e) => e.pointerType === "mouse" && x.post.kind === "paper" && show(x.post.id)}
              onFocus={() => x.post.kind === "paper" && show(x.post.id)}
              data-at={shown?.post.id === x.post.id || undefined}
              className="look-item scroll-mt-24"
              style={paint(x.post)}
            >
              <Byline post={x.post} face={x.face} note={x.note} />
              {x.post.kind === "paper" ? (
                <>
                  <Title post={x.post} className="look-item-title" />
                  {(x.post.p.abstract || x.post.p.excerpt) && <TexPreview text={firstLine(x.post.p.abstract || x.post.p.excerpt)} className="calm-sum mt-2 block max-w-[56ch] [&_.katex]:text-[1em]" />}
                </>
              ) : (
                <>
                  {x.post.editing || <MathText text={x.post.idea.body} className="locus-idea mt-1.5 text-[22px] leading-[1.45] [overflow-wrap:anywhere]" />}
                  <On post={x.post} />
                </>
              )}
              <div className="mt-1.5">{x.post.bar}</div>
              {x.sparked}
              {x.post.thread && <div className="pt-2">{x.post.thread}</div>}
              {x.folded}
            </article>
          </Fragment>
        ))}
        {after.filter((a) => a.at >= pieces.length).map((a) => <Fragment key={a.at}>{a.node}</Fragment>)}
      </div>
      {shown && (
        <div ref={panel} className="look-panel">
          {[under, shown].map((x, i) => x && (i === 1 || x !== shown) && (
            <div key={x.post.id} className="look-pane" data-now={i === 1 || undefined}>
              <Picture x={x} post={x.post} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LookFeed({ look, ...rest }: { look: Look; pieces: Piece[]; after: After; more: boolean }) {
  return look === "wall" ? <Wall {...rest} /> : look === "posters" ? <Posters {...rest} /> : <Window {...rest} />;
}

// ---------- the fields, as words in their colors (wall and window) ----------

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
