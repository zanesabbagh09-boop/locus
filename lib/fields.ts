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
  Mathematics: "#7AA2FF",
  Physics: "#B48CFF",
  "Computer Science": "#4FD1C5",
  Economics: "#F6AD55",
  Biology: "#68D391",
  Psychology: "#F687B3",
  Philosophy: "#E2C07A",
  Other: "#A0AEC0",
};

export function fieldColor(field: string): string {
  return FIELD_COLORS[field] ?? FIELD_COLORS.Other;
}
