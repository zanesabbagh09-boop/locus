import type { CSSProperties } from "react";

// The "blueprint" look for a graph: chalk-white line work on cobalt blue, like a drafting sheet or an old
// lecture film. Nothing about the graph's maths changes, only how it's drawn: the background, white axes and
// a ruled grid, series in white (then pale tints) unless a color was picked, surfaces as see-through sheets
// with their mesh showing, labels in the paper's serif, and the title set large in outline behind it all.
export const BLUEPRINT = {
  blue: "#1e3a9c", // the sheet
  deep: "#152c7c", // its edges (the sheet is a little darker toward the corners)
  chalk: "#f2f6ff", // the lines
  extras: ["#ffd866", "#9be7ff", "#ffb7c9", "#c9f59b", "#e3cdff"], // series after the first: pale, so they read as chalk too
};

// The site's theme colors, as they are on the sheet. Graphs draw with these names (var(--color-faint)…), so
// setting them on the sheet is what turns the axes, ticks and labels white.
export const BLUEPRINT_VARS = {
  "--color-faint": "rgba(242, 246, 255, 0.5)",
  "--color-muted": "rgba(242, 246, 255, 0.74)",
  "--color-soft": "rgba(242, 246, 255, 0.9)",
  "--color-bright": "#ffffff",
  "--color-ink": BLUEPRINT.blue,
  "--font-cm-mono": "var(--font-cm-serif), Georgia, serif", // labels in the serif, as on a figure in a textbook
} as CSSProperties;
