import type { CSSProperties } from "react";
import { MARK_PATH, MARK_VIEWBOX, markWeight } from "@/lib/locusMark";

// The loader: the locus mark drawing itself (the rose r = cos 5θ from lib/locusMark.ts, the same path as the logo).
// The line is drawn along θ, petal to petal, then erased from its start so the tail chases it; a dot rides the
// moving end like a pen on a polar plot (.locus-rose in app/globals.css). In the text color, so it works in day and
// night and inside buttons. It shows only after 300ms, so a quick load doesn't flash; with reduced motion it's the
// still logo, slowly pulsing.
//   page: 48px, centered in its own block with room around it (pad={false} to place it yourself)
//   inline: 16px, on the text baseline (a button, a count, a line of text)
// label: what a screen reader hears ("loading"); null when words beside it already say what's happening.
const PEN = { offsetPath: `path("${MARK_PATH}")` } as CSSProperties;

export default function Rose({ size = "inline", label = "loading", className = "", pad = true }: { size?: "inline" | "page"; label?: string | null; className?: string; pad?: boolean }) {
  const px = size === "page" ? 48 : 16;
  const w = markWeight(px);
  const svg = (
    <svg width={px} height={px} viewBox={MARK_VIEWBOX} aria-hidden="true" className="locus-rose-mark overflow-visible">
      <path className="locus-rose-ink" pathLength={1} d={MARK_PATH} fill="none" stroke="currentColor" strokeWidth={w.stroke} strokeLinejoin="round" strokeLinecap="round" />
      <circle r={w.dot} fill="currentColor" />
      <circle className="locus-rose-pen" r={w.dot * 1.15} fill="currentColor" style={PEN} />
    </svg>
  );
  const a11y = label ? { role: "status" as const, "aria-label": label } : { "aria-hidden": true as const };
  return size === "page" ? (
    <div {...a11y} className={`locus-rose flex justify-center ${pad ? "py-16" : ""} ${className}`}>
      {svg}
    </div>
  ) : (
    <span {...a11y} className={`locus-rose inline-block shrink-0 align-[-0.2em] leading-none ${className}`}>
      {svg}
    </span>
  );
}
