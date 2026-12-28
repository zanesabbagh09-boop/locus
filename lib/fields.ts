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
export const fieldFromSlug = (slug: string | undefined) => FIELDS.find((f) => fieldSlug(f) === slug?.toLowerCase()) ?? null;
// What each one takes in, on its own page.
export const FIELD_SAYS: Record<string, string> = {
  Mathematics: "proofs, conjectures and counterexamples, from number theory to geometry.",
  Physics: "how matter, light, space and time behave, measured or worked out.",
  "Computer Science": "algorithms, languages, systems, learning machines, and what can't be computed.",
  Economics: "markets, incentives, games, and how people share what there isn't enough of.",
  Biology: "living things, from single molecules to whole ecosystems.",
  Psychology: "minds and behavior: memory, perception, emotion, and how to measure them.",
  Philosophy: "knowledge, language, ethics, logic, and questions nobody else will take.",
  Other: "whatever doesn't fit in a field, or needs several at once.",
};
// One color per field: the dot next to posts, the legend, the points of a cloud. Two palettes, one per theme: the
// defaults. (Anyone can choose their own: lib/fieldColors.ts. Read the colors in effect with fieldHex / fieldColor.)
// Night's are Solarized's eight accents (the hues only; there's no Solarized theme), on black. Day's are darker and more saturated, for white.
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
// Day, for points and dots (they may be a little brighter than text).
export const FIELD_COLORS_DAY: Record<string, string> = {
  Mathematics: "#1d5fd6",
  Physics: "#5b3fd1",
  "Computer Science": "#0f8a7e",
  Economics: "#d4500f",
  Biology: "#4f8a10",
  Psychology: "#c2186b",
  Philosophy: "#c62828",
  Other: "#a26a00",
};
// Day, for a field's name set in its color: the same hues, at least 4.5:1 on white. (Also in globals.css, as
// --field-<slug>, which is what fieldColor gives pages.)
export const FIELD_TEXT_DAY: Record<string, string> = {
  ...FIELD_COLORS_DAY,
  "Computer Science": "#0e8176",
  Economics: "#c74b0e",
  Biology: "#4a810f",
  Other: "#9e6700",
};

// The colors in effect, as hex, for canvases, WebGL and SVG drawn in code: read from the CSS variables on <html>
// (globals.css), so a visitor's own colors (lib/fieldColors.ts) come through. Read once, then again whenever
// the colors change (forgetFieldPalettes). On the server: the defaults.
type Palettes = { night: Record<string, string>; day: Record<string, string>; dayText: Record<string, string> };
const DEFAULTS: Palettes = { night: FIELD_COLORS, day: FIELD_COLORS_DAY, dayText: FIELD_TEXT_DAY };
let read: { version: number; palettes: Palettes } | null = null;
let version = 0;
export const forgetFieldPalettes = () => void version++; // (lib/fieldColors.ts, the moment it changes the variables)
export function fieldPalettes(): Palettes {
  if (typeof document === "undefined") return DEFAULTS;
  if (read && read.version === version) return read.palettes;
  const css = getComputedStyle(document.documentElement);
  const get = (name: string, fallback: string) => {
    const v = css.getPropertyValue(name).trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;
  };
  const palettes: Palettes = { night: {}, day: {}, dayText: {} };
  for (const f of FIELDS) {
    const slug = fieldSlug(f);
    palettes.night[f] = get(`--field-${slug}-night`, FIELD_COLORS[f]);
    palettes.day[f] = get(`--field-${slug}-day`, FIELD_COLORS_DAY[f]);
    palettes.dayText[f] = get(`--field-${slug}-day-text`, FIELD_TEXT_DAY[f]);
  }
  read = { version, palettes };
  return palettes;
}

// A field's mark color (a dot, a point, a petal) in night's or day's version.
export function fieldHex(field: string, day = false): string {
  const palette = fieldPalettes()[day ? "day" : "night"];
  return Object.hasOwn(palette, field) ? palette[field] : palette.Other; // (a field is whatever the row says: "constructor" isn't a color)
}

// For page styles: the field's color in whichever theme is on, as a CSS variable (globals.css), so it follows the
// theme and the visitor's own colors with no redraw. Safe for text in both themes.
export function fieldColor(field: string): string {
  const known = FIELDS.find((f) => f === field) ?? "Other";
  return `var(--field-${fieldSlug(known)}, ${FIELD_COLORS[known]})`;
}
// …and for dots and marks (may be a little brighter than text).
export function fieldMark(field: string): string {
  const known = FIELDS.find((f) => f === field) ?? "Other";
  return `var(--field-${fieldSlug(known)}-mark, ${FIELD_COLORS[known]})`;
}

// A document's own color, on its spine in the library and in its editor: its field's, or, while it has none, one of the
// eight that its id picks, so it's the same in both places and stays.
export function documentColor(id: string, field: string): string {
  if (field) return fieldColor(field);
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return fieldColor(FIELDS[n % FIELDS.length]);
}

// Everything a paper is in, the first being its own field (its color, where one is needed). \field takes several: the
// first is kept as `field`, as it always was, and all of them as `fields` when there's more than one.
export function fieldsOf(x: { field: string; fields?: unknown }): string[] {
  const more = Array.isArray(x.fields) ? x.fields.filter((f): f is string => (FIELDS as readonly unknown[]).includes(f)) : [];
  return [...new Set([x.field, ...more])].filter(Boolean);
}

// A document's colors as CSS variables, for whatever is painted in them (its editor, its spine and rows in the library):
// --tone, the first; --ombre and --ombre-down, all its fields' run into each other, across and down; --wash, the same
// faint, for behind text. In one field, each is that one color.
export function documentPaint(id: string, fields: string[]): Record<string, string> {
  const colors = fields.length > 1 ? fields.map(fieldColor) : [documentColor(id, fields[0] ?? "")];
  const run = (way: string, list: string[]) => `linear-gradient(${way} in oklab, ${(list.length > 1 ? list : [list[0], list[0]]).join(", ")})`;
  return {
    "--tone": colors[0],
    "--ombre": run("90deg", colors),
    "--ombre-down": run("180deg", colors),
    "--wash": run("90deg", colors.map((c) => `color-mix(in oklab, ${c}, var(--color-ink) 76%)`)),
  };
}
