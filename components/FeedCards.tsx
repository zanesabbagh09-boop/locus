"use client";

import Link from "next/link";
import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import PageFragment from "@/components/PageFragment";
import { fieldColor, fieldHex } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";

// Discover is a mosaic of fragments. Each opens with a header written like LaTeX source, \paper[biology] … nov 28,
// and has a thin left bar in its field's Solarized color. What a post is decides its shape:
//   a paper with a cover takes two columns, the picture beside its words;
//   a paper with the author's ★ graph shows it as figure 1;
//   any other paper shows the torn-off top of its real first page;
//   a short idea is set large, like a pull-quote; an idea ending in "?" is an open \question.

const PANEL =
  "locus-rise scroll-mt-8 flex flex-col border-l-2 border-[var(--field)] bg-panel px-5 pb-2 pt-3.5 transition-colors hover:bg-[color-mix(in_oklab,var(--color-panel),var(--field)_6%)]";

function Header({ kind, field, date, right }: { kind: string; field: string; date: string; right?: ReactNode }) {
  return (
    <div className="relative flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 font-mono text-[13px]">
      <span>
        <span className="text-muted">{"\\" + kind}</span>
        <span className="text-faint">[</span>
        <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
        <span className="text-faint">]</span>
      </span>
      <span className="shrink-0 text-faint">{right ?? date}</span>
    </div>
  );
}

// ---------- the mosaic ----------

const ROW = 4; // px: the grid's row unit. Each tile spans as many rows as its height needs.
const GAP = 12; // px between tiles, across and down

// One tile: as tall as its card, as wide as the card asks (data-span) when there are three columns.
function Tile({ cols, index, children }: { cols: number; index: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tile = ref.current;
    const card = tile?.firstElementChild as HTMLElement | null;
    if (!tile || !card) return;
    const fit = () => {
      const wants = Number(card.dataset.span ?? 1);
      tile.style.gridColumn = `span ${cols >= 3 ? Math.min(wants, cols) : 1}`;
      tile.style.gridRowEnd = `span ${Math.max(1, Math.ceil((card.offsetHeight + GAP) / ROW))}`;
    };
    fit();
    const observer = new ResizeObserver(fit); // a thread opening, a picture loading: the tile follows
    observer.observe(card);
    return () => observer.disconnect();
  }, [cols]);
  return (
    <div ref={ref} className="min-w-0" style={{ "--i": Math.min(index, 14) } as CSSProperties}>
      {children}
    </div>
  );
}

// The grid: newest first, roughly. Small fragments slide up into the gaps the big ones leave (dense packing),
// so the mosaic stays tight. Columns follow the grid's own width: 3 wide, 2 medium, 1 on phones.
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
  return (
    <div ref={ref} className="grid grid-flow-row-dense items-start" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: ROW, columnGap: GAP }}>
      {Children.toArray(children).map((child, i) => (
        <Tile key={isValidElement(child) && child.key !== null ? child.key : i} cols={cols} index={i}>
          {child}
        </Tile>
      ))}
    </div>
  );
}

// While the feed loads: the mosaic's shape, empty.
export function FeedSkeleton() {
  const heights = [190, 270, 150, 230, 310, 170, 250, 200, 140];
  return (
    <div aria-hidden="true">
      <FeedGrid>
        {heights.map((h, i) => (
          <div key={i} className="animate-pulse border-l-2 border-rule bg-panel" style={{ height: h, animationDelay: `${i * 90}ms` }} />
        ))}
      </FeedGrid>
    </div>
  );
}

// ---------- pieces of a paper ----------

// "Jordan Lee." without doubling the period of "Zane S."
const withStop = (name: string) => (name.trim().endsWith(".") ? name : `${name}.`);

// Its sections, like a table of contents: \contents 1 introduction · 2 methods · …
function Contents({ sections, max = 5 }: { sections: string[]; max?: number }) {
  if (sections.length < 2) return null;
  const shown = sections.slice(0, max);
  return (
    <p className="mt-3 font-mono text-[11.5px] leading-[1.7] text-faint">
      <span className="text-muted">{"\\contents"}</span>{" "}
      {shown.map((s, i) => (
        <span key={i}>
          {i + 1} <span className="text-soft">{s.toLowerCase()}</span>
          {i < shown.length - 1 ? " · " : ""}
        </span>
      ))}
      {sections.length > max && <> · +{sections.length - max} more</>}
    </p>
  );
}

// Figure 1: the cover, the ★ graph, or (when there's neither) the top of the paper's first page.
function PaperVisual({ p, size }: { p: PublicationSummary; size: "card" | "lead" }) {
  const lead = size === "lead";
  if (p.coverUrl)
    return (
      <Link href={`/p/${p.slug}`} tabIndex={-1} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.coverUrl} alt="" className="aspect-[16/10] w-full object-cover" />
      </Link>
    );
  if (p.featuredGraph)
    return (
      <div>
        <GraphView graph={p.featuredGraph} color={fieldHex(p.field)} width={lead ? 560 : 380} height={lead ? 300 : 160} compact={!lead} />
        {p.featuredGraph.title && (
          <p className="mt-1.5 text-center text-[13px] text-soft">
            <span className="font-bold text-paper">figure 1.</span> {p.featuredGraph.title}
          </p>
        )}
      </div>
    );
  if (p.pdfUrl)
    return (
      <Link href={`/p/${p.slug}`} tabIndex={-1} aria-label={`Read ${p.title}`} className="block">
        <PageFragment url={p.pdfUrl} seed={p.id} size={lead ? "h-[210px] @[760px]:h-[300px]" : "h-[150px]"} />
      </Link>
    );
  return null;
}

// A paper: figure 1, then a Wikipedia-style lead ("**Title** is a biology paper by jordan lee. <abstract…>"),
// then its contents. With a cover it takes two columns and puts the picture beside the words.
export function PaperCard({ publication: p, avatarUrl, date, bar, report, thread }: { publication: PublicationSummary; avatarUrl?: string; date: string; bar?: ReactNode; report?: ReactNode; thread?: ReactNode }) {
  void avatarUrl; // papers read like encyclopedia entries: no photo
  const color = fieldColor(p.field);
  const other = p.field === "Other";
  const article = !other && /^[aeiou]/i.test(p.field) ? "an" : "a";
  const preview = p.abstract || p.excerpt;
  const wide = !!p.coverUrl;
  return (
    <article id={`post-${p.id}`} data-span={wide ? 2 : 1} className={`${PANEL} @container`} style={{ "--field": color, "--tone": color } as CSSProperties}>
      <Header kind="paper" field={p.field} date={date} />

      <div className={`mt-4 grid gap-x-6 gap-y-3.5 ${wide ? "@[600px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @[600px]:items-start" : ""}`}>
        <figure className="min-w-0">
          <PaperVisual p={p} size="card" />
        </figure>
        <div className="flex min-w-0 flex-col">
          <p className={`text-base leading-[1.6] text-soft hyphens-auto ${wide ? "line-clamp-[9]" : "line-clamp-7"}`}>
            <Link href={`/p/${p.slug}`} className="font-bold text-paper underline-offset-4 hover:underline">
              <MathText inline text={p.title} />
            </Link>{" "}
            is {article} {!other && <span style={{ color }}>{p.field.toLowerCase()} </span>}paper by{" "}
            <Link href={`/u/${p.authorId}`} className="text-paper underline-offset-4 hover:underline">
              {withStop(p.authorName)}
            </Link>
            {preview && (
              <>
                {" "}
                <MathText inline text={preview} />
              </>
            )}
          </p>
          <Contents sections={p.sections} />
          <Link href={`/p/${p.slug}`} className="mt-2 self-end font-mono text-[13px] text-accent underline-offset-4 hover:underline">
            read →
          </Link>
        </div>
      </div>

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

// ---------- ideas ----------

// How long an idea reads (math counts as a few characters), to pick its type size.
function readingLength(body: string) {
  return body
    .replace(/\$\$[\s\S]*?\$\$/g, "xxxxxxxxxxxx")
    .replace(/\$[^$]*\$/g, "xxxx")
    .trim().length;
}

// An idea: a quotation, then "— author" on the right. Short ones are set large, like a pull-quote.
// One that ends in "?" is an open \question: a dashed bar, a big faint ?, and how many answers it has.
export function IdeaPost({
  idea,
  avatarUrl,
  date,
  actions,
  thread,
  quote,
  answers,
}: {
  idea: Idea;
  avatarUrl?: string;
  date: string;
  actions?: ReactNode;
  thread?: ReactNode;
  quote?: ReactNode;
  answers?: { count: number; open: boolean; onToggle: () => void }; // questions: the replies, and a way in
}) {
  const color = fieldColor(idea.field);
  const question = idea.body.trim().endsWith("?");
  const length = readingLength(idea.body);
  const size = length <= 90 && !idea.body.includes("$$") ? "big" : length <= 320 ? "medium" : "long";
  const type =
    size === "big" ? "text-[27px] leading-[1.25]" : size === "medium" ? "text-[19px] leading-[1.55]" : "text-[17px] leading-[1.6]";
  return (
    <article
      id={`post-${idea.id}`}
      className={`${PANEL} relative overflow-hidden ${question ? "border-dashed" : ""}`}
      style={{ "--field": color } as CSSProperties}
    >
      {question && (
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-10 right-2 select-none font-serif text-[170px] leading-none" style={{ color, opacity: 0.06 }}>
          ?
        </span>
      )}
      <Header kind={question ? "question" : "idea"} field={idea.field} date={date} />
      <div className={`relative ${size === "big" ? "mt-4" : "mt-3.5"}`}>
        {size === "big" && !question && (
          <span aria-hidden="true" className="absolute -left-1 -top-2.5 select-none font-serif text-[60px] leading-none" style={{ color, opacity: 0.55 }}>
            “
          </span>
        )}
        <MathText text={idea.body} className={`${type} text-paper ${size === "big" && !question ? "pl-7" : ""}`} />
      </div>
      <Link href={`/u/${idea.authorId}`} className="relative ml-auto mt-2 flex w-fit items-center gap-2 italic text-soft transition-colors hover:text-paper">
        — <Avatar url={avatarUrl} name={idea.authorName} size={16} color={color} />
        {idea.authorName}
      </Link>
      {quote && <div className="relative mt-3">{quote}</div>}
      {question && answers && (
        <div className="relative mt-3 flex items-baseline justify-between gap-3 font-mono text-[12px]">
          <span className="text-faint">% {answers.count === 0 ? "open: no answers yet" : `open · ${answers.count} ${answers.count === 1 ? "answer" : "answers"}`}</span>
          <button type="button" onClick={answers.onToggle} className="shrink-0 text-accent underline-offset-4 hover:underline">
            {answers.open ? "close ↑" : answers.count === 0 ? "answer it →" : "read & answer →"}
          </button>
        </div>
      )}
      {actions && <div className="relative mt-auto pt-1">{actions}</div>}
      {thread && <div className="relative pb-3">{thread}</div>}
    </article>
  );
}

// The paper an idea builds on, as a one-line reference.
export function PaperQuote({ publication: p }: { publication: PublicationSummary }) {
  return (
    <Link href={`/p/${p.slug}`} className="group flex items-baseline gap-2 border-l-2 bg-ink px-3 py-2" style={{ borderColor: fieldColor(p.field) }}>
      <span className="shrink-0 font-mono text-xs text-faint">{"\\buildson"}</span>
      <span className="min-w-0 truncate text-sm text-soft">
        <i className="text-paper underline-offset-4 group-hover:underline">
          <MathText inline text={p.title} />
        </i>{" "}
        — {p.authorName}
      </span>
    </Link>
  );
}

// ---------- the lead story ----------

export type LeadPost = { kind: "paper"; publication: PublicationSummary } | { kind: "idea"; idea: Idea };

// The top of Discover: the best post of the week (or month), large, across the whole width.
export function LeadStory({
  post,
  badge,
  date,
  avatarUrl,
  bar,
  report,
  thread,
}: {
  post: LeadPost;
  badge: string; // "best of the week · 14 endorsements"
  date: string;
  avatarUrl?: string;
  bar?: ReactNode;
  report?: ReactNode;
  thread?: ReactNode;
}) {
  const field = post.kind === "paper" ? post.publication.field : post.idea.field;
  const color = fieldColor(field);
  const right = (
    <>
      <span className="text-accent">★ {badge}</span>
      <span className="hidden sm:inline"> · {date}</span>
    </>
  );
  const footer = (
    <>
      {(bar || report) && (
        <div className="mt-4 flex flex-wrap items-center gap-1">
          {bar}
          {report}
        </div>
      )}
      {thread && <div className="pb-3">{thread}</div>}
    </>
  );

  if (post.kind === "idea") {
    const idea = post.idea;
    const question = idea.body.trim().endsWith("?");
    const length = readingLength(idea.body);
    return (
      <article id={`post-${idea.id}`} className="locus-rise relative overflow-hidden border-l-4 border-[var(--field)] bg-panel px-6 pb-3 pt-4 md:px-9" style={{ "--field": color, "--tone": color } as CSSProperties}>
        {question && (
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-16 right-6 select-none font-serif text-[280px] leading-none" style={{ color, opacity: 0.07 }}>
            ?
          </span>
        )}
        <Header kind={question ? "question" : "idea"} field={field} date={date} right={right} />
        <div className="relative mt-6 max-w-4xl">
          {!question && (
            <span aria-hidden="true" className="absolute -left-2 -top-5 select-none font-serif text-[110px] leading-none" style={{ color, opacity: 0.55 }}>
              “
            </span>
          )}
          <MathText text={idea.body} className={`${length <= 160 ? "text-[34px] leading-[1.2] md:text-[44px]" : "text-[24px] leading-[1.4] md:text-[28px]"} text-paper ${question ? "" : "pl-10 md:pl-12"}`} />
        </div>
        <Link href={`/u/${idea.authorId}`} className="relative ml-auto mt-4 flex w-fit items-center gap-2 text-[17px] italic text-soft transition-colors hover:text-paper">
          — <Avatar url={avatarUrl} name={idea.authorName} size={20} color={color} />
          {idea.authorName}
        </Link>
        <div className="relative">{footer}</div>
      </article>
    );
  }

  const p = post.publication;
  const other = p.field === "Other";
  const preview = p.abstract || p.excerpt;
  return (
    <article id={`post-${p.id}`} className="locus-rise @container border-l-4 border-[var(--field)] bg-panel px-6 pb-3 pt-4 md:px-9" style={{ "--field": color, "--tone": color } as CSSProperties}>
      <Header kind="paper" field={field} date={date} right={right} />
      <div className="mt-5 grid gap-x-10 gap-y-6 @[760px]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] @[760px]:items-center">
        <figure className="min-w-0">
          <PaperVisual p={p} size="lead" />
        </figure>
        <div className="min-w-0">
          <h2 className="text-[32px] leading-[1.12] text-paper md:text-[40px]">
            <Link href={`/p/${p.slug}`} className="underline-offset-[6px] hover:underline">
              <MathText inline text={p.title} />
            </Link>
          </h2>
          <p className="mt-3 text-[16px] text-soft">
            {other ? "a paper" : <>a <span style={{ color }}>{p.field.toLowerCase()}</span> paper</>} by{" "}
            <Link href={`/u/${p.authorId}`} className="text-paper underline-offset-4 hover:underline">
              {p.authorName}
            </Link>
          </p>
          {preview && (
            <p className="mt-4 line-clamp-6 text-[16.5px] leading-[1.65] text-soft hyphens-auto">
              <MathText inline text={preview} />
            </p>
          )}
          <Contents sections={p.sections} max={7} />
          <Link href={`/p/${p.slug}`} className="mt-4 inline-block font-mono text-[13px] text-accent underline-offset-4 hover:underline">
            read the paper →
          </Link>
        </div>
      </div>
      {footer}
    </article>
  );
}
