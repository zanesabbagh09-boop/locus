"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";

// The about page's demos play like little films: a few beats, each with a line in the log.
// One clock drives everything (the demo draws itself from the time t), so pausing, stepping
// and jumping to a beat all come free. The clock stops while the demo is off screen or the
// tab is hidden, and people who prefer less motion get each beat's finished frame until they press play.

export type Beat = {
  title: string; // what happens, in a few words
  ms: number; // how long the beat runs
  log?: [number, string][]; // lines for the log: [ms into the beat, text]
};

export type Player = {
  beats: Beat[];
  t: number; // ms since the demo started
  total: number;
  beat: number; // which beat is on
  local: number; // ms into that beat
  starts: number[]; // when each beat starts
  paused: boolean;
  running: boolean; // the clock is moving right now (not paused, on screen, tab visible)
  settled: boolean; // jumped to while paused: show the beat's finished frame, without animating it
  gen: number; // goes up on every jump and every loop: anything keyed on it starts over
  plays: number; // goes up every time it starts playing (a demo you've been fiddling with resets)
  toggle: () => void;
  pause: () => void;
  go: (beat: number) => void;
  step: (by: 1 | -1) => void;
};

function subscribeMotion(onChange: () => void) {
  const m = window.matchMedia("(prefers-reduced-motion: reduce)");
  m.addEventListener("change", onChange);
  return () => m.removeEventListener("change", onChange);
}
const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// True for people who've asked their system for less motion.
export function useCalm() {
  return useSyncExternalStore(subscribeMotion, prefersCalm, () => false);
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

type Clock = { t: number; gen: number; plays: number; choice: "play" | "pause" | null; settled: boolean };

export function usePlayer(beats: Beat[], root: RefObject<HTMLElement | null>): Player {
  const starts = useMemo(() => beats.reduce<number[]>((acc, b, i) => [...acc, i ? acc[i - 1] + beats[i - 1].ms : 0], []), [beats]);
  const total = starts[starts.length - 1] + beats[beats.length - 1].ms;
  const calm = useCalm();
  const pageVisible = useSyncExternalStore(subscribeVisibility, () => !document.hidden, () => true);
  const [onScreen, setOnScreen] = useState(false);
  const [clock, setClock] = useState<Clock>({ t: 0, gen: 0, plays: 0, choice: null, settled: false });

  // Less motion, and nothing pressed yet: sit on the last beat's finished frame.
  const waiting = calm && clock.choice === null;
  const paused = clock.choice === "pause" || waiting;
  const running = !paused && onScreen && pageVisible;
  const t = waiting ? total - 1 : clock.t;
  const settled = waiting || clock.settled;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const seen = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.3 });
    seen.observe(el);
    return () => seen.disconnect();
  }, [root]);

  // The clock: runs only while it should, and loops back to the start at the end.
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(64, now - last) : 16; // a slow frame never jumps ahead much
      last = now;
      setClock((c) => (c.t + dt >= total ? { ...c, t: 0, gen: c.gen + 1, settled: false } : { ...c, t: c.t + dt }));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, total]);

  let beat = 0;
  while (beat < beats.length - 1 && t >= starts[beat + 1]) beat++;

  // Jump to a beat. Playing: from its start. Paused: straight to how it ends.
  const go = (i: number) => {
    const b = ((i % beats.length) + beats.length) % beats.length;
    setClock((c) =>
      paused
        ? { ...c, choice: "pause", t: starts[b] + beats[b].ms - 1, settled: true, gen: c.gen + 1 }
        : { ...c, t: starts[b], settled: false, gen: c.gen + 1 },
    );
  };

  return {
    beats,
    t,
    total,
    beat,
    local: t - starts[beat],
    starts,
    paused,
    running,
    settled,
    gen: clock.gen,
    plays: clock.plays,
    toggle: () =>
      setClock((c) => {
        if (!paused) return { ...c, choice: "pause" };
        // Leaving the still frame (less motion): play from the very start. After a jump: play that beat from its start.
        if (waiting) return { ...c, choice: "play", t: 0, settled: false, gen: c.gen + 1, plays: c.plays + 1 };
        if (settled) return { ...c, choice: "play", t: starts[beat], settled: false, gen: c.gen + 1, plays: c.plays + 1 };
        return { ...c, choice: "play", plays: c.plays + 1 };
      }),
    pause: () => setClock((c) => (paused ? c : { ...c, choice: "pause" })),
    go,
    step: (by) => (by < 0 && !paused && t - starts[beat] > 1500 ? go(beat) : go(beat + by)),
  };
}

// The date \maketitle prints (\today): the reader's own, so it's only known in the browser (blank on the server).
let today = "";
const todayText = () => (today ||= new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }));
const never = () => () => {};
export function useToday() {
  return useSyncExternalStore(never, todayText, () => "");
}

export const clockText = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function Glyph({ d }: { d: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const PLAY = "M4 2.5v11l9-5.5z";
const PAUSE = "M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z";
const PREV = "M3 2.5h2v11H3zM14 2.5v11L6 8z";
const NEXT = "M11 2.5h2v11h-2zM2 2.5v11L10 8z";

const SQUARE =
  "flex h-8 w-8 pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center text-muted transition-colors hover:text-accent focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent";

// Play / pause, step back and forward, the time, and a bar with one stretch per beat.
function Controls({ p, name }: { p: Player; name: string }) {
  return (
    <div className="flex items-center gap-3 border-t border-rule px-2 py-1.5 sm:gap-4">
      <div className="flex shrink-0">
        <button type="button" onClick={p.toggle} aria-label={p.paused ? `play the ${name} demo` : `pause the ${name} demo`} className={SQUARE}>
          <Glyph d={p.paused ? PLAY : PAUSE} />
        </button>
        <button type="button" onClick={() => p.step(-1)} aria-label="previous step" className={SQUARE}>
          <Glyph d={PREV} />
        </button>
        <button type="button" onClick={() => p.step(1)} aria-label="next step" className={SQUARE}>
          <Glyph d={NEXT} />
        </button>
      </div>
      <span className="shrink-0 font-mono text-[14px] tabular-nums text-muted" aria-hidden="true">
        {clockText(p.t)} <span className="text-muted">/ {clockText(p.total)}</span>
      </span>
      <div className="flex min-w-0 flex-1 gap-1" aria-hidden="true">
        {p.beats.map((b, i) => {
          const fill = i < p.beat ? 1 : i > p.beat ? 0 : Math.min(1, p.local / b.ms);
          return (
            <span key={i} className="relative h-[3px] overflow-hidden bg-rule" style={{ flexGrow: b.ms }}>
              <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${fill * 100}%` }} />
            </span>
          );
        })}
      </div>
    </div>
  );
}

// The log: every beat, the one playing lit up, with its lines appearing as they happen. Click one to jump to it.
function Log({ p }: { p: Player }) {
  const [asked, setAsked] = useState<number | null>(null); // the step they pressed: said once, not as it plays by itself
  return (
    <div className="flex flex-col">
      <p role="status" className="sr-only">
        {asked !== null && `step ${asked + 1}, ${p.beats[asked].title}`}
      </p>
      <p className="px-4 pb-1 pt-3 font-mono text-[14px] text-muted">% log</p>
      <ol className="flex flex-col pb-2">
        {p.beats.map((b, i) => {
          const on = i === p.beat;
          const done = i < p.beat;
          const lines = on ? (b.log ?? []).filter(([at]) => p.settled || at <= p.local) : [];
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => (p.go(i), setAsked(i))}
                aria-current={on ? "step" : undefined}
                className={`flex w-full items-baseline gap-3 px-4 py-1.5 pointer-coarse:py-2.5 text-left font-mono text-[14px] leading-5 transition-colors hover:bg-panel ${on ? "bg-panel" : ""}`}
              >
                <span className={`shrink-0 tabular-nums ${on ? "text-accent" : "text-muted"}`}>{i + 1}</span>
                <span className={on ? "text-paper" : done ? "text-muted" : "text-muted"}>{b.title}</span>
              </button>
              {lines.length > 0 && (
                <div className="flex flex-col gap-0.5 px-4 pb-2 pl-[2.95rem] pt-1 font-mono text-[14px] leading-[1.15rem] text-muted">
                  {lines.map(([at, text]) => (
                    <p key={at} className="locus-fade-fast">
                      <span className="text-muted">{clockText(p.starts[i] + at)}</span> {text}
                    </p>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// A demo's frame: the stage, the log beside it (under it on narrow screens), the controls along the bottom.
// While it isn't moving, CSS animations inside hold still too; after a jump, they're skipped to the end.
export function Demo({
  p,
  name,
  rootRef,
  summary,
  interactive = false,
  wide = false,
  children,
}: {
  p: Player;
  name: string; // for the buttons' labels: "play the compile demo"
  rootRef: RefObject<HTMLElement | null>;
  summary: string; // what the demo shows, for screen readers
  interactive?: boolean; // the stage has controls you can use (otherwise it's a picture, hidden from screen readers)
  wide?: boolean; // the stage has the whole width: no log beside it
  children: ReactNode;
}) {
  return (
    <figure
      ref={rootRef as RefObject<HTMLElement>}
      className={`border border-rule bg-ink ${p.running ? "" : "locus-paused"} ${p.settled ? "locus-still" : ""}`}
    >
      <figcaption className="sr-only">{summary}</figcaption>
      <div className={wide ? "" : "grid xl:grid-cols-[minmax(0,1fr)_16.5rem]"}>
        <div className="relative min-w-0 overflow-hidden" aria-hidden={interactive ? undefined : true}>
          {children}
        </div>
        {!wide && (
          <div className="border-t border-rule xl:border-l xl:border-t-0">
            <Log p={p} />
          </div>
        )}
      </div>
      <Controls p={p} name={name} />
    </figure>
  );
}
