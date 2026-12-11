// The locus mark: the rose r = cos 5θ, one closed stroke around a filled centre dot, in a -50 … 50 box.
// θ runs 0 … π (an odd rose traces all five petals once in half a turn), 720 steps, radius 44.
// Plain data, no React: the page component, the share images, the icons and the email all draw from it.

export const MARK_VIEWBOX = "-50 -50 100 100";
export const MARK_RADIUS = 44;
export const MARK_STEPS = 720;
export const MARK_K = 5;

// Under this many pixels the mark is drawn heavier, so it doesn't break up (favicon, tabs, sidebar, spinners).
export const MARK_SMALL_BELOW = 40;
export const MARK_LARGE = { stroke: 3.2, dot: 5 };
export const MARK_SMALL = { stroke: 7, dot: 8 };

export const markWeight = (size: number) => (size < MARK_SMALL_BELOW ? MARK_SMALL : MARK_LARGE);

// One point of the curve for θ (also used by the about page's bloom, to gather its points onto the mark).
export function markPoint(theta: number, radius = MARK_RADIUS): [number, number] {
  const r = radius * Math.cos(MARK_K * theta);
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

// The stroke as SVG path data. Rounded to 2 decimals, so the server and the browser print the same string.
export const MARK_PATH = (() => {
  const round = (n: number) => String(Math.round(n * 100) / 100);
  let d = "";
  for (let i = 0; i < MARK_STEPS; i++) {
    const [x, y] = markPoint((i / MARK_STEPS) * Math.PI);
    d += `${i === 0 ? "M" : "L"}${round(x)} ${round(y)}`;
  }
  return `${d}Z`;
})();

// The whole mark as a standalone SVG document, for icons and images (`color` fills in for currentColor).
export function markSvg({ size, color, background, inset = 0 }: { size: number; color: string; background?: string; inset?: number }) {
  const w = markWeight(size);
  const box = 50 / (1 - inset); // inset: a share of the picture left empty around the mark
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-box} ${-box} ${2 * box} ${2 * box}">${
    background ? `<rect x="${-box}" y="${-box}" width="${2 * box}" height="${2 * box}" fill="${background}"/>` : ""
  }<path d="${MARK_PATH}" fill="none" stroke="${color}" stroke-width="${w.stroke}" stroke-linejoin="round" stroke-linecap="round"/><circle r="${w.dot}" fill="${color}"/></svg>`;
}
