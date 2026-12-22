"use client";

import Link from "next/link";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import { fieldMark } from "@/lib/fields";
import { dayOf } from "@/lib/locus/map/dates";
import type { Thing, World } from "@/lib/locus/map/world";

// A paper, an idea or a draft, chosen in a world: a small hairline card that slides in. What it is and when, its title,
// how it opens (its math typeset), and \open.
// about: what stands under a paper's title, its abstract or how it begins (LaTeX).
export default function WorldCard({ world, thing, about, onClose, onFly, className = "" }: { world: World; thing: Thing; about: string; onClose: () => void; onFly: () => void; className?: string }) {
  const { kind, title, date, href, words, on } = thing;
  const QUIET = "inline-flex min-h-7 items-center text-soft underline-offset-4 hover:text-paper hover:underline";
  return (
    <section data-over="" aria-label={kind === "idea" ? "the idea you chose" : `the ${kind} you chose`} className={`locus-card-in border border-white/70 bg-black/90 px-4 pb-2.5 pt-3 ${className}`}>
      <div className="flex items-start justify-between gap-3 font-mono text-[11px] text-muted">
        <p>
          <span className="mr-2 inline-block h-1.5 w-1.5 -translate-y-px rounded-full" style={{ background: fieldMark(world.subjects[thing.subject].field) }} aria-hidden="true" />
          {kind} · {dayOf(date)}
        </p>
        <button type="button" onClick={onClose} aria-label="close" className="-mr-2 -mt-1.5 grid h-7 w-7 shrink-0 place-items-center text-[14px] text-soft hover:text-paper">
          ×
        </button>
      </div>
      {kind === "idea" ? (
        <MathText text={about} className="mt-2 line-clamp-[8] text-[15px] leading-[1.45] text-paper [overflow-wrap:anywhere]" />
      ) : (
        <>
          <h2 className="mt-2 font-serif text-[19px] leading-[1.22] text-paper [overflow-wrap:anywhere]">
            <MathText inline text={title || "Untitled"} />
          </h2>
          {about && <TexPreview text={about} className="mt-2 line-clamp-5 text-[14px] leading-[1.45] text-soft [&_.katex]:text-[1em]" />}
        </>
      )}
      {kind === "idea" && on >= 0 && <p className="mt-2 truncate font-mono text-[11px] text-muted">% builds on {world.things[on].title}</p>}
      {kind === "draft" && <p className="mt-2 font-mono text-[11px] text-muted">% a draft. only you see it here.</p>}
      <p className="mt-2 flex items-center gap-5 font-mono text-[12px]">
        {href && (
          <Link href={href} className={`${QUIET} !text-paper`}>
            \open
          </Link>
        )}
        <button type="button" onClick={onFly} className={QUIET}>
          \fly there
        </button>
        {kind !== "idea" && <span className="ml-auto text-[11px] text-muted">{words.toLocaleString("en-US")} words</span>}
      </p>
    </section>
  );
}
