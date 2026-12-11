// Day colors for the map and the flowers. Their colors are chosen for night: points of light on black, many of
// them mixed toward white so they glow. On white that washes out, so in day each color is deepened (more saturated,
// darker) and capped in lightness: light, grayish things (the stem, the roots, the dust) come out dark, and the field
// hues keep their color. A field's own color goes straight to day's field palette. The map's shader does the same
// sums (LocusMap: VERTEX), so the points and everything drawn over them agree.
import { FIELDS, FIELD_COLORS, fieldPalettes } from "@/lib/fields";

type RGB = [number, number, number];
const parse = (hex: string): RGB | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const toHex = (c: RGB) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (c: RGB) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);

// The same field, night's hex → day's (the colors in effect, a visitor's own included).
const dayField = (hex: string, which: "day" | "dayText") => {
  const p = fieldPalettes();
  const h = hex.toLowerCase();
  const field = FIELDS.find((f) => p.night[f] === h) ?? FIELDS.find((f) => FIELD_COLORS[f] === h);
  return field ? p[which][field] : null;
};

// The shader's sum, in JS: deepen (c^1.4), then cap the (approximate) lightness at DAY_CAP.
export const DAY_DEEPEN = 1.4;
export const DAY_CAP = 0.3;
function deepen(c: RGB, cap: number): RGB {
  let d: RGB = [c[0] ** DAY_DEEPEN * 0.95, c[1] ** DAY_DEEPEN * 0.95, c[2] ** DAY_DEEPEN * 0.95];
  const light = 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2];
  if (light > cap) d = d.map((v) => (v * cap) / light) as RGB;
  return d;
}

// A mark on white (a point, a dot, a line): night's color, for day.
export function dayInk(hex: string): string {
  const field = dayField(hex, "day");
  if (field) return field;
  const c = parse(hex);
  return c ? toHex(deepen(c, DAY_CAP)) : hex;
}

// Words on white (a label on the map): night's color, for day, at least 4.5:1.
export function dayText(hex: string): string {
  const field = dayField(hex, "dayText");
  if (field) return field;
  const c = parse(hex);
  if (!c) return hex;
  let d = deepen(c, DAY_CAP);
  for (let i = 0; i < 20 && 1.05 / (luminance(d) + 0.05) < 4.5; i++) d = d.map((v) => v * 0.9) as RGB;
  return toHex(d);
}

// A Solarized hue named in code (a stamp's status, the "saved" dot) as its themed token, for page styles: day's is
// deeper (globals.css, --color-hue-*). Canvases and the map keep the hex. Anything else comes back as it was.
const HUES: Record<string, string> = { "#268bd2": "blue", "#859900": "green", "#6c71c4": "violet", "#2aa198": "cyan", "#cb4b16": "orange", "#d33682": "magenta", "#b58900": "yellow", "#dc322f": "red" };
export function hueVar(hex: string): string {
  const name = HUES[hex.toLowerCase()];
  return name ? `var(--color-hue-${name}, ${hex})` : hex;
}
