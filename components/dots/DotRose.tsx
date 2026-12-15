"use client";

import { useState } from "react";
import MathText from "@/components/MathText";
import { FIELDS, fieldMark } from "@/lib/fields";
import { useFieldColors } from "@/lib/fieldColors";

// A locus, drawn the way the word means it: every point that satisfies a rule. The same dots are a circle (r = 1),
// the rose that is the site's mark (r = cos 5θ), and eight petals, one for each field (r = |cos 4θ|). Choose a rule
// and each dot moves to where the new rule puts it (it simply is there, with reduced motion). SVG and CSS only.
const DOTS = 240;
const R = 96;

type Rule = { key: string; label: string; tex: string; says: string; at: (i: number) => { x: number; y: number; petal: number | null } };
const polar = (r: number, t: number) => ({ x: Math.round(r * Math.cos(t) * 100) / 100, y: Math.round(-r * Math.sin(t) * 100) / 100 });
export const ROSE_RULES: Rule[] = [
  {
    key: "circle",
    label: "r = 1",
    tex: "r = 1",
    says: "every point one step from the center. a circle.",
    at: (i) => ({ ...polar(R, (2 * Math.PI * i) / DOTS), petal: null }),
  },
  {
    key: "rose",
    label: "r = cos 5θ",
    tex: "r = \\cos 5\\theta",
    says: "the same points under another rule. the rose: the mark at the top of this page.",
    // (an odd rose is traced once as θ goes from 0 to π, so every dot has a place of its own; drawn the way the mark
    // is: lib/locusMark.ts)
    at: (i) => {
      const t = (Math.PI * i) / DOTS;
      return { ...polar(R * Math.cos(5 * t), t), petal: null };
    },
  },
  {
    key: "fields",
    label: "r = |cos 4θ|",
    tex: "r = |\\cos 4\\theta|",
    says: "and another. eight petals, one for each field.",
    at: (i) => {
      const t = (2 * Math.PI * i) / DOTS;
      // a petal is centered on each multiple of 45°; petal 0 points up, and they go round clockwise like the legend
      const petal = (((Math.round((Math.PI / 2 - t) / (Math.PI / 4)) % 8) + 8) % 8) as number;
      return { ...polar(R * Math.abs(Math.cos(4 * t)), t), petal };
    },
  },
];

export default function DotRose({ start = "rose", className = "" }: { start?: string; className?: string }) {
  useFieldColors(); // (the petals take someone's own field colors)
  const [key, setKey] = useState(start);
  const rule = ROSE_RULES.find((r) => r.key === key) ?? ROSE_RULES[1];
  return (
    <div className={className}>
      <svg role="img" aria-label={`A locus of ${DOTS} points: ${rule.label}. ${rule.says}`} viewBox="-110 -110 220 220" className="mx-auto block h-auto w-full max-w-[520px]">
        <line x1={-104} x2={104} y1={0} y2={0} stroke="var(--color-rule)" strokeWidth="0.5" />
        <line x1={0} x2={0} y1={-104} y2={104} stroke="var(--color-rule)" strokeWidth="0.5" />
        {Array.from({ length: DOTS }, (_, i) => {
          const p = rule.at(i);
          return (
            <circle
              key={i}
              r={1.5}
              fill={p.petal === null ? "var(--color-paper)" : fieldMark(FIELDS[p.petal])}
              className="transition-[transform,fill] duration-700 ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none"
              style={{ transform: `translate(${p.x}px, ${p.y}px)`, transitionDelay: `${(i % 60) * 4}ms` }}
            />
          );
        })}
      </svg>
      <div className="mt-2 border-t border-rule">
        <div role="group" aria-label="The rule" className="locus-filter">
        {ROSE_RULES.map((r) => (
          <button key={r.key} type="button" aria-label={r.label} aria-pressed={r.key === rule.key} onClick={() => setKey(r.key)}>
            <MathText inline text={`$${r.tex}$`} className="text-[15px]" />
          </button>
        ))}
        </div>
      </div>
      <p aria-live="polite" className="locus-copy mt-3 min-h-[3em]">
        {rule.says}
      </p>
    </div>
  );
}
