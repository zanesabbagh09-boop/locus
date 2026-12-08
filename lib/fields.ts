// The subject areas a publication can belong to. One list, used everywhere.
export const FIELDS = [
  "Mathematics",
  "Physics",
  "Computer Science",
  "Economics",
  "Biology",
  "Psychology",
  "Philosophy",
  "Other",
] as const;
// A field's address: /f/computer-science (and its feed, /feed/computer-science).
export const fieldSlug = (field: string) => field.toLowerCase().replace(/[^a-z]+/g, "-");
export const fieldFromSlug = (slug: string) => FIELDS.find((f) => fieldSlug(f) === slug.toLowerCase()) ?? null;
// One color per field: the dot next to posts, the legend, and the point cloud on Discover.
// Solarized's eight accent colors, one per field.
export const FIELD_COLORS: Record<string, string> = {
  Mathematics: "#268bd2", // blue
  Physics: "#6c71c4", // violet
  "Computer Science": "#2aa198", // cyan
  Economics: "#cb4b16", // orange
  Biology: "#859900", // green
  Psychology: "#d33682", // magenta
  Philosophy: "#dc322f", // red
  Other: "#b58900", // yellow
};

// Raw hex, for the canvas point cloud and graphs (they can't read CSS variables).
export function fieldHex(field: string): string {
  return FIELD_COLORS[field] ?? FIELD_COLORS.Other;
}

// For page styles: the field's color (a theme can darken it with --field-dim, 0% by default).
export function fieldColor(field: string): string {
  return `color-mix(in oklab, ${fieldHex(field)}, black var(--field-dim, 0%))`;
}
