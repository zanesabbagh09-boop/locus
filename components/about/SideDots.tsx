"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { FIELDS } from "@/lib/fields";
import type { FieldPoint } from "@/lib/dots/fieldModel";

// Discover's band of dots (components/dots/Field.tsx), turned upright: one down each side of /about, faint, fading out
// toward the words. They move as
// Discover's do: the dust drifts, all of it leans toward the pointer, and what's near the pointer stirs. Here the dots are only a look: they stand for nothing, name nothing and can't be pressed.
// The page gives this its first place in a `relative` main; what's said on the page goes over it (z-10).
const Field = dynamic(() => import("@/components/dots/Field"), { ssr: false });

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 30);
const pointsOf = (side: number): FieldPoint[] =>
  Array.from({ length: 56 }, (_, i) => ({ id: `side-${side}-${i}`, title: "", field: FIELDS[(i * 5 + side * 3 + (i >> 3)) % FIELDS.length], when: T0 + i * 0.25 * DAY, small: i % 3 !== 0 }));

function Side({ side }: { side: 0 | 1 }) {
  const points = useMemo(() => pointsOf(side), [side]);
  // (drawn lying down, a band as wide as the screen is tall, and then stood up: its foot, where it fades, is turned inward)
  return (
    <div className={`absolute inset-y-0 w-[var(--side)] overflow-hidden ${side ? "right-0" : "left-0"}`}>
      <div className={`locus-cloud-field absolute! inset-auto! left-1/2! top-1/2! h-[var(--side)] w-[100svh] -translate-x-1/2 -translate-y-1/2 ${side ? "rotate-90" : "-rotate-90"}`}>
        <Field points={points} named={0} turned={side ? 90 : -90} label="" className="h-full" />
      </div>
    </div>
  );
}

export default function SideDots() {
  return (
    <div aria-hidden="true" data-side-dots className="pointer-events-none absolute inset-0 [--side:26px] sm:[--side:56px] xl:[--side:clamp(120px,12vw,260px)]">
      <div className="sticky top-0 h-[100svh] opacity-40 sm:opacity-60 in-data-[theme=white]:opacity-40">
        <Side side={0} />
        <Side side={1} />
      </div>
    </div>
  );
}
