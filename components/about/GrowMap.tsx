"use client";

import { useMemo, useState } from "react";
import LocusMap from "@/components/LocusMap";
import { buildLocus, colorize, FORM, THREAD } from "@/lib/locus/build";
import type { Form, FormContext } from "@/lib/locus/forms";
import { useForms } from "@/lib/locus/useForms";
import type { LocusSample } from "@/lib/locus/demo";
import { useFieldColors } from "@/lib/fieldColors";
import { fieldColor } from "@/lib/fields";

// The about page's sample, drawn by the map of everything itself (components/LocusMap.tsx, built by lib/locus/build.ts
// as on \locus), in whichever form is asked for (lib/locus/forms.ts: the model's own four at once, the other eight
// loaded when they're first picked, the points travelling from one to the next). Only what had been made by
// `sample.until` is lit. Embedded, so a plain scroll still scrolls the page; drag turns it, a pinch zooms, and pressing
// a point names it here, lit with what it's joined to, as on \locus.
// The words on the map (fields with their counts, the parts of the plant) are the whole sample's, so they show once
// it has all grown.

const date = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();

export default function GrowMap({ sample, form }: { sample: LocusSample; form: Form }) {
  const hues = useFieldColors(); // someone's own field colors: built again in them
  const [detail] = useState(() => (typeof window !== "undefined" && window.innerWidth < 720 ? 0.55 : 1)); // (a phone draws the plant's shape with fewer points, as on \locus)
  const { data, at, until } = sample;
  const model = useMemo(() => buildLocus(data, at, { detail }), [data, at, detail, hues]); // eslint-disable-line react-hooks/exhaustive-deps
  const colors = useMemo(() => colorize(model, "field"), [model]);
  const ctx = useMemo<FormContext>(() => ({ data, site: null, mine: false }), [data]);
  const { layout, shapes } = useForms(model, ctx, form);
  const [picked, setPicked] = useState<number | null>(null);
  const now = Math.min(1, Math.max(0, (until - model.span[0]) / Math.max(1, model.span[1] - model.span[0])));
  const thing = picked !== null && model.entities[picked] && model.entities[picked].date <= until ? model.entities[picked] : null; // (scrubbed back to before it: let go)
  const shown = thing ? thing.i : null;

  // What's picked and what it's joined to at full light, the rest stepped back (the same sums as \locus).
  const state = useMemo(() => {
    const out = new Float32Array(model.count).fill(1);
    if (shown === null) return out;
    const lit = new Set([shown, ...model.entities[shown].links]);
    for (let i = 0; i < model.count; i++) {
      const kind = model.kindOf[i];
      const [a, b] = [model.entities[model.owner[i]], model.entities[model.owner2[i]]];
      const hit = kind === THREAD ? !!a && !!b && lit.has(a.i) && lit.has(b.i) : !!a && lit.has(a.i);
      out[i] = kind === FORM ? 0.55 : hit ? 1.25 : 0.13;
    }
    return out;
  }, [model, shown]);

  return (
    <>
      <LocusMap model={model} layout={layout} shapes={shapes} colors={colors} state={state} now={now} turning speed={1} labels={now >= 1} selected={shown} focus={null} onPick={setPicked} mode="embed" />
      {thing && (
        <aside aria-label="What's picked" className="absolute left-3 right-3 top-3 border border-rule bg-ink px-4 py-3 sm:left-auto sm:w-[300px]">
          <p className="flex items-center justify-between gap-3 font-mono text-[11px] text-muted">
            <span>
              {thing.kind}
              {thing.field && <span style={{ color: fieldColor(thing.field) }}>, {thing.field.toLowerCase()}</span>}
            </span>
            <button type="button" onClick={() => setPicked(null)} aria-label="Let go of it" className="px-1 text-[13px] text-muted hover:text-paper">
              ✕
            </button>
          </p>
          <p className="mt-1.5 line-clamp-3 text-[16px] leading-snug text-paper">{thing.title.replace(/\$+/g, "")}</p>
          <p className="mt-1 font-mono text-[11.5px] text-soft">
            {thing.sub}, {date(thing.date)}
          </p>
        </aside>
      )}
    </>
  );
}
