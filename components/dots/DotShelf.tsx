import Link from "next/link";
import type { Glyph, Mark } from "@/lib/dots/glyph";

// Papers as books on a shelf. Each book is the paper's glyph (lib/dots/glyph.ts) stood on the shelf's line: a row
// for each section, top to bottom, and in each row a mark for each statement, equation, figure and citation, told
// apart by size. A published paper's marks are filled, its statements in its field's color; a draft's are rings.
// A taller book has more sections. The shelf wraps onto as many lines as it needs, each with its own hairline.
//
// It draws what it's given: the caller caps how many (a page of them, the newest) and says how many more there are.
export type Book = { id: string; title: string; glyph: Glyph; color: string; draft: boolean; href?: string };

const W = 44; // a book's width
const ROW = 7; // a section's height
const ROWS = 12; // the most sections drawn
const MARKS = 4; // the most marks drawn in a section
const STEP = 8;
const LEFT = 8;
const H = ROWS * ROW + 8;
const R: Record<Mark, number> = { t: 2.6, e: 1.9, f: 2.3, c: 1.2 };

export default function DotShelf({ books, label, className = "" }: { books: Book[]; label: string; className?: string }) {
  return (
    <ul
      aria-label={label}
      className={`grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] ${className}`}
      // (the shelf's line is drawn on the list, so it runs the whole width under a row that isn't full)
      style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${H - 1}px, var(--color-rule-strong) ${H - 1}px ${H}px)` }}
    >
      {books.map((b) => {
        const rows = b.glyph.rows.slice(0, ROWS);
        const top = H - 5 - Math.max(1, rows.length) * ROW;
        const tone = (m: Mark) => (m === "t" ? b.color : m === "e" ? "var(--color-paper)" : m === "f" ? "var(--color-soft)" : "var(--color-muted)");
        const said = `${b.title}, ${b.draft ? "a draft" : "published"}`;
        const drawing = (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="block">
            {(rows.length ? rows : [{ title: "", marks: "" }]).map((row, r) => {
              const marks = ([...row.marks] as Mark[]).slice(0, MARKS);
              const y = top + r * ROW + ROW / 2;
              // a section with nothing marked is still a line of the book: one speck
              if (marks.length === 0) return <circle key={r} cx={LEFT} cy={y} r={1} fill="var(--color-muted)" opacity={b.draft ? 0.6 : 1} />;
              return marks.map((m, i) =>
                b.draft ? (
                  <circle key={`${r}:${i}`} cx={LEFT + i * STEP} cy={y} r={Math.max(1, R[m] - 0.5)} fill="none" stroke={m === "t" ? b.color : "var(--color-soft)"} strokeWidth="1" />
                ) : (
                  <circle key={`${r}:${i}`} cx={LEFT + i * STEP} cy={y} r={R[m]} fill={tone(m)} />
                ),
              );
            })}
          </svg>
        );
        return (
          <li key={b.id} className="flex items-end justify-center hover:[box-shadow:inset_0_-1px_0_var(--color-paper)]" style={{ height: H }}>
            {b.href ? (
              <Link href={b.href} aria-label={said} title={said} className="locus-dot-link block">
                {drawing}
              </Link>
            ) : (
              <span role="img" aria-label={said} title={said} className="block">
                {drawing}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
