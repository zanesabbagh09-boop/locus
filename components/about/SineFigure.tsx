"use client";

import { useEffect, useRef, useState } from "react";

// Figure 1 of /about's paper (DemoPaper.tsx): the product of the first n factors closing in on sin x / x. Drawn as
// every figure in a paper is (two axis lines with small arrows, small ticks, solid lines, the legend under the plot),
// except that it moves: n climbs by itself until someone takes the slider. Off screen it stops; with reduced motion
// it starts still, on seven factors.
const [W, H] = [620, 300];
const [L, R, T, B] = [34, 612, 12, 262];
const SPAN = 4 * Math.PI;
const [LOW, HIGH] = [-0.35, 1.12];
const MOST = 40;
const X = (x: number) => L + ((x + SPAN) / (2 * SPAN)) * (R - L);
const Y = (y: number) => B - ((y - LOW) / (HIGH - LOW)) * (B - T);
const STEPS = 420;

// The first s factors (a part of a factor counts for that part of it, so the curve glides from one n to the next).
function product(x: number, s: number) {
  const whole = Math.floor(s);
  let y = 1;
  for (let k = 1; k <= whole; k++) y *= 1 - (x * x) / (k * k * Math.PI * Math.PI);
  return y * (1 - ((s - whole) * x * x) / ((whole + 1) ** 2 * Math.PI * Math.PI));
}
const curve = (f: (x: number) => number) =>
  Array.from({ length: STEPS + 1 }, (_, i) => {
    const x = -SPAN + (2 * SPAN * i) / STEPS;
    return `${i ? "L" : "M"}${X(x).toFixed(2)} ${Y(Math.max(-9, Math.min(9, f(x)))).toFixed(2)}`;
  }).join("");
const SINE = curve((x) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x));
const START = curve((x) => product(x, 7));
const sumTo = (n: number) => Array.from({ length: n }, (_, i) => 1 / (i + 1) ** 2).reduce((a, b) => a + b, 0);

// How many factors, this many seconds in: from 1 up to all of them, a rest, and back down.
const [UP, REST, DOWN] = [15, 2.5, 2.5];
const factorsAt = (t: number) => {
  const p = t % (UP + REST + DOWN);
  const m = p < UP ? p / UP : p < UP + REST ? 1 : 1 - (p - UP - REST) / DOWN;
  return MOST ** (m * m * (3 - 2 * m));
};
const secondsAt = (n: number) => {
  let [a, b] = [0, UP];
  for (let i = 0; i < 24; i++) {
    const mid = (a + b) / 2;
    if (factorsAt(mid) < n) a = mid;
    else b = mid;
  }
  return a;
};

const TICKS = [-3, -2, -1, 1, 2, 3];
const RED = "#e0403a";
const BLUE = "#2f7fe0";

export default function SineFigure({ caption, names }: { caption: string; names: { product: string; sine: string } }) {
  const box = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const [n, setN] = useState(7);
  const [playing, setPlaying] = useState(false);
  const clock = useRef(0);

  useEffect(() => {
    // it sets off by itself, unless less motion was asked for
    const go = requestAnimationFrame(() => {
      clock.current = secondsAt(7);
      setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    });
    return () => cancelAnimationFrame(go);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!playing || !el) return;
    let raf = 0;
    let before = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      clock.current += Math.min(0.05, (now - before) / 1000);
      before = now;
      const s = factorsAt(clock.current);
      path.current?.setAttribute("d", curve((x) => product(x, s)));
      setN(Math.max(1, Math.floor(s + 1e-6)));
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      before = performance.now();
      if (entry.isIntersecting) raf = requestAnimationFrame(tick);
    });
    seen.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
    };
  }, [playing]);

  const choose = (to: number) => {
    setPlaying(false);
    setN(to);
    clock.current = secondsAt(to);
    path.current?.setAttribute("d", curve((x) => product(x, to)));
  };

  return (
    <figure ref={box} className="my-8">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The product of the first n factors, in red, and sin x over x, in blue. With more factors the red curve follows the blue one further out from the middle." className="block h-auto w-full overflow-visible font-serif max-sm:[--type:22px] sm:[--type:15px]" fill="none" stroke="#111" strokeWidth={0.8}>
        <clipPath id="sine-plot">
          <rect x={L} y={T} width={R - L} height={B - T} />
        </clipPath>
        <path d={`M${L} ${Y(0)}H${R}M${X(0)} ${B}V${T - 4}`} />
        <path stroke="none" fill="#111" d={`M${R + 4} ${Y(0)}l-7 -3l2 3l-2 3zM${X(0)} ${T - 8}l-3 7l3 -2l3 2z`} />
        <path d={TICKS.map((k) => `M${X(k * Math.PI)} ${Y(0) - 3}v6`).join("") + `M${X(0) - 3} ${Y(1)}h6`} />
        <g clipPath="url(#sine-plot)" strokeWidth={2} strokeLinejoin="round">
          <path d={SINE} stroke={BLUE} />
          <path ref={path} d={START} stroke={RED} />
        </g>
        <g stroke="#fff" strokeWidth={5} strokeLinejoin="round" fill="#111" textAnchor="middle" style={{ fontSize: "var(--type)", paintOrder: "stroke" }}>
          {TICKS.map((k) => (
            <text key={k} x={X(k * Math.PI)} y={Y(0) + 24} className={Math.abs(k) === 1 ? "max-sm:hidden" : ""}>
              {k < 0 ? "\u2212" : ""}
              {Math.abs(k) > 1 ? Math.abs(k) : ""}π
            </text>
          ))}
          <text x={X(0) - 12} y={Y(1) + 5} textAnchor="end">
            1
          </text>
        </g>
      </svg>
      <div className="mt-1 flex justify-center gap-6">
        {[
          [RED, names.product],
          [BLUE, names.sine],
        ].map(([color, name]) => (
          <span key={color} className="flex items-center gap-2">
            <span className="h-[2px] w-6" style={{ background: color }} />
            <span dangerouslySetInnerHTML={{ __html: name }} />
          </span>
        ))}
      </div>
      <figcaption className="mt-3 text-center" dangerouslySetInnerHTML={{ __html: caption }} />
      <div className="mt-4 flex items-center gap-4 border-y border-[#d9d9d9] font-sans text-[15px] text-[#424242]">
        <button type="button" onClick={() => setPlaying(!playing)} className="min-h-11 w-14 shrink-0 text-left font-medium text-black underline-offset-4 hover:underline">
          {playing ? "pause" : "play"}
        </button>
        <input type="range" min={1} max={MOST} value={n} onChange={(e) => choose(Number(e.target.value))} aria-label="How many factors" className="h-11 min-w-0 flex-1 cursor-pointer accent-black" />
        <span className="w-[5.5rem] shrink-0 text-right tabular-nums">
          {n} {n === 1 ? "factor" : "factors"}
        </span>
      </div>
      <p className="mt-2 text-center font-sans text-[15px] tabular-nums text-[#424242]">
        {n === 1 ? "the first term is" : `the first ${n} terms add up to`} {sumTo(n).toFixed(4)}, on the way to 1.6449
      </p>
    </figure>
  );
}
