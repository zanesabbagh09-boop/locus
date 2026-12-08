"use client";

import { useEffect, useMemo, useState } from "react";
import LocusMap, { type LocusOverlay, type LocusPose } from "@/components/LocusMap";
import { buildLocus, FORM, PLACES, THREAD, type V3 } from "@/lib/locus/build";
import { loadLocus, shareOf, type LocusData } from "@/lib/locus/data";

// The plant of everything, small: in the sidebar (with a ring where you are on the site), at the top of a
// profile (only that person's work: their own plant), behind the front page, on a field's page (that field's
// petal lit). It reads the same data as the big map (kept for a few minutes, so it's read once), draws its
// own shape with fewer points, and turns by itself. Nothing shows until it's ready, or if it can't be drawn.

const clock = () => Date.now();

// Where a page is on the plant: the thing itself if the page is a thing's (a paper, a person, a journal, a
// list), else the part of the plant that kind of page lives on.
function placeOf(path: string): V3 | null {
  if (path === "/") return [PLACES.heart[0], PLACES.heart[1] + 0.55, PLACES.heart[2]]; // discover: the flower
  if (path.startsWith("/book") || path.includes("/card/")) return PLACES.heart; // theorems: the heart
  if (path.startsWith("/problems")) return [0.85, PLACES.soil - 1.0, 0.35]; // the root tips
  if (path.startsWith("/journals") || path.startsWith("/gazette") || path.startsWith("/seminars")) return PLACES.stem((PLACES.soil + PLACES.top) / 2); // the stem
  if (path.startsWith("/lists")) return [PLACES.heart[0] + 0.5, PLACES.heart[1] + 0.9, PLACES.heart[2]];
  if (path.startsWith("/documents") || path.startsWith("/library") || path.startsWith("/create") || path.startsWith("/publish")) return PLACES.stem(PLACES.top - 0.1); // where "now" is: what's being written
  return null;
}

export default function MiniLocus({
  who,
  field,
  path,
  detail = 0.3,
  mode = "still",
  speed = 0.8,
  pose = null,
  className = "",
  onReady,
}: {
  who?: string; // only this person's work
  field?: string; // light this field, dim the rest
  path?: string | null; // the page you're on: a ring marks its place
  detail?: number;
  mode?: "still" | "embed";
  speed?: number;
  pose?: LocusPose | null;
  className?: string;
  onReady?: (things: number) => void; // how many things it holds (0: an empty plant)
}) {
  const [loaded, setLoaded] = useState<{ data: LocusData; at: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    // (after the page itself has had its turn)
    const start = window.setTimeout(
      () =>
        loadLocus()
          .then((data) => !cancelled && setLoaded({ data, at: clock() }))
          .catch(() => {}),
      mode === "still" ? 350 : 60,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(start);
    };
  }, [mode]);
  const model = useMemo(() => (loaded ? buildLocus(who ? shareOf(loaded.data, who) : loaded.data, loaded.at, { detail }) : null), [loaded, who, detail]);
  const things = model ? model.entities.filter((e) => e.kind !== "person").length : null;
  useEffect(() => {
    if (things !== null) onReady?.(things);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told once it's known
  }, [things]);
  const state = useMemo(() => {
    if (!model) return new Float32Array(0);
    const out = new Float32Array(model.count).fill(1);
    if (!field) return out;
    for (let i = 0; i < model.count; i++) {
      const kind = model.kindOf[i];
      if (kind === FORM) continue;
      const owner = model.entities[model.owner[i]];
      out[i] = owner?.field === field && kind !== THREAD ? 1.15 : 0.1;
    }
    return out;
  }, [model, field]);
  const overlay = useMemo<LocusOverlay | null>(() => {
    if (!model || !path) return null;
    const clean = path.replace(/\/+$/, "") || "/";
    const thing = model.entities.find((e) => e.href === clean || (e.kind === "person" && clean === `/u/${e.authorId}`));
    if (thing) return { here: thing.i };
    const at = placeOf(clean);
    return at ? { hereAt: at } : null;
  }, [model, path]);
  if (!model) return <div className={className} aria-hidden="true" />;
  return (
    <div className={`locus-fade-fast relative overflow-hidden ${className}`}>
      <LocusMap model={model} layout="plant" colors={model.base} state={state} now={1} turning speed={speed} labels={false} selected={null} focus={null} onPick={() => {}} overlay={overlay} pose={pose} mode={mode} />
    </div>
  );
}
