"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import { Icon } from "@/components/PostActions";
import { fieldColor, fieldHex } from "@/lib/fields";
import type { PublicationSummary } from "@/lib/publications";
import type { Idea } from "@/lib/ideas";

// Who, which field, what, when: the line above every post.
function AuthorRow({ authorId, name, avatarUrl, field, kind, date }: { authorId: string; name: string; avatarUrl?: string; field: string; kind: string; date: string }) {
  const color = fieldColor(field);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Link href={`/u/${authorId}`} className="flex items-center gap-3 transition-opacity hover:opacity-80">
        <Avatar url={avatarUrl} name={name} size={34} color={color} />
        <span className="text-xl font-bold tracking-[-0.03em] text-paper underline-offset-4 hover:underline">{name}</span>
      </Link>
      <span className="flex items-center gap-1.5 text-xs lowercase" style={{ color }}>
        <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: color }} />
        {field}
      </span>
      <span className="text-xs text-paper">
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
      <AuthorRow authorId={p.authorId} name={p.authorName} avatarUrl={avatarUrl} field={p.field} kind="paper" date={date} />
      <Link
        href={`/p/${p.slug}`}
        style={{ "--field": color } as CSSProperties}
        className="group mt-4 block overflow-hidden border border-paper/15 transition-colors hover:border-[var(--field)] sm:ml-[46px]"
      >
        {p.featuredGraph && !p.coverUrl ? (
          <>
            <div className="flex justify-center px-4 pt-5">
              <GraphView graph={p.featuredGraph} color={fieldHex(p.field)} width={760} height={200} compact />
            </div>
            <h2 className="px-5 pt-5 text-2xl font-bold leading-tight tracking-[-0.03em] text-paper transition-colors group-hover:text-[var(--field)] md:text-[28px]">{p.title}</h2>
          </>
        ) : (
          <div className="relative aspect-[16/7] w-full overflow-hidden" style={{ background: color }}>
            {(p.coverUrl || avatarUrl) && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.coverUrl || avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.coverUrl || avatarUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl [mask-image:linear-gradient(to_bottom,transparent_35%,black_80%)]"
                />
              </>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 px-5 pb-5">
              <div className="flex items-center gap-2">
                <Avatar url={avatarUrl} name={p.authorName} size={22} color={color} />
                <span className="text-xs font-medium uppercase tracking-[0.08em] text-paper/80">{p.authorName}</span>
              </div>
              <h2 className="mt-2 text-2xl font-bold leading-tight tracking-[-0.03em] text-paper transition-colors group-hover:text-[var(--field)] md:text-[28px]">{p.title}</h2>
            </div>
          </div>
        )}
        <div className="px-5 py-5">
          {(p.abstract || p.excerpt) && <MathText text={p.abstract || p.excerpt} className="line-clamp-3 text-base leading-7 text-paper" />}
          <span className="mt-3 inline-block text-sm lowercase text-accent underline-offset-4 group-hover:underline">read →</span>
        </div>
      </Link>
      {(bar || report) && (
        <div className="mt-3 flex flex-wrap items-center gap-3 sm:ml-[46px]" style={{ "--tone": color } as CSSProperties}>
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
      <AuthorRow authorId={idea.authorId} name={idea.authorName} avatarUrl={avatarUrl} field={idea.field} kind="idea" date={date} />
      <div className="mt-3 sm:ml-[46px]">
        <MathText text={idea.body} className="text-base leading-7 text-paper" />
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
        <span className="block text-[11px] lowercase" style={{ color }}>
          Builds on · {p.field}
        </span>
        <span className="block truncate text-sm font-medium text-paper">{p.title}</span>
        <span className="block text-[11px] text-paper">{p.authorName}</span>
      </span>
    </Link>
  );
}
