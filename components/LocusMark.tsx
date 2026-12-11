import { MARK_PATH, MARK_VIEWBOX, markWeight } from "@/lib/locusMark";

// The locus mark: the rose r = cos 5θ around a centre dot (lib/locusMark.ts). Takes its color from the text
// around it (e.g. className="text-accent"), so it follows day and night. Under 40px it switches by itself to
// the heavier small version, which holds together down to 16px.
export default function LocusMark({ size = 36, className = "", label = "locus" }: { size?: number; className?: string; label?: string | null }) {
  const w = markWeight(size);
  return (
    <svg
      width={size}
      height={size}
      viewBox={MARK_VIEWBOX}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label ?? undefined}
      aria-hidden={label ? undefined : true}
    >
      <path d={MARK_PATH} fill="none" stroke="currentColor" strokeWidth={w.stroke} strokeLinejoin="round" strokeLinecap="round" />
      <circle r={w.dot} fill="currentColor" />
    </svg>
  );
}
