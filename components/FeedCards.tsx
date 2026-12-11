"use client";

import Link from "next/link";
import { type CSSProperties, type ReactNode } from "react";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import { fieldColor, fieldHex } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import type { Fragment } from "@/lib/publications/fragments";
import type { Photo } from "@/lib/publications/photos";
import type { Idea } from "@/lib/ideas";
import { useFieldColors } from "@/lib/fieldColors";

// Discover's pieces. The desk strip that lies under each paper in the feed (components/Feed.tsx), the loading
// shape, and IdeaPost: an idea as a card of its own (the reading page shows ideas built on a paper this way).
// Every card carries data-post (the post it belongs to), so the page can light that post on the map.

const PANEL =
  "locus-card scroll-mt-8 flex flex-col bg-panel px-5 pb-2 pt-3.5 transition-colors hover:bg-[color-mix(in_oklab,var(--color-panel),var(--field)_6%)]";

function Header({ kind, field, date, right }: { kind: string; field: string; date: string; right?: ReactNode }) {
  return (
    <div className="locus-card-head relative flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 font-mono text-[13px]">
      <span>
        <span className="text-muted">{"\\" + kind}</span>
        <span className="text-muted">[</span>
        <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
        <span className="text-muted">]</span>
      </span>
      <span className="shrink-0 text-muted">{right ?? date}</span>
    </div>
  );
}

// ---------- the desk: what lies under a paper on Discover ----------
// A strip of outlined blocks under each paper, like things put down on a desk: the photo its author featured
// (large, like a print), a statement from inside it (or its abstract), its figure, the newest idea built on
// it, and its other photos (small). No PDF pages. The blocks sit at slight offsets, and the ones with no live
// text (the photos, the figure) at slight tilts, within a degree. Text is never rotated: a caption always sits
// outside the tilted frame. Paper content is set in Computer Modern (font-serif).

// The same paper always lands the same way.
function scatter(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return (i: number, choices: number[]) => choices[(h + i * 7) % choices.length];
}
const TILTS = [-0.8, 0.8, 1, -0.6, -0.9, 0.6]; // degrees: never past one
const DROPS = [0, 16, 4, 30, 12, 8]; // px down from the strip's top

const FRAME = "border border-rule-strong bg-ink";
const CAPTION = "mt-2 font-mono text-[11.5px] text-muted";

// amsthm sets definitions and examples upright; theorems, lemmas and the rest in italic.
const UPRIGHT = new Set(["Definition", "Axiom", "Postulate", "Example", "Remark", "Notation", "Exercise", "Problem"]);

function Block({ drop, tilt, width, caption, children }: { drop: number; tilt?: number; width: string; caption?: ReactNode; children: ReactNode }) {
  return (
    <div className={`max-w-full flex-none ${width}`} style={{ marginTop: drop }}>
      <div className="motion-safe:transition-transform motion-safe:duration-300" style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}>
        {children}
      </div>
      {caption && <p className={CAPTION}>{caption}</p>}
    </div>
  );
}

// The photo the author featured: a print on the desk, a white border and a shadow, its caption under it.
function FeaturedPhoto({ p, photo, tilt }: { p: PublicationSummary; photo: Photo; tilt: number }) {
  return (
    <figure className="w-[540px] max-w-full flex-none">
      <Link
        href={`/p/${p.slug}`}
        tabIndex={-1}
        className="block bg-bright p-2.5 shadow-[0_14px_30px_rgba(0,0,0,0.45)] motion-safe:transition-transform motion-safe:duration-300"
        style={{ transform: `rotate(${tilt}deg)` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={photo.caption || `A photo from ${p.title}`} loading="lazy" className="block max-h-[440px] w-full bg-ink object-cover" />
      </Link>
      {photo.caption && <MathText inline text={photo.caption} className="mt-3.5 block max-w-[60ch] text-[14.5px] leading-[1.45] text-soft" />}
      <figcaption className={`${photo.caption ? "mt-1" : "mt-3.5"} font-mono text-[11.5px] text-accent`}>★ featured by the author</figcaption>
    </figure>
  );
}

// Any other photo: a small block in the strip.
function SmallPhoto({ p, photo, drop, tilt }: { p: PublicationSummary; photo: Photo; drop: number; tilt: number }) {
  return (
    <Block drop={drop} tilt={tilt} width="w-[200px]" caption={photo.caption ? <MathText inline text={photo.caption} className="line-clamp-2" /> : "photo"}>
      <Link href={`/p/${p.slug}`} tabIndex={-1} className={`block p-2.5 ${FRAME}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={photo.caption || `A photo from ${p.title}`} loading="lazy" className="aspect-[3/2] w-full object-cover" />
      </Link>
    </Block>
  );
}

function Statement({ p, f, drop }: { p: PublicationSummary; f: Fragment; drop: number }) {
  return (
    <Block drop={drop} width="w-[320px]">
      <Link href={`/p/${p.slug}/card/${p.fragments.indexOf(f) + 1}`} title="This statement by itself: a card with its own link and picture" className={`block p-3.5 transition-colors hover:border-accent ${FRAME}`}>
        {f.kind === "theorem" ? (
          <p className="font-serif text-[15.5px] leading-[1.55] text-paper [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden">
            <b>{f.env}</b>
            {f.title && (
              <>
                {" "}(<MathText inline text={f.title} />)
              </>
            )}
            <b>.</b> <MathText inline text={f.tex} className={UPRIGHT.has(f.env) ? undefined : "italic"} />
          </p>
        ) : (
          <MathText text={`$$${f.tex}$$`} className="overflow-x-auto overflow-y-hidden font-serif text-[16px] text-paper [&_.katex-display]:my-1" />
        )}
      </Link>
    </Block>
  );
}

function Abstract({ text, drop }: { text: string; drop: number }) {
  return (
    <Block drop={drop} width="w-[360px]">
      <div className={`p-3.5 ${FRAME}`}>
        <p className="font-mono text-[11.5px] text-muted">abstract</p>
        <MathText inline text={text} className="mt-1.5 line-clamp-5 text-[15px] leading-[1.55] text-soft" />
      </div>
    </Block>
  );
}

function Figure({ p, drop, tilt }: { p: PublicationSummary; drop: number; tilt: number }) {
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  const graph = p.featuredGraph;
  return (
    <Block drop={drop} tilt={tilt} width="w-[250px]" caption={graph?.title ? <>figure 1: <span className="text-soft">{graph.title}</span></> : "figure 1"}>
      <Link href={`/p/${p.slug}`} tabIndex={-1} aria-label={`Figure 1 of ${p.title}`} className={`block p-2.5 ${FRAME}`}>
        {graph ? (
          <GraphView graph={graph} color={fieldHex(p.field)} width={228} height={130} compact />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.coverUrl!} alt="" className="aspect-[16/10] w-full object-cover" />
        )}
      </Link>
    </Block>
  );
}

// The newest idea built on the paper. `href` goes to it in the feed (its replies list).
export type DeskIdea = { id: string; body: string; author: string; date: string };
function LatestIdea({ idea, drop, onOpen }: { idea: DeskIdea; drop: number; onOpen?: () => void }) {
  return (
    <Block drop={drop} width="w-[230px]">
      <button type="button" onClick={onOpen} className="block w-full border border-rule-strong bg-panel p-3.5 text-left transition-colors hover:border-accent">
        <span className="block font-mono text-[12px] text-muted">{"\\idea"}<span className="ml-4">{idea.date}</span></span>
        <span className="mt-2 line-clamp-4 block text-[14.5px] leading-[1.5] text-soft">
          <span className="text-paper">{idea.author}:</span> <MathText inline text={idea.body} />
        </span>
      </button>
    </Block>
  );
}

// The strip's blocks: only the ones the paper has something for. None: no strip (the entry is just its text).
export function deskBlocks(p: PublicationSummary, idea?: DeskIdea | null, onOpenIdeas?: () => void): ReactNode[] {
  const pick = scatter(p.id);
  const statement = p.fragments?.find((x) => x.kind === "theorem") ?? p.fragments?.[0];
  const opening = p.abstract || p.excerpt;
  const blocks: ReactNode[] = [];
  const next = () => blocks.length; // the block's place, for its offset and tilt
  const photos = p.photos ?? [];
  const featured = photos.find((photo) => photo.featured);
  if (featured) blocks.push(<FeaturedPhoto key="featured" p={p} photo={featured} tilt={pick(0, TILTS)} />);
  if (statement) blocks.push(<Statement key="statement" p={p} f={statement} drop={pick(next(), DROPS)} />);
  else if (opening) blocks.push(<Abstract key="abstract" text={opening} drop={pick(next(), DROPS)} />);
  if (p.featuredGraph || p.coverUrl) blocks.push(<Figure key="figure" p={p} drop={pick(next(), DROPS)} tilt={pick(next() + 1, TILTS)} />);
  if (idea) blocks.push(<LatestIdea key="idea" idea={idea} drop={featured && blocks.length === 1 ? 40 : pick(next(), DROPS)} onOpen={onOpenIdeas} />);
  for (const photo of photos.filter((x) => !x.featured).slice(0, 3))
    blocks.push(<SmallPhoto key={photo.url} p={p} photo={photo} drop={pick(next(), DROPS)} tilt={pick(next() + 2, TILTS)} />);
  return blocks;
}

export function DeskStrip({ blocks, className = "" }: { blocks: ReactNode[]; className?: string }) {
  if (blocks.length === 0) return null;
  return <div className={`flex flex-wrap items-start gap-[18px] pb-1 ${className}`}>{blocks}</div>;
}

// While the feed loads: the shape of a day of entries, empty.
export function FeedSkeleton() {
  return (
    <div aria-hidden="true" className="mt-8">
      <div className="h-4 w-40 bg-panel" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="border-t border-rule py-8 motion-safe:animate-pulse" style={{ animationDelay: `${i * 120}ms` }}>
          <div className="h-3.5 w-72 bg-panel" />
          <div className="mt-3 h-7 w-[min(560px,90%)] bg-panel" />
          <div className="mt-2.5 h-4 w-32 bg-panel" />
          <div className="mt-5 flex gap-[18px]">
            <div className="h-[120px] w-[320px] max-w-[45%] border border-rule" />
            <div className="mt-4 h-[100px] w-[230px] max-w-[40%] border border-rule" />
          </div>
        </div>
      ))}
    </div>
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
      data-post={idea.id}
      className={`${PANEL} relative overflow-hidden ${question ? "border border-dashed border-rule-strong" : ""}`}
      style={{ "--field": color } as CSSProperties}
    >
      {question && (
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-10 right-2 select-none text-[170px] leading-none" style={{ color, opacity: 0.06 }}>
          ?
        </span>
      )}
      <Header kind={question ? "question" : "idea"} field={idea.field} date={date} />
      <div className={`relative ${size === "big" ? "mt-4" : "mt-3.5"}`}>
        {size === "big" && !question && (
          <span aria-hidden="true" className="absolute -left-1 -top-2.5 select-none text-[60px] leading-none" style={{ color, opacity: 0.55 }}>
            “
          </span>
        )}
        <MathText text={idea.body} className={`${type} text-paper ${size === "big" && !question ? "pl-7" : ""}`} />
      </div>
      <Link href={`/u/${idea.authorId}`} className="relative ml-auto mt-2 flex w-fit items-center gap-2 italic text-soft transition-colors hover:text-paper">
        — <Avatar url={avatarUrl} name={idea.authorName} size={16} color={color} seed={idea.authorId} />
        {idea.authorName}
      </Link>
      {quote && <div className="relative mt-3">{quote}</div>}
      {question && answers && (
        <div className="relative mt-3 flex items-baseline justify-between gap-3 font-mono text-[12px]">
          <span className="text-muted">% {answers.count === 0 ? "open: no answers yet" : `open, ${answers.count} ${answers.count === 1 ? "answer" : "answers"}`}</span>
          <button type="button" onClick={answers.onToggle} className="shrink-0 text-accent underline-offset-4 hover:underline">
            {answers.open ? "close" : answers.count === 0 ? "answer it" : "read & answer"}
          </button>
        </div>
      )}
      {actions && <div className="relative mt-auto pt-1">{actions}</div>}
      {thread && <div className="relative pb-3">{thread}</div>}
    </article>
  );
}
