"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import type { PublicationSummary } from "@/lib/publications";
import { readingMinutes } from "@/lib/tex/words";
import { openingOf } from "@/lib/tex/opening";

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

// The opening, less the line that already stands over it. (In the LaTeX its % is \%.)
const without = (text: string, hook: string) => [hook, hook.replace(/[%&#_]/g, "\\$&")].reduce((t, line) => t.replace(line, () => ""), text).replace(/\s+/g, " ").trim();

export const PLAIN = /^(?:introduction|conclusions?|main discussion|discussion|references|acknowledge?ments?|appendix)$/i; // (every paper has them: they say nothing)

// What a story on Discover says under its drawing: a longer opening (its abstract), what its sections are called, and the way in.
export default function Teaser({ p, big }: { p: PublicationSummary; big: boolean }) {
  const { text: opening, words } = useOpening(p);
  const text = p.hook ? without(opening, p.hook) : opening;
  const sections = p.sections.filter((s) => s.trim() && !PLAIN.test(s.trim())).slice(0, big ? 5 : 3);
  if (!text && !p.hook) return null;
  return (
    <div className="tease" data-big={big || undefined}>
      {p.hook && <p className="tease-hook">{p.hook}</p>}
      {text && <TexPreview text={text} className="tease-text [&_.katex]:text-[1em]" />}
      {sections.length > 1 && (
        <ul className="tease-inside">
          {sections.map((s, i) => (
            <li key={i}>
              <MathText inline text={s} />
            </li>
          ))}
        </ul>
      )}
      <Link href={`/p/${p.slug}`} className="tease-go">
        keep reading{words > 0 && `, ${readingMinutes(words)} min`}
      </Link>
    </div>
  );
}
