import Link from "next/link";

// A dot timeline: a row for each category, time left to right, one dot for each thing. Thin lines and dots only.
// A dot with an `href` is a link (it can be reached and opened from the keyboard, and says what it is).
export type TimelineRow = { key: string; label: string; color: string; text?: string }; // color: the dots; text: the label, if it needs a deeper version
export type TimelineItem = { id: string; row: string; at: number; title: string; href?: string };

const R = 3.4;
type Shape = { W: number; gutter: number; row: number; above: boolean }; // above: a row's name sits over its line (no gutter)
const WIDE: Shape = { W: 720, gutter: 132, row: 24, above: false };
const NARROW: Shape = { W: 340, gutter: 0, row: 36, above: true }; // a phone: drawn at about its real size, so 10.5px text is 10.5px

type Props = {
  rows: TimelineRow[];
  items: TimelineItem[];
  from: number; // ms
  to: number;
  ticks: { at: number; label: string }[];
  label: string; // what the whole picture is, for a screen reader
  className?: string;
};

// Two drawings of the same thing: one for a wide frame, one for a phone. Every dot here is also somewhere on the
// page as an ordinary link, so the dots can be pressed but aren't stops for the Tab key.
export default function DotTimeline(props: Props) {
  return (
    <>
      <Drawing {...props} shape={WIDE} className={`hidden sm:block ${props.className ?? ""}`} />
      <Drawing {...props} shape={NARROW} className={`sm:hidden ${props.className ?? ""}`} />
    </>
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
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${height}`} className={`h-auto w-full ${className}`}>
      {rows.map((row, r) => {
        const y = lane(r);
        return (
          <g key={row.key}>
            <text x={0} y={above ? y - 13 : y + 3.5} className="font-mono" fontSize={above ? 11.5 : 10.5} fill={row.text ?? row.color}>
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
          <text x={x(tick.at)} y={height - 4} textAnchor={above ? (n === 0 ? "start" : n === ticks.length - 1 ? "end" : "middle") : "middle"} className="font-mono" fontSize={above ? 11.5 : 10.5} fill="var(--color-muted)">
            {tick.label}
          </text>
        </g>
      ))}
      {placed.map(({ it, row, cx, cy }) => {
        const dot = (
          <>
            <circle cx={cx} cy={cy} r={11} fill="transparent" />
            <circle cx={cx} cy={cy} r={R} fill={row.color} />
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
