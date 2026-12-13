import { MARK_NAME, type Glyph, type Mark } from "@/lib/dots/glyph";

// A paper's fingerprint (lib/dots/glyph.ts): a row for each section in reading order, and in each row one mark for
// each statement, display equation, figure and citation there, in order. The kinds are told apart by shape and
// tone, in the paper's field color: a statement is a big dot in the field's color, an equation a smaller dot in the
// text color, a figure a ring, a citation a speck. Small in a feed row; large on the paper's page, where each mark
// can be pressed (`onPick`).
const SHAPE: Record<Mark, { r: number; ring?: boolean }> = { t: { r: 3.6 }, e: { r: 2.3 }, f: { r: 3.1, ring: true }, c: { r: 1.3 } };

export default function DotGlyph({
  glyph,
  color,
  label,
  large = false,
  onPick,
  className = "",
}: {
  glyph: Glyph;
  color: string; // the field's color (a CSS color)
  label: string; // "The shape of <title>"
  large?: boolean;
  onPick?: (row: number, index: number, mark: Mark) => void;
  className?: string;
}) {
  const W = large ? 520 : 300;
  const rowH = large ? 22 : 15;
  const left = large ? 30 : 18;
  const step = large ? 11 : 8.5;
  const room = Math.floor((W - left - 6) / step);
  const rows = glyph.rows.slice(0, large ? 24 : 12);
  const height = Math.max(1, rows.length) * rowH + 6;
  const bare = rows.every((row) => !row.marks); // nothing to mark: the sections are named instead of left as empty lines
  const fill = (mark: Mark) => (mark === "t" ? color : mark === "e" ? "var(--color-paper)" : mark === "c" ? "var(--color-muted)" : "none");
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${height}`} className={`block h-auto w-full ${className}`}>
      {rows.map((row, r) => {
        const y = r * rowH + rowH / 2 + 3;
        const marks = [...row.marks] as Mark[];
        const shown = marks.slice(0, room);
        return (
          <g key={r}>
            <text x={0} y={y + 3} className="font-mono" fontSize={large ? 10 : 9.5} fill="var(--color-muted)">
              {r + 1}
            </text>
            {bare ? (
              <text x={left} y={y + 3} className="font-mono" fontSize={large ? 10.5 : 9.5} fill="var(--color-soft)">
                {(row.title || `section ${r + 1}`).toLowerCase().slice(0, large ? 70 : 44)}
              </text>
            ) : (
              <line x1={left} x2={W - 2} y1={y} y2={y} stroke="var(--color-rule)" strokeWidth="1" />
            )}
            {shown.map((mark, i) => {
              const shape = SHAPE[mark];
              const scale = large ? 1.25 : 1;
              const cx = left + step / 2 + i * step;
              const dot = <circle cx={cx} cy={y} r={shape.r * scale} fill={fill(mark)} stroke={shape.ring ? color : undefined} strokeWidth={shape.ring ? 1.3 : undefined} />;
              if (!onPick) return <g key={i}>{dot}</g>;
              return (
                <g key={i} role="button" tabIndex={0} aria-label={`${MARK_NAME[mark]} ${i + 1} in ${row.title || `section ${r + 1}`}`} className="locus-dot-link" onClick={() => onPick(r, i, mark)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(r, i, mark))}>
                  <circle cx={cx} cy={y} r={step / 2 + 2} fill="transparent" />
                  {dot}
                  <title>{`${MARK_NAME[mark]}, ${row.title || `section ${r + 1}`}`}</title>
                </g>
              );
            })}
            {marks.length > room && (
              <text x={W - 2} y={y - 5} textAnchor="end" className="font-mono" fontSize={large ? 10 : 9} fill="var(--color-muted)">
                +{marks.length - room}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// The line under a glyph that says what the marks are: "12 pp  ● statement  ● equation  ○ figure  · citation".
// all: name all four kinds, not only the ones this glyph holds (a key that stands for a whole list of glyphs)
export function GlyphKey({ glyph, color, all = false, className = "" }: { glyph: Glyph; color: string; all?: boolean; className?: string }) {
  const sample = (mark: Mark) => (
    <svg aria-hidden="true" width="9" height="9" viewBox="-4.5 -4.5 9 9" className="mr-1 inline-block align-[-0.05em]">
      <circle r={SHAPE[mark].r} fill={mark === "t" ? color : mark === "e" ? "var(--color-paper)" : mark === "c" ? "var(--color-muted)" : "none"} stroke={SHAPE[mark].ring ? color : undefined} strokeWidth={SHAPE[mark].ring ? 1.3 : undefined} />
    </svg>
  );
  const kinds = (["t", "e", "f", "c"] as Mark[]).filter((mark) => all || glyph.rows.some((row) => row.marks.includes(mark)));
  return (
    <p className={`locus-meta flex flex-wrap gap-x-3 text-[11px] text-muted ${className}`}>
      {glyph.pages !== null && <span>{glyph.pages} pp</span>}
      <span>
        {glyph.rows.length} {glyph.rows.length === 1 ? "section" : "sections"}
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
