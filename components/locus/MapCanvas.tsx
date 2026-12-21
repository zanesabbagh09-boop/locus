"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { useRouter } from "next/navigation";
import katex from "katex";
import "katex/dist/katex.min.css";
import LocusMap, { type LocusHandle, type MapView } from "@/components/LocusMap";
import { fieldHex } from "@/lib/fields";
import { useFieldColors } from "@/lib/fieldColors";
import { FIELD_NAMES } from "@/lib/locus/map/classify";
import type { MapResult } from "@/lib/locus/map";
import type { V3 } from "@/lib/locus/model";

// A map of what someone writes, drawn (components/LocusMap.tsx, its map mode): light on black in both themes, in
// their field colors (their own, if they chose some in \settings). Pointing at a paper names it with its date; a
// click opens it (a double click flies there instead); a tap names it, a second tap opens it. Topics are named on
// leader lines; a math topic's name is its equation, typeset.
export type MapCanvasHandle = { flyTo: (at: V3, r: number) => void; home: () => void; poster: LocusHandle["poster"] };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export default function MapCanvas({ map, label, quiet = false, onMoved, ref }: { map: MapResult; label: string; quiet?: boolean; onMoved?: () => void; ref?: Ref<MapCanvasHandle> }) {
  const router = useRouter();
  const inner = useRef<LocusHandle>(null);
  const hues = useFieldColors();
  // each point in its field's color, toward white by its tone
  const colors = useMemo(() => {
    const palette = FIELD_NAMES.map((f) => rgb(fieldHex(f)));
    const out = new Float32Array(map.model.count * 3);
    for (let i = 0; i < map.model.count; i++) {
      const c = palette[map.fieldOf[i]] ?? palette[7];
      const t = map.tone[i];
      out[i * 3] = c[0] + (1 - c[0]) * t;
      out[i * 3 + 1] = c[1] + (1 - c[1]) * t;
      out[i * 3 + 2] = c[2] + (1 - c[2]) * t;
    }
    return out;
  }, [map, hues]); // eslint-disable-line react-hooks/exhaustive-deps -- (hues: someone's colors changed; fieldHex reads them)
  const state = useMemo(() => new Float32Array(map.model.count).fill(1), [map]);

  // a paper pressed: open it, unless a double click (a fly) follows; a tap on a touch screen names it, the next opens it
  const pending = useRef(0);
  const named = useRef<{ href: string; at: number } | null>(null);
  useEffect(() => () => window.clearTimeout(pending.current), []);
  const view: MapView = useMemo(() => {
    const ghosts = map.topics.map((t) => {
      const at: V3 = [t.at[0], t.at[1] + t.r * 1.02, t.at[2]];
      if (!t.tex) return { at, text: t.name };
      let html: string | undefined;
      try {
        html = `${katex.renderToString(t.tex, { throwOnError: false, trust: false, output: "html", maxSize: 4, maxExpand: 50 })}`;
      } catch {
        html = undefined;
      }
      return { at, text: t.tex.length > 40 ? `${t.tex.slice(0, 39)}…` : t.tex, html };
    });
    return {
      home: map.home,
      bounds: map.bounds,
      spots: map.spots.map((s) => ({ group: s.group, at: s.at, r: s.r, text: s.text })),
      ghosts,
      onMove: () => {
        window.clearTimeout(pending.current);
        onMoved?.();
      },
      onSpot: (spot) => {
        const coarse = window.matchMedia("(pointer: coarse)").matches;
        const was = named.current;
        if (!spot) {
          window.clearTimeout(pending.current); // (a second click on it: a double click, so it isn't opened)
          // a second tap on what was named opens it
          if (coarse && was && performance.now() - was.at < 6000) router.push(was.href);
          named.current = null;
          return;
        }
        const href = map.spots.find((s) => s.group === spot.group)?.href ?? null;
        named.current = href ? { href, at: performance.now() } : null;
        if (!href || coarse) return;
        window.clearTimeout(pending.current);
        pending.current = window.setTimeout(() => router.push(href), 280);
      },
    };
  }, [map, router, onMoved]);

  useImperativeHandle(ref, () => ({
    flyTo: (at, r) => inner.current?.flyTo?.(at, r),
    home: () => inner.current?.home?.(),
    poster: (w, h) => inner.current?.poster(w, h) ?? null,
  }));

  return <LocusMap ref={inner} mode="map" quiet={quiet} view={view} model={map.model} layout="home" colors={colors} state={state} now={1} turning={false} speed={0.7} labels={false} selected={null} focus={null} onPick={() => {}} label={label} />;
}
