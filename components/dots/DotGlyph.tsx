import type { KeyboardEvent } from "react";
import { MARK_NAME, sectionCount, type Glyph, type Mark } from "@/lib/dots/glyph";

// A paper's fingerprint (lib/dots/glyph.ts): a row for each section in reading order, and in each row one mark for
// each statement, display equation, figure and citation there, in order. The kinds are told apart by shape and
// tone, in the paper's field color: a statement is a big dot in the field's color, an equation a smaller dot in the
// text color, a figure a ring, a citation a speck. Small in a feed row; large on the paper's page, where it is the
// paper's map: each row is named, and each mark can be pressed (`onPick`) to go to where it is.
const SHAPE: Record<Mark, { r: number; ring?: boolean }> = { t: { r: 3.6 }, e: { r: 2.3 }, f: { r: 3.1, ring: true }, c: { r: 1.3 } };

type Props = {
  glyph: Glyph;
  color: string; // the field's color (a CSS color)
  label: string; // "The shape of <title>"
  large?: boolean;
  onPick?: (row: number, index: number, mark: Mark) => void;
  where?: (row: number, index: number) => string | null; // where a mark is, said after its name: "p. 4"
  className?: string;
};

// Large, it's drawn three times, not scaled: for a wide frame, a column and a phone, so a mark a finger has to
// find, and a section's name, are about their real size in each. Which one is shown goes by the frame's own width.
export default function DotGlyph(props: Props) {
  if (!props.large) return <Drawing {...props} shape={SMALL} />;
  return (
    <div className={`@container ${props.className ?? ""}`}>
      <Drawing {...props} shape={WIDE} className="hidden @[35rem]:block" />
      <Drawing {...props} shape={MID} className="hidden @[25rem]:block @[35rem]:hidden" />
      <Drawing {...props} shape={NARROW} className="@[25rem]:hidden" />
    </div>
  );
}

type Shape = { W: number; rowH: number; left: number; step: number; rows: number; scale: number; text: number; named: number; above?: boolean }; // named: letters of a section's name shown with its row (0: none); above: the name sits over its marks, not beside them
const SMALL: Shape = { W: 300, rowH: 15, left: 18, step: 8.5, rows: 12, scale: 1, text: 11, named: 0 };
const WIDE: Shape = { W: 520, rowH: 26, left: 150, step: 12, rows: 24, scale: 1.3, text: 10.5, named: 20 };
const MID: Shape = { W: 440, rowH: 30, left: 176, step: 12.5, rows: 24, scale: 1.3, text: 11, named: 23 };
const NARROW: Shape = { W: 340, rowH: 46, left: 18, step: 13, rows: 24, scale: 1.35, text: 12.5, named: 40, above: true };

// One stop for Tab; from there the arrows go along the marks and from row to row, Home and End to either end.
function walk(e: KeyboardEvent<SVGGElement>) {
  const marks = [...(e.currentTarget.ownerSVGElement?.querySelectorAll<SVGGElement>(".locus-dot-link") ?? [])];
  const at = marks.indexOf(e.currentTarget);
  const row = (el: SVGGElement) => Number(el.dataset.row);
  const along = at - marks.findIndex((m) => row(m) === row(marks[at]));
  const inRow = (r: number | undefined) => {
    const its = marks.filter((m) => row(m) === r);
    return its[Math.min(along, its.length - 1)];
  };
  const to = {
    ArrowRight: () => marks[at + 1],
    ArrowLeft: () => marks[at - 1],
    ArrowDown: () => inRow(marks.map(row).find((r) => r > row(marks[at]))),
    ArrowUp: () => inRow(marks.map(row).findLast((r) => r < row(marks[at]))),
    Home: () => marks[0],
    End: () => marks.at(-1),
  } as Record<string, () => SVGGElement | undefined>;
  if (!to[e.key]) return;
  e.preventDefault();
  const next = to[e.key]();
  if (!next) return;
  e.currentTarget.setAttribute("tabindex", "-1");
  next.setAttribute("tabindex", "0");
  next.focus();
}

function Drawing({ glyph, color, label, large = false, onPick, where, className = "", shape }: Props & { shape: Shape }) {
  const { W, left, step, scale, above = false } = shape;
  const room = Math.floor((W - left - 6) / step);
  const rows = glyph.rows.slice(0, shape.rows);
  const bare = rows.every((row) => !row.marks); // nothing to mark: the sections are named instead of left as empty lines
  const rowH = bare ? Math.max(17, Math.min(shape.rowH, 26)) : shape.rowH;
  const firstMarked = rows.findIndex((row) => row.marks);
  const cut = glyph.rows.length - rows.length; // sections past the last row drawn: counted in a line under the rows
  const height = Math.max(1, rows.length) * rowH + 6 + (cut > 0 ? 18 : 0);
  const fill = (mark: Mark) => (mark === "t" ? color : mark === "e" ? "var(--color-bright)" : mark === "c" ? "var(--color-muted)" : "none");
  // What comes before the first section is a row of its own with no number, so the numbers match the paper's.
  const opening = glyph.rows[0]?.title === "" ? 1 : 0;
  const name = (row: { title: string }, r: number) => row.title || (r < opening ? (glyph.rows.length > 1 ? "opening" : "one piece, no sections") : `section ${r - opening + 1}`);
  const short = (s: string, most: number) => (s.length > most ? `${s.slice(0, most - 1)}…` : s);
  return (
    // (a picture, unless its marks can be pressed: then a group, so they aren't hidden inside an image)
    <svg role={onPick ? "group" : "img"} aria-label={label} viewBox={`0 0 ${W} ${height}`} className={`block h-auto w-full ${className}`}>
      {rows.map((row, r) => {
        const top = r * rowH + 3;
        const y = above && !bare ? top + rowH - 15 : top + rowH / 2; // the line the marks sit on
        const words = above && !bare ? top + 14 : y + 3.5; // the baseline of the row's number and name
        const marks = [...row.marks] as Mark[];
        const shown = marks.slice(0, room);
        const line0 = above ? left : shape.named && !bare ? left - 6 : left;
        return (
          <g key={r}>
            <text x={0} y={words} className="font-mono" fontSize={shape.text} fill="var(--color-muted)">
              {row.no ?? (r < opening ? "" : r - opening + 1)}
            </text>
            {shape.named > 0 && !bare && (
              <text x={18} y={words} className="font-mono" fontSize={shape.text} fill="var(--color-soft)">
                {short(name(row, r).toLowerCase(), shape.named)}
              </text>
            )}
            {bare ? (
              <text x={shape.named ? 18 : left} y={words} className="font-mono" fontSize={shape.text} fill="var(--color-soft)">
                {short(name(row, r).toLowerCase(), large ? Math.floor((W - 24) / (shape.text * 0.62)) : 38)}
              </text>
            ) : (
              <line x1={line0} x2={W - 2} y1={y} y2={y} stroke="var(--color-rule)" strokeWidth="1" />
            )}
            {shown.map((mark, i) => {
              const spot = SHAPE[mark];
              const cx = left + step / 2 + i * step;
              const dot = <circle cx={cx} cy={y} r={spot.r * scale} fill={fill(mark)} stroke={spot.ring ? color : undefined} strokeWidth={spot.ring ? 1.3 : undefined} />;
              if (!onPick) return <g key={i}>{dot}</g>;
              const at = where?.(r, i);
              const said = `${MARK_NAME[mark]} in ${name(row, r)}${at ? `, ${at}` : ""}`;
              const reach = Math.min(rowH, 28); // how tall the part of the row that takes a press is
              return (
                <g key={i} role="button" tabIndex={r === firstMarked && i === 0 ? 0 : -1} data-row={r} aria-label={said} className="locus-dot-link" onClick={() => onPick(r, i, mark)} onKeyDown={(e) => (e.key === "Enter" || e.key === " " ? (e.preventDefault(), onPick(r, i, mark)) : walk(e))}>
                  <rect x={cx - step / 2} y={y - reach / 2} width={step} height={reach} fill="transparent" />
                  <circle className="locus-mark-ring" cx={cx} cy={y} r={Math.max(spot.r * scale + 2.6, 5)} fill="none" stroke="var(--color-bright)" strokeWidth="1" />
                  {dot}
                  <title>{said}</title>
                </g>
              );
            })}
            {marks.length > room && (
              <text x={W - 2} y={above ? words : y - 6} textAnchor="end" className="font-mono" fontSize={large ? 10 : 9} fill="var(--color-muted)">
                +{marks.length - room}
              </text>
            )}
          </g>
        );
      })}
      {cut > 0 && (
        <text x={0} y={height - 5} className="font-mono" fontSize={large ? shape.text : 9} fill="var(--color-muted)">
          +{cut} more {cut === 1 ? "section" : "sections"}
        </text>
      )}
    </svg>
  );
}

// The line under a glyph that says what the marks are: "12 pages  ● statement  ● equation  ○ figure  · citation".
// all: name all four kinds, not only the ones this glyph holds (a key that stands for a whole list of glyphs)
export function GlyphKey({ glyph, color, all = false, className = "" }: { glyph: Glyph; color: string; all?: boolean; className?: string }) {
  const sample = (mark: Mark) => (
    <svg aria-hidden="true" width="9" height="9" viewBox="-4.5 -4.5 9 9" className="mr-1 inline-block align-[-0.05em]">
      <circle r={SHAPE[mark].r} fill={mark === "t" ? color : mark === "e" ? "var(--color-bright)" : mark === "c" ? "var(--color-muted)" : "none"} stroke={SHAPE[mark].ring ? color : undefined} strokeWidth={SHAPE[mark].ring ? 1.3 : undefined} />
    </svg>
  );
  const sections = sectionCount(glyph);
  const kinds = (["t", "e", "f", "c"] as Mark[]).filter((mark) => all || glyph.rows.some((row) => row.marks.includes(mark)));
  return (
    <p className={`locus-meta flex flex-wrap gap-x-3 text-[14px] text-muted ${className}`}>
      {glyph.pages !== null && <span>
          {glyph.pages} {glyph.pages === 1 ? "page" : "pages"}
        </span>}
      {/* (Discover hides this one: its frame's caption has the count) */}
      <span className={sections === 0 ? "hidden" : ""}>
        {sections} {sections === 1 ? "section" : "sections"}
      </span>
      {kinds.map((mark) => (
        <span key={mark} className="whitespace-nowrap">
          {sample(mark)}
          {MARK_NAME[mark]}
        </span>
      ))}
    </p>
  );
}
