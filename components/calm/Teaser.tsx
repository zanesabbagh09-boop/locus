"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import type { PublicationSummary } from "@/lib/publications";
import { hookOf, openingOf, sentencesOf } from "@/lib/tex/opening";

// Three ways a story on Discover could pull you in, to pick from (/?words=abstract, hook or inside). abstract: all of it, under
// the title. hook: its first sentence, then its most striking one, large. inside: a longer opening, and what its sections are called.
export const TEASERS = ["abstract", "hook", "inside"] as const;
export type Teaser = (typeof TEASERS)[number];

type Opening = { text: string; words: number };
const read = new Map<string, Opening>(); // kept for the visit

function useOpening(p: PublicationSummary): Opening {
  const key = `${p.id}:${p.updatedAt}`;
  const [, tick] = useState(0);
  useEffect(() => {
    if (read.has(key) || !/^[0-9a-f-]{36}$/i.test(p.id)) return;
    let gone = false;
    fetch(`/api/opening/${p.id}?v=${p.updatedAt}`)
      .then((res) => (res.ok ? (res.json() as Promise<Opening>) : null))
      .then((o) => {
        if (typeof o?.text !== "string") return;
        read.set(key, o);
        if (!gone) tick((n) => n + 1);
      })
      .catch(() => {}); // (what's stored is shown instead)
    return () => {
      gone = true;
    };
  }, [key, p.id, p.updatedAt]);
  return read.get(key) ?? { text: openingOf("", p.abstract || p.excerpt), words: 0 };
}

const PLAIN = /^(?:introduction|conclusions?|main discussion|discussion|references|acknowledge?ments?|appendix)$/i; // (every paper has them: they say nothing)

// `title` and `picture` are the story's own; a teaser says where they go and what stands between them.
export default function Story({ p, teaser, big, title, picture }: { p: PublicationSummary; teaser: Teaser; big: boolean; title: ReactNode; picture: ReactNode }) {
  const { text, words } = useOpening(p);
  const hook = teaser === "hook" ? hookOf(text) : null;
  const sections = p.sections.filter((s) => s.trim() && !PLAIN.test(s.trim())).slice(0, big ? 5 : 3);
  const minutes = Math.max(1, Math.round(words / 220));
  const body = (className: string) => text && <TexPreview text={text} className={`tease-text ${className} [&_.katex]:text-[1em]`} />;
  return (
    <div className="tease" data-big={big || undefined}>
      {title}
      {teaser === "abstract" && body("tease-whole")}
      {teaser === "hook" && (hook ? (
        <>
          {/* its first sentence leads into the hook, which often leans on it ("a year of it…") */}
          <TexPreview text={sentencesOf(text)[0]} className="tease-text tease-some [&_.katex]:text-[1em]" />
          <p className="tease-hook">
            <TexPreview text={hook.includes("$") ? hook : hook.replace(/(\w)-(?=\w)/g, "$1-\u2060")} />
          </p>
        </>
      ) : (
        body("tease-some")
      ))}
      {picture}
      {teaser === "inside" && (
        <>
          {body("tease-some")}
          {sections.length > 1 && (
            <ul className="tease-inside">
              {sections.map((s, i) => (
                <li key={i}>
                  <MathText inline text={s} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {text && (
        <Link href={`/p/${p.slug}`} className="tease-go">
          keep reading{words > 0 && `, ${minutes} min`}
        </Link>
      )}
    </div>
  );
}

// To go from one to the next while choosing.
export function TeaserSwitch({ teaser, onTeaser }: { teaser: Teaser; onTeaser: (teaser: Teaser) => void }) {
  return (
    <div role="group" aria-label="Which demo" className="tease-switch">
      {TEASERS.map((t, i) => (
        <button key={t} type="button" aria-pressed={teaser === t} onClick={() => onTeaser(t)}>
          {i + 1} {t}
        </button>
      ))}
    </div>
  );
}
