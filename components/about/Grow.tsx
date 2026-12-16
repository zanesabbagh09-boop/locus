"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Rose from "@/components/Rose";
import { useCalm } from "@/components/about/Player";
import { rungOf } from "@/lib/locus/levels";

// The about page's locus, growing: one made-up person's plant and the world round it (made in the browser, the same
// every visit; nothing is read from the database), the same scene as \locus draws, smaller. Their papers come in date
// order and it passes each level on the way to 100, the sun rising and the meadow filling in as it goes. It plays once, about ten seconds, the first
// time it's on screen; anyone who prefers less motion gets the whole 100 at once, and the scrubber still works.
//
// This file is all the page loads up front. The sample and the plant's code load when the viewer is near the screen.

const PAPERS = 100;
const PLAY_FOR = 10_000; // ms, from no papers to all of them

function Loading() {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <Rose size="page" pad={false} className="text-accent" />
    </div>
  );
}
// one made-up person's own plant (as on a profile, and \locus), at the level the timelapse has reached
const OwnPlant = dynamic(() => import("@/components/OwnPlant"), { ssr: false, loading: Loading });

export default function Grow() {
  const root = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const [near, setNear] = useState(false); // close enough to the screen to load
  const [seen, setSeen] = useState(false); // on screen
  const [ready, setReady] = useState(false); // near, and set to start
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

  // Near: it starts empty if it's going to play, full for anyone who prefers less motion.
  useEffect(() => {
    if (!near || ready) return;
    const frame = requestAnimationFrame(() => {
      if (!played.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setN(0);
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [near, ready]);

  // On screen for the first time: play it, once.
  useEffect(() => {
    if (!seen || !ready || played.current) return;
    played.current = true;
    if (calm) return;
    const start = requestAnimationFrame(() => setPlaying(true));
    return () => cancelAnimationFrame(start);
  }, [seen, ready, calm]);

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
  const press = () => {
    played.current = true;
    if (playing) return setPlaying(false);
    if (n >= PAPERS) setN(0);
    setPlaying(true);
  };

  return (
    <div ref={root}>
      <figure aria-label={`a locus at ${PAPERS} papers (sample)`} className="locus-frame">
        <figcaption className="locus-eyebrow border-b border-rule px-3 py-2.5 sm:px-4">a locus at {PAPERS} papers (sample)</figcaption>
        <div className="relative h-[420px] overflow-hidden bg-ink sm:h-[520px] xl:h-[600px]">
          {ready ? (
            // rebuilt only when the count reaches a new level (\sprout at 1, \bloom at 5 …), so it passes through them
            rungAt ? <OwnPlant key={rungAt} who="" name="a sample" mine={false} calendar={false} demo={rungAt} sample /> : <p className="locus-meta absolute inset-0 flex items-center justify-center text-muted">% no papers yet</p>
          ) : (
            near && <Loading />
          )}
        </div>

        {/* the timelapse */}
        <div className="flex items-center gap-3 border-t border-rule px-3 py-2 sm:gap-4 sm:px-4">
          <button type="button" onClick={press} disabled={!ready} className="locus-control w-[6.5rem] shrink-0">
            {playing ? "❚❚ pause" : n >= PAPERS || n <= 0 ? "▶ grow" : "▶ go on"}
          </button>
          <input
            type="range"
            min={0}
            max={PAPERS}
            step="any"
            value={n}
            disabled={!ready}
            onChange={(e) => {
              played.current = true;
              setPlaying(false);
              setN(Number(e.target.value));
            }}
            aria-label="Papers published so far"
            aria-valuetext={`${count} ${count === 1 ? "paper" : "papers"}`}
            className="min-w-0 flex-1 accent-[var(--color-paper)]"
          />
          <span aria-live="off" className="locus-meta w-[5.5rem] shrink-0 text-right text-paper">
            {count} {count === 1 ? "paper" : "papers"}
          </span>
        </div>
      </figure>
    </div>
  );
}
