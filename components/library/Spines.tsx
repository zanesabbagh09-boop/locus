import type { CSSProperties } from "react";
import Link from "next/link";
import { fieldColor } from "@/lib/fields";
import { texToPlain } from "@/lib/tex/plain";

// Your library as the books in it: one spine a document, newest first, in its field's color (in several, each color runs into the next). Solid once it's published,
// an outline while it's a draft, and the longer it is the taller it stands. The list under it has all of them too, so
// a keyboard or a screen reader goes there; only the empty place at the end (a new one) is a stop.
export type SpineBook = { id: string; title: string; fields: string[]; paint: CSSProperties; words: number; published: boolean };

export const tone = (field: string) => (field ? fieldColor(field) : "var(--color-paper)");
const tall = (words: number) => 46 + 54 * Math.min(1, Math.sqrt(words / 6000));

export default function Spines({ books, lit, sample }: { books: SpineBook[]; lit: string | null; sample: boolean }) {
  const spine = "flex h-full w-full items-center justify-center overflow-hidden px-1 py-3";
  const shelf = Math.max(60, ...books.map((b) => tall(b.words))); // the tallest reaches the top: no empty wall over short ones
  return (
    <div style={{ "--shelf": shelf / 100 } as CSSProperties} className="flex h-[calc(280px*var(--shelf))] items-end gap-[3px] overflow-x-auto overflow-y-hidden border-b border-rule-strong pt-3 [scrollbar-width:none] sm:h-[calc(320px*var(--shelf))]">
      {books.map((b) => {
        const words = (
          <span className={`block max-h-full truncate text-[15px] font-bold leading-none tracking-[-0.01em] [writing-mode:vertical-rl] ${b.published ? "" : "bg-clip-text text-transparent [background-image:var(--ombre-down)] forced-colors:text-[CanvasText]"}`}>{texToPlain(b.title)}</span>
        );
        return (
          <div
            key={b.id}
            aria-hidden="true"
            title={b.title}
            className={`min-w-10 max-w-16 max-sm:min-w-12 flex-[1_1_2.75rem] border [border-image:var(--ombre-down)_1] transition-[transform,opacity] duration-200 hover:-translate-y-2 motion-reduce:transition-none ${lit !== null && !(lit ? b.fields.includes(lit) : b.fields.length === 0) ? "opacity-20" : ""}`}
            style={{ height: `${(tall(b.words) / shelf) * 100}%`, ...b.paint, ...(b.published ? { background: "var(--ombre-down)", color: "var(--color-ink)" } : {}) }}
          >
            {sample ? (
              <span className={spine}>{words}</span>
            ) : (
              <Link href={`/documents/${b.id}`} tabIndex={-1} className={spine}>
                {words}
              </Link>
            )}
          </div>
        );
      })}
      <Link href="/create" aria-label="a new document" title="a new document" className="flex h-[46%] min-w-10 max-w-16 max-sm:min-w-12 flex-[1_1_2.75rem] items-center justify-center border border-dashed border-rule-strong text-[26px] leading-none text-soft transition-colors hover:border-accent hover:text-paper">
        +
      </Link>
    </div>
  );
}
