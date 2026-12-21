// The locus mark: the rose r = cos 5θ, one closed stroke around a filled centre dot, in a -1.1 … 1.1 box.
// 5 is odd, so θ running 0 … π traces all five petals exactly once. The points are taken in θ order, so the
// path travels petal to petal the way a polar plot draws it: the loader (components/Rose.tsx) draws along it.
// Plain data, no React: the page component, the loader, the share images and the icons all draw from it.

export const MARK_VIEWBOX = "-1.1 -1.1 2.2 2.2";
export const MARK_RADIUS = 1;
export const MARK_STEPS = 400;
export const MARK_K = 5;

// Under this many pixels the mark is drawn heavier, so it doesn't break up (favicon, tabs, sidebar, the loader).
// Weights are in the box's units (2.2 across).
export const MARK_SMALL_BELOW = 40;
export const MARK_LARGE = { stroke: 0.07, dot: 0.11 };
export const MARK_SMALL = { stroke: 0.154, dot: 0.176 };

export const markWeight = (size: number) => (size < MARK_SMALL_BELOW ? MARK_SMALL : MARK_LARGE);

// One point of the curve for θ: x = cos 5θ · cos θ, y = cos 5θ · sin θ, with y flipped for the screen.
export function markPoint(theta: number, radius = MARK_RADIUS): [number, number] {
  const r = radius * Math.cos(MARK_K * theta);
  return [r * Math.cos(theta), -r * Math.sin(theta)];
}

// The stroke as SVG path data, θ in order from 0 to π. Rounded to 4 decimals, so the server and the browser
// print the same string (and it stays smooth on a 1200px share image).
export const MARK_PATH = (() => {
  const round = (n: number) => String(Math.round(n * 10000) / 10000);
  let d = "";
  for (let i = 0; i < MARK_STEPS; i++) {
    const [x, y] = markPoint((i / MARK_STEPS) * Math.PI);
    d += `${i === 0 ? "M" : "L"}${round(x)} ${round(y)}`;
  }
  return `${d}Z`; // θ = π lands back on the first point
})();

