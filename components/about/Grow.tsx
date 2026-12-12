"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Rose from "@/components/Rose";
import { useCalm } from "@/components/about/Player";
import type { LocusData } from "@/lib/locus/data";
import type { LocusSample } from "@/lib/locus/demo";
import { rungOf } from "@/lib/locus/levels";

// The about page's locus, growing: a made-up locus of 100 papers (lib/locus/demo.ts: sampleLocus, the same every
// visit, made in the browser; nothing is read from the database), shown in every view \locus has, by the views
// themselves. Its papers come in date order, each in its field's color, and the timelapse holds its place as you
// switch views. It plays once, about ten seconds, the first time it's on screen; anyone who prefers less motion gets
// the whole 100 at once, and the scrubber still works.
//
// This file is all the page loads up front. The sample and each view's code (the map, the garden, the river) load when
// the viewer is near the screen, and a view only when it's chosen.

const PAPERS = 100;
const AT = Date.UTC(2026, 10, 30, 12); // the sample's "now": fixed, so it's the same plant every visit
const PLAY_FOR = 10_000; // ms, from no papers to all of them

type View = "plant" | "fields" | "time" | "people" | "garden" | "river" | "person";
const VIEWS: { key: View; label: string }[] = [
  { key: "plant", label: "the plant" },
  { key: "fields", label: "by field" },
  { key: "time", label: "by time" },
  { key: "people", label: "by person" },
  { key: "garden", label: "the garden" },
  { key: "river", label: "the river" },
  { key: "person", label: "one person" },
];

function Loading() {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <Rose size="page" pad={false} className="text-accent" />
    </div>
  );
}
const GrowMap = dynamic(() => import("./GrowMap"), { ssr: false, loading: Loading });
const GardenView = dynamic(() => import("@/app/locus/GardenView"), { ssr: false, loading: Loading });
const RiverView = dynamic(() => import("@/app/locus/RiverView"), { ssr: false, loading: Loading });
// one made-up person's own plant (\locus?view=yours), at the level the timelapse has reached
const OwnPlant = dynamic(() => import("@/components/OwnPlant"), { ssr: false, loading: Loading });

// The moment the first `n` papers had been published (n can fall between two: the time moves on between them).
function untilOf(data: LocusData, n: number): number {
  const papers = data.papers;
  if (n >= papers.length) return Infinity; // all of it: everything up to the sample's now
  if (!papers.length) return AT;
  const k = Math.max(0, Math.floor(n));
  const [a, b] = [k > 0 ? papers[k - 1].publishedAt : papers[0].publishedAt - 86_400_000, papers[k].publishedAt]; // (before the first: the day before it)
  return a + (b - a) * (n - k);
}

export default function Grow() {
  const root = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const [near, setNear] = useState(false); // close enough to the screen to load
  const [seen, setSeen] = useState(false); // on screen
  const [data, setData] = useState<LocusData | null>(null);
  const [view, setView] = useState<View>("plant");
  const [n, setN] = useState(PAPERS); // papers published so far (fractional while it plays)
  const [playing, setPlaying] = useState(false);
  const played = useRef(false); // the one autoplay has happened (or been overruled by a press)

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const nearby = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "800px 0px" });
    const onScreen = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    nearby.observe(el);
    onScreen.observe(el);
    return () => {
      nearby.disconnect();
      onScreen.disconnect();
    };
  }, []);

  // Near: make the sample. It starts empty if it's going to play, full for anyone who prefers less motion.
  useEffect(() => {
    if (!near || data) return;
    let cancelled = false;
    import("@/lib/locus/demo").then(({ sampleLocus }) => {
      if (cancelled) return;
      if (!played.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setN(0);
      setData(sampleLocus(PAPERS, AT));
    });
    return () => {
      cancelled = true;
    };
  }, [near, data]);

  // On screen for the first time: play it, once.
  useEffect(() => {
    if (!seen || !data || played.current) return;
    played.current = true;
    if (calm) return;
    const start = requestAnimationFrame(() => setPlaying(true));
    return () => cancelAnimationFrame(start);
  }, [seen, data, calm]);

  // Playing: about ten papers a second, and it waits while it's off screen.
  useEffect(() => {
    if (!playing || !seen) return;
    let raf = 0;
    let before = performance.now();
    const step = (time: number) => {
      const dt = time - before;
      before = time;
      setN((was) => Math.min(PAPERS, was + (dt / PLAY_FOR) * PAPERS));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, seen]);
  useEffect(() => {
    if (!playing || n < PAPERS) return;
    const done = requestAnimationFrame(() => setPlaying(false));
    return () => cancelAnimationFrame(done);
  }, [playing, n]);

  const count = Math.floor(n);
  const rungAt = count > 0 ? rungOf(count).at : 0; // the papers at the level reached
  const sample: LocusSample | null = data ? { data, at: AT, until: untilOf(data, n) } : null;
  const press = () => {
    played.current = true;
    if (playing) return setPlaying(false);
    if (n >= PAPERS) setN(0);
    setPlaying(true);
  };

  return (
    <div ref={root} className="-mt-8 pb-20 lg:-mt-14 lg:pb-28">
      <p className="max-w-[64ch] text-[19px] leading-[1.75] text-soft md:text-[21px]">every paper you publish grows your locus.</p>

      {/* the views: one row that scrolls sideways on a phone */}
      <div className="mt-8 overflow-x-auto">
        <div className="locus-tabs w-max" style={{ flexWrap: "nowrap" }} role="group" aria-label="How the sample is drawn">
          {VIEWS.map((v) => (
            <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => setView(v.key)} className="locus-control shrink-0 whitespace-nowrap">
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <figure aria-label={`a locus at ${PAPERS} papers (sample)`} className="mt-3 border border-rule">
        <div className="relative h-[420px] overflow-hidden bg-ink sm:h-[520px] xl:h-[600px]">
          {sample && near ? (
            view === "garden" ? (
              <GardenView sample={sample} />
            ) : view === "river" ? (
              <RiverView sample={sample} />
            ) : view === "person" ? (
              // rebuilt only when the count reaches a new level (\sprout at 1, \bloom at 5 …), so it passes through them
              rungAt ? <OwnPlant key={rungAt} who="" name="a sample" mine={false} calendar={false} demo={rungAt} sample /> : <p className="absolute inset-0 flex items-center justify-center font-mono text-[13px] text-muted">% no papers yet</p>
            ) : (
              <GrowMap sample={sample} layout={view} />
            )
          ) : (
            near && <Loading />
          )}
        </div>

        {/* the timelapse */}
        <div className="flex items-center gap-3 border-t border-rule px-3 py-2 sm:gap-4 sm:px-4">
          <button type="button" onClick={press} disabled={!data} className="locus-control w-[6.5rem] shrink-0">
            {playing ? "❚❚ pause" : n >= PAPERS || n <= 0 ? "▶ grow" : "▶ go on"}
          </button>
          <input
            type="range"
            min={0}
            max={PAPERS}
            step="any"
            value={n}
            disabled={!data}
            onChange={(e) => {
              played.current = true;
              setPlaying(false);
              setN(Number(e.target.value));
            }}
            aria-label="Papers published so far"
            aria-valuetext={`${count} ${count === 1 ? "paper" : "papers"}`}
            className="min-w-0 flex-1 accent-accent"
          />
          <span aria-live="off" className="w-[5.5rem] shrink-0 text-right font-mono text-[13px] tabular-nums text-paper">
            {count} {count === 1 ? "paper" : "papers"}
          </span>
        </div>
      </figure>
      <p className="mt-3 max-w-[90ch] font-mono text-[13px] leading-6 text-muted">
        % a locus at {PAPERS} papers (sample)
      </p>
    </div>
  );
}
