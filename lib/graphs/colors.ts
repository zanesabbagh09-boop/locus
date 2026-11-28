import { FIELD_COLORS } from "@/lib/fields";

// On the site, series after the first get these by default.
export const EXTRA_COLORS = ["#EEEBDD", "#F9F21F", "#F687B3", "#68D391", "#F6AD55"];

// Ready-made choices in the graph color picker.
export const GRAPH_SWATCHES = [...Object.values(FIELD_COLORS), "#F9F21F", "#EEEBDD", "#111111"];

// Only plain "#RRGGBB" colors are ever drawn (graphs are shown to other people).
export const isHexColor = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);

// The color a series is drawn in on the site: the picked one, else the default for its position.
export function seriesColor(s: { color?: string }, index: number, base: string): string {
  if (isHexColor(s.color)) return s.color;
  return index === 0 ? base : EXTRA_COLORS[(index - 1) % EXTRA_COLORS.length];
}
