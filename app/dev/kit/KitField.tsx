"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { FIELDS } from "@/lib/fields";
import type { FieldPoint } from "@/components/dots/Field";

const Field = dynamic(() => import("@/components/dots/Field"), { ssr: false });

function sample(): FieldPoint[] {
  let seed = 7;
  const r = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const start = Date.UTC(2026, 5, 1);
  return Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, title: `sample paper ${i + 1}`, field: FIELDS[Math.floor(r() * r() * FIELDS.length)], when: start + r() * 190 * 86_400_000, weight: Math.floor(r() * r() * 30), small: r() < 0.2 }));
}
const POINTS = sample();

// The kit page's cloud: 60 made-up things, to try the two arrangements, a field, and pointing.
export default function KitField() {
  const [arrange, setArrange] = useState<"time" | "ranked">("time");
  const [focus, setFocus] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  return (
    <div>
      <div className="relative h-[420px] border border-rule-strong">
        <span className="locus-frame-cap locus-eyebrow">field · 60 things (sample) · {hot ?? "point at a dot"}</span>
        <Field points={POINTS} arrange={arrange} focus={focus} onHot={setHot} label="A sample cloud of sixty made-up papers" className="h-full" />
      </div>
      <div className="locus-filter border-b border-rule">
        {(["time", "ranked"] as const).map((a) => (
          <button key={a} type="button" aria-pressed={arrange === a} onClick={() => setArrange(a)}>
            {a}
          </button>
        ))}
        <button type="button" aria-pressed={focus === null} onClick={() => setFocus(null)} className="ml-6">
          all
        </button>
        {FIELDS.map((f) => (
          <button key={f} type="button" aria-pressed={focus === f} onClick={() => setFocus(f)}>
            {f.toLowerCase()}
          </button>
        ))}
      </div>
    </div>
  );
}
