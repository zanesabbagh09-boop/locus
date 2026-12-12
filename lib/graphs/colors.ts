import { FIELD_COLORS } from "@/lib/fields";

// On the site, series after the first get these by default (Solarized accents, then locus gold).
export const EXTRA_COLORS = ["#2aa198", "#d33682", "#eeb21f", "#859900", "#6c71c4"];

// Ready-made choices in the graph color picker: the eight field colors, locus gold, light gray, and near-black (for the PDF's white page).
export const GRAPH_SWATCHES = [...Object.values(FIELD_COLORS), "#eeb21f", "#93a1a1", "#111111"];

// Only plain "#RRGGBB" colors are ever drawn (graphs are shown to other people).
export const isHexColor = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);

// The color a series is drawn in on the site: the picked one, else the default for its position.
export function seriesColor(s: { color?: string }, index: number, base: string, extras: string[] = EXTRA_COLORS): string {
  if (isHexColor(s.color)) return s.color;
  return index === 0 ? base : extras[(index - 1) % extras.length];
}

// "Spectrum" lines run through the Solarized accents, left to right across the plot: on screen (GraphView) and
// in the PDF (lib/graphs/pgf.ts writes these same stops as its colormap), so the two can't drift apart.
export const SPECTRUM = ["#cb4b16", "#b58900", "#859900", "#2aa198", "#268bd2", "#6c71c4", "#d33682"];
export function spectrumAt(f: number) {
  const t = Math.min(1, Math.max(0, f)) * (SPECTRUM.length - 1);
  const i = Math.min(SPECTRUM.length - 2, Math.floor(t));
  const mix = (a: string, b: string, k: number) => Math.round(parseInt(a, 16) * (1 - k) + parseInt(b, 16) * k);
  const [a, b] = [SPECTRUM[i], SPECTRUM[i + 1]];
  const ch = (o: number) => mix(a.slice(o, o + 2), b.slice(o, o + 2), t - i).toString(16).padStart(2, "0");
  return `#${ch(1)}${ch(3)}${ch(5)}`;
}
