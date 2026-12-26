import { shortCount } from "@/lib/count";

// A number shown as dots: 10 upvotes are 10 dots, in rows of ten. Past `max` (60) it's a numeral, because nobody
// counts that many (and past ten thousand a short one: 31k). Zero is one empty ring. The number is always there in words for a screen reader.
export default function DotCount({
  n,
  label,
  color = "var(--color-bright)",
  max = 60,
  cols = 10,
  dot = 6,
  gap = 4,
  ring = false,
  className = "",
}: {
  n: number;
  label: string; // what's counted, singular: "upvote"
  color?: string;
  max?: number;
  cols?: number;
  dot?: number; // a dot's width, px
  gap?: number;
  ring?: boolean; // rings, not dots: things not finished yet (drafts)
  className?: string;
}) {
  const count = Math.max(0, Math.round(n));
  const said = `${count.toLocaleString()} ${label}${count === 1 ? "" : "s"}`;
  if (count > max)
    return (
      <span role="img" aria-label={said} className={`font-mono text-[clamp(28px,1rem+1.4vw,40px)] leading-none tabular-nums text-paper ${className}`}>
        {shortCount(count)}
      </span>
    );
  const step = dot + gap;
  const shown = Math.max(1, count);
  const wide = Math.min(cols, shown) * step - gap;
  const tall = Math.ceil(shown / cols) * step - gap;
  return (
    <svg role="img" aria-label={said} width={wide} height={tall} viewBox={`0 0 ${wide} ${tall}`} className={`block ${className}`}>
      {count === 0 ? (
        <circle cx={dot / 2} cy={dot / 2} r={dot / 2 - 0.75} fill="none" stroke="var(--color-muted)" strokeWidth="1" />
      ) : (
        Array.from({ length: count }, (_, i) => <circle key={i} cx={(i % cols) * step + dot / 2} cy={Math.floor(i / cols) * step + dot / 2} r={ring ? dot / 2 - 0.6 : dot / 2} fill={ring ? "none" : color} stroke={ring ? color : undefined} strokeWidth={ring ? 1.2 : undefined} />)
      )}
    </svg>
  );
}
