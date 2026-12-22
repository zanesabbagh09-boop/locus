"use client";

import { useEffect, useRef, useState } from "react";

// /about's sample: a still picture of a made-up writer's world, drawn once on a plain canvas when it scrolls near (the
// page keeps one live canvas: its rose). The reader, the sculptures and the drawing only come with it.
export default function SampleWorld() {
  const holder = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState<boolean | null>(null); // (null: not yet; false: this browser can't)
  useEffect(() => {
    const at = holder.current;
    if (!at) return;
    let gone = false;
    const draw = async () => {
      const [{ buildWorld }, { demoWriting }, { drawWorldPicture }] = await Promise.all([import("@/lib/locus/map"), import("@/lib/locus/map/fixtures"), import("@/components/locus/worldPicture")]);
      if (gone || !picture.current) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [at.clientWidth, at.clientHeight];
      const small = w < 480; // (a phone: fewer subjects, so each still has room)
      const world = buildWorld(demoWriting(small ? "5" : "8")!, "public", { wide: w / h });
      const done = await drawWorldPicture(picture.current, world, { width: Math.round(w * dpr), height: Math.round(h * dpr), name: "you", px: (small ? 8.5 : 10) * dpr, budget: 260_000 });
      if (!gone) setDrawn(done);
    };
    const near = new IntersectionObserver(
      (all) => {
        if (!all.some((e) => e.isIntersecting)) return;
        near.disconnect();
        draw().catch(() => !gone && setDrawn(false));
      },
      { rootMargin: "400px" },
    );
    near.observe(at);
    return () => {
      gone = true;
      near.disconnect();
    };
  }, []);
  return (
    <div ref={holder} className="relative aspect-[4/3] w-full bg-black">
      <canvas ref={picture} role="img" aria-label="A sample world, made up for this page: a writer at the center, and lines of light running out to their subjects, each a sculpture made of dots: a brain for psychometrics, an atom for physics, a double helix for genetics." className={`h-full w-full transition-opacity duration-700 motion-reduce:transition-none ${drawn ? "opacity-100" : "opacity-0"}`} />
      {drawn === false && <p className="locus-meta absolute inset-0 grid place-items-center px-6 text-center text-soft">% this browser can&rsquo;t draw it (it needs WebGL).</p>}
    </div>
  );
}
