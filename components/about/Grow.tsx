"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import Rose from "@/components/Rose";
import { useCalm } from "@/components/about/Player";
import { standingOf } from "@/lib/locus/levels";
import { GROWS, RULES, worldOf, type ElementKey } from "@/lib/locus/world";
import { inputAt, KNOBS, knobsAt, MOST, type KnobKey, type Knobs } from "./growInput";

// The about page's locus, live: a made-up person's plant and the world round it, drawn by the real renderer from
// data made in memory (components/about/GrowScene.tsx; nothing is read from or written to the database). Under it
// a scrubber from 0 to 250 papers, the stages to jump to, and three knobs (upvotes, followers, builds) that follow
// the papers until they're moved; beside it, what grows what, one line a thing, with how many there are now.
// The first time it's on screen it plays itself once (\grow), pausing at each level as the plant flares, then hands
// over to the scrubber. With less motion asked for it doesn't play: it opens at 250, and the stages are stills.
//
// This file and the readout's arithmetic (lib/locus/world.ts, lib/locus/levels.ts) are all the page loads up front;
// the sample and the plant's code load when the demo is near the screen.

const PLAY_FOR = 9_000; // ms of growing, from no papers to 250 (the pauses at the levels come on top)
const HOLD = 1_000; // ms held at each level, while the plant flares
const LEVELS = [1, 5, 10, 25, 50, 100, 101, 201]; // where a plant goes up a level (lib/locus/levels.ts)
const STOPS = [0, ...LEVELS, MOST];
const ORDER: ElementKey[] = ["grass", "sun", "cottage", "orchard", "trees", "butterflies", "bees", "wildflowers", "birds", "pond", "mushrooms", "dew", "petals"];
const papersWord = (n: number) => `${n} ${n === 1 ? "paper" : "papers"}`;

function Loading() {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <Rose size="page" pad={false} className="text-accent" />
    </div>
  );
}
const GrowScene = dynamic(() => import("@/components/about/GrowScene"), { ssr: false, loading: Loading });

export default function Grow() {
  const root = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const [near, setNear] = useState(false); // close enough to the screen to load
  const [seen, setSeen] = useState(false); // on screen
  const [ready, setReady] = useState(false); // near, and set to start
  const [p, setP] = useState(MOST); // papers so far (fractional while it plays)
  const [own, setOwn] = useState<Partial<Knobs>>({}); // knobs that have been moved (the rest follow the papers)
  const [playing, setPlaying] = useState(false);
  const [drawn, setDrawn] = useState<number | null>(null); // the papers the scene on screen was built for
  const played = useRef(false); // the one autoplay has happened (or been overruled)
  const hold = useRef(0); // ms left at a level

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const nearby = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "800px 0px" });
    const onScreen = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 });
    nearby.observe(el);
    onScreen.observe(el);
    return () => {
      nearby.disconnect();
      onScreen.disconnect();
    };
  }, []);

  // Near: it starts empty if it's going to play, at 250 for anyone who prefers less motion.
  useEffect(() => {
    if (!near || ready) return;
    const frame = requestAnimationFrame(() => {
      if (!played.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setP(0);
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

  // Playing: 250 papers in about nine seconds, held a moment at each level; it waits while it's off screen.
  useEffect(() => {
    if (!playing || !seen) return;
    let raf = 0;
    let before = performance.now();
    const step = (time: number) => {
      const dt = Math.max(0, Math.min(250, time - before)); // (a frame that waited on a build still counts its time)
      before = time;
      if (hold.current > 0) hold.current -= dt;
      else
        setP((was) => {
          const next = Math.min(MOST, was + (dt / PLAY_FOR) * MOST);
          const level = LEVELS.find((l) => was < l && next >= l);
          if (level === undefined) return next;
          hold.current = HOLD;
          return level;
        });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, seen]);
  useEffect(() => {
    if (!playing || p < MOST) return;
    const done = requestAnimationFrame(() => setPlaying(false));
    return () => cancelAnimationFrame(done);
  }, [playing, p]);

  const count = Math.floor(p);
  const knobs = useMemo<Knobs>(() => ({ ...knobsAt(count), ...own }), [count, own]);
  const world = useMemo(() => worldOf(inputAt(count, knobs)), [count, knobs]);
  const standing = standingOf(drawn ?? count);

  const take = () => {
    played.current = true;
    hold.current = 0;
    setPlaying(false);
  };
  const press = () => {
    played.current = true;
    if (playing) return setPlaying(false);
    if (p >= MOST) {
      setP(0);
      setOwn({});
    }
    hold.current = 0;
    setPlaying(true);
  };

  // what each line says it has now
  const now = (key: ElementKey) => {
    const e = world.of[key];
    if (key === "sun") return world.sun >= 1 ? "up" : world.sun > 0 ? `${Math.round(world.sun * 100)}%` : "down";
    if (key === "pond") return e.count ? `${inputAt(count, knobs).streak} days` : "dry";
    if (key === "cottage") return `${e.count}/${e.most}`;
    return e.count.toLocaleString("en-US");
  };
  // past its most, each one stands for more: ", 1 per 19"
  const per = (key: ElementKey) => {
    const base = (RULES as Record<string, { per?: number }>)[key]?.per;
    const e = world.of[key];
    return base && e.per > base ? `, 1 per ${e.per.toLocaleString("en-US")}` : "";
  };

  return (
    <div ref={root} className="locus-grid gap-y-8">
      <figure aria-label={`a sample locus at ${papersWord(count)}`} className="locus-frame col-span-12 lg:col-span-8">
        <figcaption className="locus-eyebrow flex justify-between gap-4 border-b border-rule px-3 py-2.5 sm:px-4">
          <span>a locus at {papersWord(count)} (sample)</span>
          <span className="shrink-0 whitespace-nowrap normal-case tracking-normal text-paper">{standing.rung.level ? `${standing.rung.name} · lv ${standing.rung.level}` : "\\seed"}</span>
        </figcaption>
        <div className="relative h-[400px] overflow-hidden bg-ink sm:h-[500px] xl:h-[560px]">
          {ready ? <GrowScene papers={count} knobs={knobs} onShown={setDrawn} /> : near && <Loading />}
          {ready && count === 0 && <p className="locus-meta pointer-events-none absolute inset-x-0 bottom-4 text-center text-muted">% no papers yet: the sun is still down</p>}
        </div>

        {/* the scrubber, and the stages to jump to */}
        <div className="flex flex-col gap-3 border-t border-rule px-3 py-3 sm:px-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <button type="button" onClick={press} disabled={!ready} className="locus-control w-[6.5rem] shrink-0">
              {playing ? "❚❚ pause" : p >= MOST || p <= 0 ? "▶ \\grow" : "▶ go on"}
            </button>
            <input
              type="range"
              min={0}
              max={MOST}
              step={1}
              value={count}
              disabled={!ready}
              onChange={(e) => {
                take();
                setP(Number(e.target.value));
              }}
              aria-label="papers published"
              aria-valuetext={papersWord(count)}
              className="min-w-0 flex-1 cursor-pointer accent-[var(--color-paper)]"
            />
            <span aria-hidden="true" className="locus-meta w-[5.5rem] shrink-0 text-right text-paper">
              {papersWord(count)}
            </span>
          </div>
          <div role="group" aria-label="jump to a stage" className="locus-tabs">
            {STOPS.map((n) => (
              <button
                key={n}
                type="button"
                disabled={!ready}
                aria-pressed={count === n}
                onClick={() => {
                  take();
                  setP(n);
                }}
                title={n ? standingOf(n).rung.name : "nothing yet"}
                className="locus-control locus-meta min-w-[3rem] px-2"
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* the knobs */}
        <div className="grid gap-x-6 gap-y-3 border-t border-rule px-3 py-3 sm:grid-cols-3 sm:px-4">
          {KNOBS.map(({ key, label, max }) => (
            <label key={key} className="flex flex-col gap-1">
              <span className="locus-meta flex justify-between">
                <span className="text-paper">{label}</span>
                <span className="text-muted">{knobs[key].toLocaleString("en-US")}</span>
              </span>
              <input
                type="range"
                min={0}
                max={max}
                step={1}
                value={Math.min(max, knobs[key])}
                disabled={!ready}
                onChange={(e) => {
                  take();
                  setOwn((was) => ({ ...was, [key as KnobKey]: Number(e.target.value) }));
                }}
                aria-valuetext={`${knobs[key]} ${key}`}
                className="w-full cursor-pointer accent-[var(--color-paper)]"
              />
            </label>
          ))}
          <p className="locus-meta text-muted sm:col-span-3">
            {Object.keys(own).length ? (
              <button type="button" onClick={() => setOwn({})} className="underline decoration-current/40 underline-offset-4 hover:text-paper">
                ↺ let them follow the papers again
              </button>
            ) : (
              "% they follow the papers until you move one."
            )}
          </p>
        </div>
      </figure>

      {/* what grows what */}
      <section aria-labelledby="grows-title" className="col-span-12 lg:col-span-4">
        <h3 id="grows-title" className="locus-eyebrow">
          what grows what
        </h3>
        <dl className="mt-3 border-t border-rule">
          <div className="grid grid-cols-[6.5rem_1fr_auto] items-baseline gap-x-3 border-b border-rule py-1.5">
            <dt className={`locus-meta ${count ? "text-paper" : "text-muted"}`}>\plant</dt>
            <dd className="text-[14px] text-soft">= papers you publish</dd>
            <dd className={`locus-meta ${count ? "text-paper" : "text-muted"}`}>{count ? standingOf(count).rung.name : "none"}</dd>
          </div>
          {ORDER.map((key) => {
            const has = world.of[key].count > 0;
            return (
              <div key={key} className="grid grid-cols-[6.5rem_1fr_auto] items-baseline gap-x-3 border-b border-rule py-1.5">
                <dt className={`locus-meta ${has ? "text-paper" : "text-muted"}`}>\{key}</dt>
                <dd className="text-[14px] text-soft">
                  = {GROWS[key]}
                  {per(key) && <span className="whitespace-nowrap text-muted">{per(key)}</span>}
                </dd>
                <dd className={`locus-meta ${has ? "text-paper" : "text-muted"}`}>{now(key)}</dd>
              </div>
            );
          })}
        </dl>
        <p className="locus-meta mt-3 text-muted">% past a most, each one stands for more.</p>
      </section>

      <p className="locus-copy col-span-12 flex flex-wrap items-center gap-x-4">
        yours grows the same way, from your first draft.
        <Link href="/create" className="locus-arrow locus-meta text-paper">
          \write <span className="locus-arr">→</span>
        </Link>
      </p>
    </div>
  );
}
