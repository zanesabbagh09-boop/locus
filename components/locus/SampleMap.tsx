"use client";

import { useEffect, useRef, useState } from "react";

// /about's sample map: a still picture of a made-up person's map (eight papers, a field each), drawn once on a plain
// 2D canvas when it scrolls near (the page keeps one live canvas: its rose). The reader and the drawing come with it.
export default function SampleMap() {
  const holder = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const at = holder.current;
    if (!at) return;
    let gone = false;
    const draw = async () => {
      const [{ buildMap }, { demoWriting }, { drawMapPicture }] = await Promise.all([import("@/lib/locus/map"), import("@/lib/locus/map/fixtures"), import("@/components/locus/mapPicture")]);
      await document.fonts?.ready;
      if (gone || !picture.current) return;
      const box = at.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const map = buildMap(demoWriting("mixed")!, "public", { phone: box.width < 500 });
      drawMapPicture(picture.current, map, { width: Math.round(box.width * dpr), height: Math.round(box.height * dpr) });
      setDrawn(true);
    };
    const seen = new IntersectionObserver(
      (all) => {
        if (all.some((e) => e.isIntersecting)) {
          seen.disconnect();
          void draw();
        }
      },
      { rootMargin: "400px" },
    );
    seen.observe(at);
    return () => {
      gone = true;
      seen.disconnect();
    };
  }, []);
  return (
    <div ref={holder} className="relative aspect-[4/3] w-full bg-black">
      <canvas
        ref={picture}
        role="img"
        aria-label="A sample map: eight topics, one in each field, each drawn as its field draws things: a factor plot, field lines, a network, crossing curves, a helix, an argument tree, a plotted equation, a lattice"
        className={`h-full w-full transition-opacity duration-500 ${drawn ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
