"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import MapCanvas, { type MapCanvasHandle } from "@/components/locus/MapCanvas";
import { buildMap, type Writing } from "@/lib/locus/map";
import { readWriting } from "@/lib/locus/mapData";

// Someone's map of what they write, small, on their profile: their published papers and ideas only (never a draft,
// even on your own profile: it's the page other people see). It's in the page: a scroll scrolls the page (ctrl or ⌘
// and a scroll, or a pinch, zooms); \locus?who= is the whole of it. demo (development): a made-up person's n papers.
export default function MapPanel({ who, name, demo }: { who: string; name: string; demo: number }) {
  const [writing, setWriting] = useState<Writing | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [phone, setPhone] = useState(false);
  const canvas = useRef<MapCanvasHandle>(null);
  useEffect(() => {
    let gone = false;
    const load = demo > 0 && process.env.NODE_ENV !== "production" ? import("@/lib/locus/map/fixtures").then(({ demoWriting }) => demoWriting(String(demo))!) : readWriting(who, false);
    load
      .then((w) => {
        if (gone) return;
        setPhone(window.innerWidth < 720);
        setWriting(w);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [who, demo, attempt]);
  const map = useMemo(() => (writing ? buildMap(writing, "public", { phone }) : null), [writing, phone]);
  const whose = name ? `${name}'s` : "their";
  const ranked = map ? [...map.topics].sort((a, b) => b.weight - a.weight).slice(0, 4) : [];

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="locus-eyebrow">{whose} map</h2>
        {map && map.topics.length > 0 && (
          <p className="locus-meta text-soft">
            % {map.counts.topics} topic{map.counts.topics === 1 ? "" : "s"}: {ranked.map((t) => t.name).join(", ")}
            {map.topics.length > ranked.length ? ", …" : ""}
          </p>
        )}
      </div>
      {/* (light on black in both themes, as every map is: its words in the night's colors) */}
      <div className="locus-night relative mt-4 h-[clamp(300px,52vw,520px)] overflow-hidden border border-rule bg-black">
        {map && map.topics.length > 0 ? (
          <MapCanvas ref={canvas} map={map} quiet label={`${whose} map: ${map.topics.map((t) => t.name).join("; ")}`} />
        ) : (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            {failed ? (
              <LoadError what="the map" onRetry={() => (setFailed(false), setAttempt((n) => n + 1))} className="max-w-md" />
            ) : !map ? (
              <Waiting>% reading it…</Waiting>
            ) : (
              <p className="locus-meta text-muted">% nothing to map yet.</p>
            )}
          </div>
        )}
        {map && map.topics.length > 0 && (
          <div className="absolute bottom-2 left-3 flex gap-5 font-mono text-[12px]">{/* (each a line tall enough to tap) */}
            <button type="button" onClick={() => canvas.current?.home()} className="inline-flex min-h-6 items-center text-soft underline-offset-4 hover:text-paper hover:underline">
              \home
            </button>
            <Link href={`/locus?who=${encodeURIComponent(who)}`} className="inline-flex min-h-6 items-center text-soft underline-offset-4 hover:text-paper hover:underline">
              \locus, the whole of it
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
