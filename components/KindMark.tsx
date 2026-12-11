import type { TemplateKind } from "@/lib/templates";

// A template's kind, as a shape in its color (--color-kind-*): papers a filled square, coursework a filled
// triangle. It sits beside the kind's name, so neither the color nor the shape has to carry it alone.
export const KIND_COLOR: Record<TemplateKind, string> = { papers: "var(--color-kind-papers)", coursework: "var(--color-kind-coursework)" };

export default function KindMark({ kind, size = 9, className = "" }: { kind: TemplateKind; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" className={`inline-block shrink-0 ${className}`} style={{ color: KIND_COLOR[kind] }}>
      {kind === "papers" ? <rect x="0.5" y="0.5" width="9" height="9" fill="currentColor" /> : <path d="M5 0.4 9.6 9.4H0.4Z" fill="currentColor" />}
    </svg>
  );
}
