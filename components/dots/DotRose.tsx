"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import MathText from "@/components/MathText";
import LocusMap from "@/components/LocusMap";
import { useFieldColors } from "@/lib/fieldColors";
import { useTheme } from "@/lib/useTheme";
import { buildRose, ROSE_DIST, ROSE_STARS } from "@/lib/dots/roseModel";

// A locus, drawn the way the word means it: every point that satisfies a rule. The same points are a circle (r = 1),
// the rose that is the site's mark (r = cos 5θ), and eight petals, one for each field (r = |cos 4θ|). A dense cloud of
// light, as the old \locus plant's flower was and as Discover's cloud is: 240 bright points in the eight field colors,
// thousands of fine ones along the curve, a faint haze; it drifts, and leans toward the pointer (components/LocusMap.tsx,
// mode "field"). Choose a rule and every point travels to where the new rule puts it. Reduced motion: a still frame,
// and the change of rule simply is. A phone draws half the points. It is /about's one live canvas.
const DOTS = ROSE_STARS;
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

const LAYOUT = { circle: "circle", rose: "home", fields: "petals" } as const;
const still = () => () => {};
const HOME = { target: [0, 0, 0] as [number, number, number], dist: ROSE_DIST, pitch: 0 };

export default function DotRose({ start = "rose", className = "" }: { start?: string; className?: string }) {
  const hues = useFieldColors(); // (the points take someone's own field colors)
  const day = useTheme() === "white";
  const [key, setKey] = useState(start);
  const phone = useSyncExternalStore(still, () => window.innerWidth < 720, () => null); // (null on the server: drawn once in the browser)
  const rose = useMemo(() => (phone === null ? null : buildRose({ phone, day })), [phone, day, hues]); // eslint-disable-line react-hooks/exhaustive-deps -- (hues: rebuilt in someone's own colors)
  const state = useMemo(() => (rose ? new Float32Array(rose.model.count).fill(1) : null), [rose]);
  const rule = ROSE_RULES.find((r) => r.key === key) ?? ROSE_RULES[1];
  return (
    <div className={className}>
      <div className="relative mx-auto aspect-square w-full max-w-[520px]">
        {rose && state && (
          <LocusMap
            mode="field"
            model={rose.model}
            layout={LAYOUT[rule.key as keyof typeof LAYOUT] ?? "home"}
            shapes={rose.shapes}
            home={HOME}
            colors={rose.model.base}
            state={state}
            now={1}
            turning={false}
            speed={0}
            labels={false}
            selected={null}
            focus={null}
            onPick={() => {}}
            label={`A locus of ${DOTS} points, and the dust along them: ${rule.label}. ${rule.says}`}
          />
        )}
      </div>
      <div className="mt-2 border-t border-rule">
        <div role="group" aria-label="The rule" className="locus-filter">
          {ROSE_RULES.map((r) => (
            <button key={r.key} type="button" aria-pressed={r.key === rule.key} onClick={() => setKey(r.key)}>
              <span className="sr-only">{r.label}</span>
              <span aria-hidden="true">
                <MathText inline text={`$${r.tex}$`} className="text-[15px]" />
              </span>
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
