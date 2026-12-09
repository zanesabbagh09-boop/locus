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
