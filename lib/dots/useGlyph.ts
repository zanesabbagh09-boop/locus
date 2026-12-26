"use client";

import { useEffect, useState } from "react";
import type { Glyph } from "@/lib/dots/glyph";

// A paper's glyph, read from its LaTeX on the server (/api/glyph/<id>) and kept for the visit: a feed row asks once
// it comes near the window, the paper's own page asks at once. null until it's here, or if it can't be had (the
// caller then draws what it already knows: lib/dots/glyph.ts, glyphOfSummary).
const glyphs = new Map<string, Glyph>();

export function useGlyph(id: string, updatedAt: number, wanted = true): Glyph | null {
  const key = `${id}:${updatedAt}`;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!wanted || glyphs.has(key) || !/^[0-9a-f-]{36}$/i.test(id)) return;
    let cancelled = false;
    fetch(`/api/glyph/${id}?v=${updatedAt}`)
      .then((res) => (res.ok ? (res.json() as Promise<Glyph>) : null))
      .then((glyph) => {
        if (!glyph?.rows) return;
        glyphs.set(key, glyph);
        if (!cancelled) setTick((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wanted, key, id, updatedAt]);
  return glyphs.get(key) ?? null;
}
