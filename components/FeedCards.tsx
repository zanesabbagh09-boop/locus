"use client";

import Link from "next/link";
import { Children, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import { fieldColor, fieldHex } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";

// Posts are Wikipedia-style panels in a grid. Each opens with a header written like LaTeX source,
// \paper[biology] … nov 28, and has a thin left bar in the field's Solarized color.

const PANEL = "locus-rise scroll-mt-8 flex flex-col border-l-2 border-[var(--field)] bg-panel px-5 pb-2 pt-3.5";

function Header({ kind, field, date }: { kind: string; field: string; date: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 font-mono text-[13px]">
      <span>
        <span className="text-muted">{"\\" + kind}</span>
        <span className="text-faint">[</span>
        <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
        <span className="text-faint">]</span>
      </span>
      <span className="shrink-0 text-faint">{date}</span>
    </div>
  );
}

// The grid: cards stacked in columns, so short cards don't leave empty boxes next to tall ones.
// Card 1 goes in column 1, card 2 in column 2, … so the newest posts run across the top row.
// The number of columns follows the grid's own width (3 wide, 2 medium, 1 on phones).
export function FeedGrid({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      setCols(w >= 1000 ? 3 : w >= 620 ? 2 : 1);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const columns: ReactNode[][] = Array.from({ length: cols }, () => []);
  Children.toArray(children).forEach((child, i) => columns[i % cols].push(child));
  return (
    <div ref={ref} className="flex items-start gap-3">
      {columns.map((column, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-3">
          {column}
        </div>
      ))}
    </div>
  );
}

// A paper: figure 1 on top (the cover image or the author's ★ graph), then a Wikipedia-style lead:
// "**Title** is a biology paper by jordan lee. <abstract…>"
export function PaperCard({ publication: p, avatarUrl, date, bar, report, thread }: { publication: PublicationSummary; avatarUrl?: string; date: string; bar?: ReactNode; report?: ReactNode; thread?: ReactNode }) {
  void avatarUrl; // papers read like encyclopedia entries: no photo
  const color = fieldColor(p.field);
  const other = p.field === "Other";
  const article = !other && /^[aeiou]/i.test(p.field) ? "an" : "a";
  const preview = p.abstract || p.excerpt;
  return (
    <article id={`post-${p.id}`} className={PANEL} style={{ "--field": color, "--tone": color } as CSSProperties}>
      <Header kind="paper" field={p.field} date={date} />

      {p.coverUrl ? (
        <figure className="mt-4">
          <Link href={`/p/${p.slug}`} tabIndex={-1}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.coverUrl} alt="" className="aspect-[16/10] w-full object-cover" />
          </Link>
        </figure>
      ) : p.featuredGraph ? (
        <figure className="mt-4">
          <GraphView graph={p.featuredGraph} color={fieldHex(p.field)} width={380} height={160} compact />
          {p.featuredGraph.title && (
            <figcaption className="mt-1.5 text-center text-[13px] text-soft">
              <span className="font-bold text-paper">figure 1.</span> {p.featuredGraph.title}
            </figcaption>
          )}
        </figure>
      ) : null}

      <p className="mt-3.5 line-clamp-7 text-base leading-[1.6] text-soft hyphens-auto">
        <Link href={`/p/${p.slug}`} className="font-bold text-paper underline-offset-4 hover:underline">
          {p.title}
        </Link>{" "}
        is {article} {!other && <span style={{ color }}>{p.field.toLowerCase()} </span>}paper by{" "}
        <Link href={`/u/${p.authorId}`} className="text-paper underline-offset-4 hover:underline">
          {p.authorName}
        </Link>
        .{preview && <> <MathText inline text={preview} /></>}
      </p>
      <Link href={`/p/${p.slug}`} className="mt-2 self-end font-mono text-[13px] text-accent underline-offset-4 hover:underline">
        read →
      </Link>

      {(bar || report) && (
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          {bar}
          {report}
        </div>
      )}
      {thread && <div className="pb-3">{thread}</div>}
    </article>
  );
}

// An idea: a quotation, then "— author" on the right. An idea that ends in "?" is a \question.
export function IdeaPost({ idea, avatarUrl, date, actions, thread, quote }: { idea: Idea; avatarUrl?: string; date: string; actions?: ReactNode; thread?: ReactNode; quote?: ReactNode }) {
  const color = fieldColor(idea.field);
  const kind = idea.body.trim().endsWith("?") ? "question" : "idea";
  return (
    <article id={`post-${idea.id}`} className={PANEL} style={{ "--field": color } as CSSProperties}>
      <Header kind={kind} field={idea.field} date={date} />
      <MathText text={idea.body} className="mt-3.5 text-[19px] leading-[1.55] text-paper" />
      <Link href={`/u/${idea.authorId}`} className="ml-auto mt-1.5 flex w-fit items-center gap-2 italic text-soft transition-colors hover:text-paper">
        — <Avatar url={avatarUrl} name={idea.authorName} size={16} color={color} />
        {idea.authorName}
      </Link>
      {quote && <div className="mt-3">{quote}</div>}
      {actions && <div className="mt-auto pt-1">{actions}</div>}
      {thread && <div className="pb-3">{thread}</div>}
    </article>
  );
}

// The paper an idea builds on, as a one-line reference.
export function PaperQuote({ publication: p }: { publication: PublicationSummary }) {
  return (
    <Link href={`/p/${p.slug}`} className="group flex items-baseline gap-2 border-l-2 bg-ink px-3 py-2" style={{ borderColor: fieldColor(p.field) }}>
      <span className="shrink-0 font-mono text-xs text-faint">{"\\buildson"}</span>
      <span className="min-w-0 truncate text-sm text-soft">
        <i className="text-paper underline-offset-4 group-hover:underline">{p.title}</i> — {p.authorName}
      </span>
    </Link>
  );
}
