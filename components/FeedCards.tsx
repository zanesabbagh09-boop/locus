"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import PdfThumb from "@/components/PdfThumb";
import { Icon } from "@/components/PostActions";
import { fieldColor } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";

// Who, which field, what, when: the line above every post.
function AuthorRow({ authorId, name, avatarUrl, field, kind, date }: { authorId: string; name: string; avatarUrl?: string; field: string; kind: string; date: string }) {
  const color = fieldColor(field);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Link href={`/u/${authorId}`} className="flex items-center gap-3 transition-opacity hover:opacity-80">
        <Avatar url={avatarUrl} name={name} size={34} color={color} />
        <span className="text-sm font-medium uppercase text-paper/90 underline-offset-4 hover:underline">{name}</span>
      </Link>
      <span className="flex items-center gap-1.5 text-xs uppercase" style={{ color }}>
        <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: color }} />
        {field}
      </span>
      <span className="text-xs text-paper/40">
        · {kind} · {date}
      </span>
    </div>
  );
}

// A paper: one big card. The cover is the science itself: the author's ★ graph, or the top of page 1.
export function PaperCard({ publication: p, avatarUrl, date, bar, report, thread }: { publication: PublicationSummary; avatarUrl?: string; date: string; bar?: ReactNode; report?: ReactNode; thread?: ReactNode }) {
  const color = fieldColor(p.field);
  return (
    <article id={`post-${p.id}`} className="locus-rise scroll-mt-8 border-b border-paper/10 py-8">
      <AuthorRow authorId={p.authorId} name={p.authorName} avatarUrl={avatarUrl} field={p.field} kind="PAPER" date={date} />
      <Link
        href={`/p/${p.slug}`}
        style={{ "--field": color } as CSSProperties}
        className="group mt-4 block overflow-hidden border border-paper/15 transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--field)] hover:shadow-[0_0_48px_-10px_var(--field)] sm:ml-[46px]"
      >
        <div className="relative isolate h-[300px] overflow-hidden" style={{ background: `radial-gradient(ellipse at 50% 30%, ${color}33, transparent 70%), #070a22` }}>
          {p.featuredGraph ? (
            <div className="flex justify-center px-4 pt-4">
              <GraphView graph={p.featuredGraph} color={color} width={760} height={230} compact />
            </div>
          ) : (
            <>
              {/* invert (white page → black, black text → white), and "screen" makes the black vanish into the aura */}
              <div className="flex justify-center" style={{ filter: "invert(1) hue-rotate(180deg)", mixBlendMode: "screen", opacity: 0.9 }}>
                <PdfThumb url={p.pdfUrl} width={760} height={300} zoom={760} top={0.04} />
              </div>
              {/* tint: the paper's own text glows in its field's color */}
              <div aria-hidden="true" className="absolute inset-0" style={{ background: color, mixBlendMode: "multiply", opacity: 0.55 }} />
            </>
          )}
          {/* fade to dark, with the words on top */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink via-ink/90 to-transparent px-5 pb-5 pt-20">
            <h2 className="mt-1.5 text-2xl font-semibold leading-tight tracking-tight text-paper md:text-[28px]">{p.title}</h2>
            {p.abstract && <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-paper/70">{p.abstract}</p>}
            <span className="mt-3 inline-block text-xs uppercase text-accent underline-offset-4 group-hover:underline">Read →</span>
          </div>
        </div>
      </Link>
      {(bar || report) && (
        <div className="mt-3 flex flex-wrap items-center gap-3 sm:ml-[46px]">
          {bar}
          {report}
        </div>
      )}
      {thread && <div className="sm:ml-[46px]">{thread}</div>}
    </article>
  );
}

// An idea: just the author and their words.
export function IdeaPost({ idea, avatarUrl, date, actions, thread, quote }: { idea: Idea; avatarUrl?: string; date: string; actions?: ReactNode; thread?: ReactNode; quote?: ReactNode }) {
  return (
    <article id={`post-${idea.id}`} className="locus-rise scroll-mt-8 border-b border-paper/10 py-8">
      <AuthorRow authorId={idea.authorId} name={idea.authorName} avatarUrl={avatarUrl} field={idea.field} kind="IDEA" date={date} />
      <div className="mt-3 sm:ml-[46px]">
        <MathText text={idea.body} className="text-base leading-7 text-paper/90" />
        {quote && <div className="mt-3">{quote}</div>}
        {actions && <div className="mt-4">{actions}</div>}
        {thread}
      </div>
    </article>
  );
}

// The paper an idea builds on, as a small card that links to it.
export function PaperQuote({ publication: p }: { publication: PublicationSummary }) {
  const color = fieldColor(p.field);
  return (
    <Link
      href={`/p/${p.slug}`}
      style={{ "--field": color } as CSSProperties}
      className="flex items-center gap-3 border border-paper/15 px-4 py-3 transition-colors hover:border-[var(--field)]"
    >
      <span className="shrink-0 text-accent">
        <Icon.buildOn />
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] uppercase" style={{ color }}>
          Builds on · {p.field}
        </span>
        <span className="block truncate text-sm font-medium text-paper">{p.title}</span>
        <span className="block text-[11px] uppercase text-paper/45">{p.authorName}</span>
      </span>
    </Link>
  );
}
