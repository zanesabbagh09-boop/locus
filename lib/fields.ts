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
// One color per field: the dot next to posts, the legend, and the point cloud on Discover.
// Chosen to stay readable on the navy background and not clash with the yellow accent.
export const FIELD_COLORS: Record<string, string> = {
  Mathematics: "#1F8BFF",
  Physics: "#B14DFF",
  "Computer Science": "#00F5E1",
  Economics: "#FF9F0A",
  Biology: "#39FF6A",
  Psychology: "#FF2E9A",
  Philosophy: "#FF3B30",
  Other: "#FFD60A",
};

// Raw hex, for the canvas point cloud and graphs (they can't read CSS variables).
export function fieldHex(field: string): string {
  return FIELD_COLORS[field] ?? FIELD_COLORS.Other;
}

// For page styles: same color, darkened in day mode so it stays readable on white.
export function fieldColor(field: string): string {
  return `color-mix(in oklab, ${fieldHex(field)}, black var(--field-dim, 0%))`;
}
// Canvas version of day-mode darkening (canvas can't read CSS): scales a hex color toward black.
export function dimHex(hex: string, amount = 0.45): string {
  const n = parseInt(hex.slice(1), 16);
  const k = 1 - amount;
  const r = Math.round(((n >> 16) & 255) * k);
  const g = Math.round(((n >> 8) & 255) * k);
  const b = Math.round((n & 255) * k);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}