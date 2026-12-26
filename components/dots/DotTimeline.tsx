import Link from "next/link";

// A dot timeline: a row for each category, time left to right, one dot for each thing. Thin lines and dots only.
// A dot with an `href` is a link (it can be reached and opened from the keyboard, and says what it is).
export type TimelineRow = { key: string; label: string; color: string; text?: string }; // color: the dots; text: the label, if it needs a deeper version
export type TimelineItem = { id: string; row: string; at: number; title: string; href?: string; ring?: boolean }; // ring: the one being talked about

const R = 3.4;
type Shape = { W: number; gutter: number; row: number; above: boolean }; // above: a row's name sits over its line (no gutter)
const WIDE: Shape = { W: 640, gutter: 132, row: 24, above: false }; // drawn only in a frame at least this wide, so its 11px text is never smaller
const NARROW: Shape = { W: 340, gutter: 0, row: 36, above: true }; // a phone: drawn at about its real size, so 12.5px text is about 12px

type Props = {
  rows: TimelineRow[];
  items: TimelineItem[];
  from: number; // ms
  to: number;
  ticks: { at: number; label: string }[];
  label: string; // what the whole picture is, for a screen reader
  className?: string;
};

// Two drawings of the same thing: one for a wide frame, one for a narrow one (it's the frame's width that decides,
// not the screen's). Every dot here is also somewhere on the page as an ordinary link, so the dots can be pressed
// but aren't stops for the Tab key. A lone row with no name has no gutter: the frame's caption says what it is.
export default function DotTimeline(props: Props) {
  const bare = props.rows.length === 1 && !props.rows[0].label;
  return (
    <div className={`@container ${props.className ?? ""}`}>
      <Drawing {...props} shape={bare ? { ...WIDE, gutter: 0 } : WIDE} className="hidden @[40rem]:block" />
      <Drawing {...props} shape={NARROW} className="@[40rem]:hidden" />
    </div>
  );
}

function Drawing({ rows, items, from, to, ticks, label, className = "", shape }: Props & { shape: Shape }) {
  const { W, gutter: GUTTER, row: ROW, above } = shape;
  const span = Math.max(1, to - from);
  const x = (at: number) => GUTTER + 8 + (Math.min(1, Math.max(0, (at - from) / span)) * (W - GUTTER - 20));
  const height = rows.length * ROW + 30;
  const lane = (r: number) => r * ROW + (above ? ROW - 9 : ROW / 2 + 6);
  // Dots that would land on top of each other in a row step down and up a little, so each can be seen and pressed.
  const placed = rows.flatMap((row, r) => {
    const mine = items.filter((it) => it.row === row.key).sort((a, b) => a.at - b.at);
    let lastX = -Infinity;
    let run = 0;
    return mine.map((it) => {
      const px = x(it.at);
      run = px - lastX < R * 2 + 1 ? run + 1 : 0;
      lastX = px;
      const lift = run === 0 ? 0 : (run % 2 ? -1 : 1) * Math.ceil(run / 2) * 4.5;
      return { it, row, cx: px, cy: lane(r) + Math.max(-9, Math.min(9, lift)) };
    });
  });
  return (
    // (a picture, unless its dots are links: then a group, so they aren't hidden inside an image)
    <svg role={placed.some((p) => p.it.href) ? "group" : "img"} aria-label={label} viewBox={`0 0 ${W} ${height}`} className={`h-auto w-full ${className}`}>
      {rows.map((row, r) => {
        const y = lane(r);
        return (
          <g key={row.key}>
            <text x={0} y={above ? y - 13 : y + 3.5} className="font-mono" fontSize={above ? 12.5 : 11} fill={row.text ?? row.color}>
              {row.label}
            </text>
            <line x1={GUTTER} x2={W - 4} y1={y} y2={y} stroke="var(--color-rule)" strokeWidth="1" strokeDasharray="1 5" />
          </g>
        );
      })}
      <line x1={GUTTER} x2={W - 4} y1={height - 20} y2={height - 20} stroke="var(--color-rule-strong)" strokeWidth="1" />
      {ticks.map((tick, n) => (
        <g key={tick.at}>
          <line x1={x(tick.at)} x2={x(tick.at)} y1={height - 20} y2={height - 16} stroke="var(--color-rule-strong)" strokeWidth="1" />
          <text x={x(tick.at)} y={height - 4} textAnchor={above ? (n === 0 ? "start" : n === ticks.length - 1 ? "end" : "middle") : x(tick.at) > W - 28 ? "end" : x(tick.at) < 28 ? "start" : "middle"} className="font-mono" fontSize={above ? 12.5 : 11} fill="var(--color-muted)">
            {tick.label}
          </text>
        </g>
      ))}
      {placed.map(({ it, row, cx, cy }) => {
        const dot = (
          <>
            <circle cx={cx} cy={cy} r={11} fill="transparent" />
            <circle cx={cx} cy={cy} r={R} fill={row.color} />
            {it.ring && <circle cx={cx} cy={cy} r={R + 4} fill="none" stroke="var(--color-bright)" strokeWidth="1" />}
            <title>{it.title}</title>
          </>
        );
        return it.href ? (
          <Link key={it.id} href={it.href} tabIndex={-1} className="locus-dot-link">
            {dot}
          </Link>
        ) : (
          <g key={it.id}>{dot}</g>
        );
      })}
    </svg>
  );
}
