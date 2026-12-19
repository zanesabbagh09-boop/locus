"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import LocusMap, { type LocusHandle } from "@/components/LocusMap";
import { buildGrove, DEMO_ID, demoPerson, type Grove } from "@/lib/locus/grove";
import type { LocusData } from "@/lib/locus/data";
import { sceneOf, type Scene } from "@/lib/locus/scene";
import { seedOf } from "@/lib/profile/crest";
import { useFieldColors } from "@/lib/fieldColors";
import { inputAt, MOST, type Knobs } from "./growInput";

// The about page's locus, drawn (components/about/Grow.tsx holds the controls and the readout): one made-up person
// with 250 papers, made in memory and never read from or written to the database, shown as they were after their
// first `papers`, with the world the knobs grow round it. The real renderer: the plant (lib/locus/grove.ts), the
// world (lib/locus/scene.ts), drawn by components/LocusMap.tsx.
//
// A scene takes a tenth of a second or so to build, so it isn't built on every move of the scrubber: moves made while
// one is being built are skipped, and only the newest is built next. Plants are kept for the last few
// counts, so moving only a knob builds just the world. When the plant goes up a level, it flares.

const AT = Date.UTC(2026, 10, 30, 12); // the sample's "now": fixed, so it's the same person on every visit
const DAY = 86_400_000;
const NO_EXTRAS = { followers: 0, streak: 0, days: [] };
const KEEP = 12; // plants kept

type Shown = { scene: Scene; grove: Grove | null; papers: number };

export default function GrowScene({ papers, knobs, onShown }: { papers: number; knobs: Knobs; onShown?: (papers: number) => void }) {
  const hues = useFieldColors();
  const [phone] = useState(() => window.innerWidth < 720);
  const [shown, setShown] = useState<Shown | null>(null);
  const map = useRef<LocusHandle>(null);

  // Their 250 papers, oldest first, and the site round them.
  const all = useMemo(() => demoPerson(MOST, AT), []);
  const theirs = useMemo(() => all.papers.filter((p) => p.authorId === DEMO_ID).sort((a, b) => a.publishedAt - b.publishedAt), [all]);

  // The person after their first `n` papers: theirs up to then, and everything else as it was by a few days after.
  const plants = useRef<{ hues: number; kept: Map<number, { grove: Grove | null; data: LocusData; at: number }> }>({ hues, kept: new Map() });

  // Build the newest request: a build runs whole, and a request made before it starts replaces the one waiting.
  useEffect(() => {
    const seed = seedOf(DEMO_ID);
    const make = (n: number, k: Knobs): Shown => {
      if (plants.current.hues !== hues) plants.current = { hues, kept: new Map() }; // (new field colors: new plants)
      const cache = plants.current.kept;
      let kept = cache.get(n);
      if (!kept) {
        const at = n ? theirs[n - 1].publishedAt + 5 * DAY : theirs[0].publishedAt - DAY;
        const mine = new Set(theirs.slice(0, n).map((p) => p.id));
        const data: LocusData = {
          ...all,
          papers: all.papers.filter((p) => (p.authorId === DEMO_ID ? mine.has(p.id) : p.publishedAt <= at)),
          ideas: all.ideas.filter((i) => i.createdAt <= at),
          reports: all.reports.filter((r) => r.createdAt <= at),
          notes: all.notes.filter((x) => x.createdAt <= at),
          sittings: [],
        };
        const grove = n ? buildGrove({ data, who: DEMO_ID, now: at, streak: 5, mood: "none", phone }) : null;
        kept = { grove, data, at };
        cache.set(n, kept);
        if (cache.size > KEEP) cache.delete(cache.keys().next().value as number);
      }
      const scene = sceneOf({ data: kept.data, who: DEMO_ID, grove: kept.grove, extras: NO_EXTRAS, now: kept.at, seed, phone, stage: inputAt(n, k) });
      return { scene, grove: kept.grove, papers: n };
    };
    const n = Math.max(0, Math.min(MOST, Math.floor(papers)));
    const timer = window.setTimeout(() => setShown(make(n, knobs)), 0);
    return () => window.clearTimeout(timer);
  }, [papers, knobs, all, theirs, phone, hues]);

  // A new level: the plant flares (once it's drawn), and the page hears what's on screen.
  const level = shown?.grove?.standing.rung.level ?? 0;
  const was = useRef(0);
  useEffect(() => {
    if (!shown) return;
    onShown?.(shown.papers);
    const up = level > was.current && was.current > 0;
    was.current = level;
    if (!up) return;
    const go = window.setTimeout(() => map.current?.flare?.(), 60);
    return () => window.clearTimeout(go);
  }, [shown, level, onShown]);

  const model = shown?.scene.model ?? null;
  const state = useMemo(() => new Float32Array(model?.count ?? 0).fill(1), [model]);
  if (!shown || !model) return null;
  return (
    <LocusMap
      ref={map}
      model={model}
      layout="plant"
      home={shown.scene.home}
      colors={model.base}
      state={state}
      now={1}
      turning={false}
      speed={0.7}
      labels={false}
      selected={null}
      focus={null}
      onPick={() => {}}
      mode="embed" dark
      label={`a sample locus at ${shown.papers} ${shown.papers === 1 ? "paper" : "papers"}`}
    />
  );
}
