"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import When from "@/components/When";
import type { FeedPost, IdeaPost, PaperPost } from "@/components/Feed";
import { glyphOfSummary, type Glyph } from "@/lib/dots/glyph";
import { useGlyph } from "@/lib/dots/useGlyph";
import { FieldNames } from "@/components/Pick";
import { fieldHex, fieldMark, fieldsOf } from "@/lib/fields";
import { useFieldColors } from "@/lib/fieldColors";
import Tile from "@/components/calm/Tile";
import type { PublicationSummary } from "@/lib/publications";

// One line of summary: its first sentence, or as many whole words as fit, never cut inside its math.
export function firstLine(text: string, most = 170) {
  const plain = text.trim().replace(/\s+/g, " ");
  let math = false;
  let cut = 0;
  for (let i = 0; i < plain.length && i < most; i++) {
    if (plain[i] === "$" && plain[i - 1] !== "\\") math = !math;
    if (math) continue;
    if (/[.?!;]/.test(plain[i]) && plain[i + 1] === " " && i > 40) return plain.slice(0, i).replace(/[.;]$/, "") + (plain[i] === "?" ? "?" : ".");
    if (plain[i] === " ") cut = i;
  }
  return plain.length <= most ? plain : `${plain.slice(0, cut).replace(/[,;:]$/, "")}…`;
}

// A paper's shape, small: a line for each section, a dot on it for each statement, equation, figure and citation.
function Shape({ glyph, color, width, height }: { glyph: Glyph; color: string; width: number; height: number }) {
  const rows = glyph.rows.slice(0, 7);
  const gap = height / (rows.length + 1);
  return (
    <svg width={width} height={height} aria-hidden="true">
      {rows.map((row, r) => (
        <g key={r}>
          <line x1={0} x2={width} y1={gap * (r + 1)} y2={gap * (r + 1)} stroke="var(--color-rule-strong)" strokeWidth={1} />
          {[...row.marks].slice(0, 12).map((m, i, all) => (
            <circle key={i} cx={((i + 1) * width) / (all.length + 1)} cy={gap * (r + 1)} r={m === "t" ? 4 : 2.75} fill={m === "f" ? "var(--color-ink)" : color} stroke={color} strokeWidth={m === "f" ? 1.5 : 0} />
          ))}
        </g>
      ))}
    </svg>
  );
}

// Who, when, and in what: over every post. The writer comes first.
export function Byline({ post, face, note, size = 28 }: { post: FeedPost; face?: string; note?: string | null; size?: number }) {
  const name = (
    <>
      <Avatar url={face} name={post.author} size={size} seed={post.authorId || null} />
      <span className="truncate font-medium text-paper">{post.author}</span>
    </>
  );
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-x-3 text-[16px]">
      {post.authorId ? (
        <Link href={`/u/${post.authorId}`} className="inline-flex min-h-10 pointer-coarse:min-h-11 min-w-0 items-center gap-2.5 underline-offset-4 hover:underline">
          {name}
        </Link>
      ) : (
        <span className="inline-flex min-w-0 items-center gap-2.5">{name}</span>
      )}
      <span className="calm-small">
        <When at={post.when} />
        {post.kind === "idea" && post.idea.editedAt && ", edited"}
        {note && <span className="text-soft">, {note}</span>}
      </span>
      <span className="flex flex-wrap gap-x-3 text-[15px]">
        <FieldNames fields={post.kind === "paper" ? fieldsOf(post.p) : [post.field]} />
      </span>
    </div>
  );
}

// The small picture at a paper's side: its own figure, or its shape in dots. No frame, no caption.
export function SmallPicture({ p, glyph: given, width = 136, height = 96 }: { p: PublicationSummary; glyph?: Glyph; width?: number; height?: number }) {
  useFieldColors();
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && (setNear(true), watcher.disconnect()), { rootMargin: "600px 0px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  const hex = fieldHex(p.field);
  const figure = useMemo(() => (p.featuredGraph ? { ...p.featuredGraph, title: "", style: "points" as const, look: undefined, series: p.featuredGraph.series.map((s) => ({ ...s, color: hex })) } : null), [p.featuredGraph, hex]);
  const read = useGlyph(p.id, p.updatedAt, !given && near && !figure);
  const glyph = given ?? read ?? glyphOfSummary(p.sections ?? [], p.fragments ?? []);
  const marked = glyph.rows.some((row) => row.marks.length > 0); // (a bare list of sections is no picture)
  return (
    <div ref={box} className="overflow-hidden" style={{ width, height }}>
      {figure ? near && <GraphView graph={figure} color={hex} width={width} height={height} compact /> : marked && <Shape glyph={glyph} color={fieldMark(p.field)} width={width} height={height} />}
    </div>
  );
}

type RowProps = { big?: boolean; face?: string; note: string | null; attrs: Record<string, unknown>; sparked: ReactNode; folded: ReactNode };

// (big: the one the page opens with)
export function CalmPaperRow({ big, post, glyph, face, note, attrs, sparked, folded }: RowProps & { post: PaperPost; glyph?: Glyph }) {
  const p = post.p;
  const line = p.abstract || p.excerpt;
  const href = `/p/${p.slug}`;
  return (
    <article {...attrs} data-big={big || undefined} className="calm-post scroll-mt-24">
      <div className="calm-post-in">
        <div className="min-w-0">
          <Byline post={post} face={face} note={note} />
          <h2 className="calm-title calm-post-title mt-1.5 line-clamp-4">
            <Link data-open href={href} className="decoration-1 underline-offset-[5px] hover:underline">
              <MathText inline text={p.title} />
            </Link>
          </h2>
          {line && <TexPreview text={firstLine(line)} className="calm-sum mt-2 block max-w-[60ch] [&_.katex]:text-[1em]" />}
          <div className="mt-1.5">{post.bar}</div>
          {sparked}
        </div>
        <Link href={href} tabIndex={-1} aria-hidden="true" className="calm-post-tile">
          <Tile p={p} glyph={glyph} big={big} />
        </Link>
      </div>
      {post.thread && <div className="max-w-(--column) pt-2">{post.thread}</div>}
      {folded && <div className="max-w-(--column)">{folded}</div>}
    </article>
  );
}

export function CalmIdeaRow({ post, face, note, attrs, sparked, folded }: RowProps & { post: IdeaPost }) {
  const on = post.parent ? { href: `/p/${post.parent.slug}`, text: post.parent.title } : post.from ? { href: `#post-${post.from.id}`, text: post.from.body ?? "an idea" } : null;
  return (
    <article {...attrs} className="calm-post max-w-(--column) scroll-mt-24">
      <Byline post={post} face={face} note={note} />
      {post.editing || <MathText text={post.idea.body} className="locus-idea mt-1.5 text-[22px] leading-[1.45] text-paper [overflow-wrap:anywhere]" />}
      {on && (
        <p className="calm-small mt-1.5 truncate">
          on{" "}
          <Link href={on.href} className="text-soft underline decoration-rule-strong underline-offset-4 hover:text-paper">
            <MathText inline text={on.text} />
          </Link>
        </p>
      )}
      {post.problem && (
        <p className="calm-small mt-1">
          <Link href={`/problems#problem-${post.problem.no}`} className="text-soft underline underline-offset-4">
            problem {post.problem.no}, {post.problem.status}
          </Link>
        </p>
      )}
      <div className="mt-1">{post.bar}</div>
      {sparked}
      {post.thread && <div className="pt-2">{post.thread}</div>}
      {folded}
    </article>
  );
}
