"use client";

import { useSyncExternalStore } from "react";
import { FIELDS, fieldSlug, forgetFieldPalettes } from "@/lib/fields";
import { createClient } from "@/lib/supabase/client";

// Your own field colors (\settings → \fieldcolors). They change only what you see.
//
// You pick one color per field; locus derives a night version (made lighter if it must be, to reach 4.5:1 on black)
// and a day version (made darker, 4.5:1 on white), moving only its lightness so the hue stays yours. Both go onto
// <html> as --user-field-<slug>-night / -day, which globals.css turns into every field variable the site uses
// (--field-<slug> for text, --field-<slug>-mark for dots, --field-<slug>-night / -day for canvases). So a change
// shows everywhere at once: pages through CSS, and drawings (the map, the flowers, graphs) by listening for
// CHANGED and reading the variables again (lib/fields.ts: fieldHex).
//
// Kept in this browser (KEY: pick, night, day, so the layout's first script can put them on before anything
// paints). Signed in, the picks are also kept on your profile (profiles.field_colors) and follow you to other
// devices; the first time you sign in, the colors you chose signed out go to your account.

export type Field = (typeof FIELDS)[number];
export type Picks = Partial<Record<Field, string>>;
export type Derived = { pick: string; night: string; day: string; nightMoved: boolean; dayMoved: boolean };

const KEY = "locus-field-colors"; // (the layout's first script reads it too: app/layout.tsx)
export const FIELD_COLORS_CHANGED = "locus:field-colors";
const HEX = /^#[0-9a-f]{6}$/i;

// ---------- color math (OKLCH, WCAG contrast) ----------

type RGB = [number, number, number];
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLin = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const parse = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const toHex = (c: RGB) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");

function luminance(hex: string) {
  const [r, g, b] = parse(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function oklab(hex: string): RGB {
  const [r, g, b] = parse(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
// OKLCH → hex, giving up chroma (never hue or lightness) until it fits in sRGB.
function fromOklch(L: number, C: number, H: number): string {
  for (let c = C; ; c *= 0.94) {
    const [a, b] = [c * Math.cos(H), c * Math.sin(H)];
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb: RGB = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005) || c < 0.001) return toHex(rgb.map((v) => fromLin(Math.max(0, Math.min(1, v)))) as RGB);
  }
}
// How different two colors look (OKLab distance: about 0.02 is a just-visible step).
export function distance(a: string, b: string) {
  const [p, q] = [oklab(a), oklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

const NEEDED = 4.5;
const MOVED = 0.16; // further than this from the pick and it no longer looks like the color you chose: a warning

// The pick on one page (black or white): unchanged if it already reads at 4.5:1, otherwise lightened (night) or
// darkened (day) by the smallest step that gets there.
function onPage(pick: string, page: "#000000" | "#ffffff"): { hex: string; moved: boolean } {
  if (contrast(pick, page) >= NEEDED) return { hex: pick, moved: false };
  const [L, a, b] = oklab(pick);
  const [C, H] = [Math.hypot(a, b), Math.atan2(b, a)];
  const step = page === "#000000" ? 0.004 : -0.004;
  let hex = pick;
  for (let l = L + step; l >= 0 && l <= 1; l += step) {
    hex = fromOklch(l, C, H);
    if (contrast(hex, page) >= NEEDED) break;
  }
  if (contrast(hex, page) < NEEDED) hex = page === "#000000" ? "#ffffff" : "#000000"; // (can't happen: white and black both pass)
  return { hex, moved: distance(pick, hex) > MOVED };
}

export function derive(pick: string): Derived {
  const night = onPage(pick, "#000000");
  const day = onPage(pick, "#ffffff");
  return { pick, night: night.hex, day: day.hex, nightMoved: night.moved, dayMoved: day.moved };
}

// Two fields this close look like one field: a warning (only a warning; it's your screen).
export const TOO_CLOSE = 0.07;

// ---------- the store ----------

type Stored = Partial<Record<string, [string, string, string]>>; // slug → [pick, night, day]

const clean = (raw: unknown): Picks => {
  const out: Picks = {};
  if (!raw || typeof raw !== "object") return out;
  for (const f of FIELDS) {
    const v = (raw as Record<string, unknown>)[fieldSlug(f)];
    const hex = Array.isArray(v) ? v[0] : v;
    if (typeof hex === "string" && HEX.test(hex)) out[f] = hex.toLowerCase();
  }
  return out;
};

let cache: { raw: string | null; picks: Picks } = { raw: null, picks: {} };
function readPicks(): Picks {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cache.picks;
  }
  if (raw === cache.raw) return cache.picks;
  let picks: Picks = {};
  try {
    picks = clean(raw ? JSON.parse(raw) : null);
  } catch {}
  cache = { raw, picks };
  return picks;
}

let version = 0; // bumped whenever the colors on the page change (what drawings wait for)
export const fieldColorsVersion = () => version;

// Put the picks on <html> and tell everything drawn in code.
function apply(picks: Picks) {
  const root = document.documentElement;
  for (const f of FIELDS) {
    const slug = fieldSlug(f);
    const pick = picks[f];
    if (pick) {
      const d = derive(pick);
      root.style.setProperty(`--user-field-${slug}-night`, d.night);
      root.style.setProperty(`--user-field-${slug}-day`, d.day);
    } else {
      root.style.removeProperty(`--user-field-${slug}-night`);
      root.style.removeProperty(`--user-field-${slug}-day`);
    }
  }
  version++;
  forgetFieldPalettes();
  window.dispatchEvent(new Event(FIELD_COLORS_CHANGED));
}

function store(picks: Picks) {
  const out: Stored = {};
  for (const f of FIELDS) {
    const pick = picks[f];
    if (!pick) continue;
    const d = derive(pick);
    out[fieldSlug(f)] = [pick, d.night, d.day];
  }
  try {
    if (Object.keys(out).length) localStorage.setItem(KEY, JSON.stringify(out));
    else localStorage.removeItem(KEY);
  } catch {}
}

function setAll(picks: Picks, save = true) {
  store(picks);
  apply(picks);
  if (save) saveSoon(picks);
}

export function setFieldColor(field: Field, hex: string | null) {
  const picks = { ...readPicks() };
  if (hex && HEX.test(hex)) picks[field] = hex.toLowerCase();
  else delete picks[field];
  setAll(picks);
}
export const resetFieldColors = () => setAll({});

function subscribe(onChange: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    apply(readPicks()); // chosen in another tab: put them on here too
  };
  window.addEventListener(FIELD_COLORS_CHANGED, onChange);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(FIELD_COLORS_CHANGED, onChange);
    window.removeEventListener("storage", other);
  };
}
const NONE: Picks = {};
// Your picks (an empty object: all defaults). Live.
export function useFieldPicks(): Picks {
  return useSyncExternalStore(subscribe, readPicks, () => NONE);
}
// A number that changes whenever the field colors do: put it in a dependency list to redraw.
export function useFieldColors(): number {
  return useSyncExternalStore(subscribe, fieldColorsVersion, () => 0);
}

// ---------- your account ----------

export type Sync = "browser" | "account" | "saving" | "unavailable"; // unavailable: the profiles table has no field_colors column yet
let sync: { state: Sync; user: string | null } = { state: "browser", user: null };
const SYNC_CHANGED = "locus:field-colors-sync";
const setSync = (state: Sync, user = sync.user) => {
  sync = { state, user };
  window.dispatchEvent(new Event(SYNC_CHANGED));
};
export function useFieldColorsSync(): Sync {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener(SYNC_CHANGED, onChange);
      return () => window.removeEventListener(SYNC_CHANGED, onChange);
    },
    () => sync.state,
    () => "browser" as Sync,
  );
}

const missingColumn = (error: { code?: string; message?: string } | null) => !!error && (error.code === "42703" || error.code === "PGRST204" || /field_colors/.test(error.message ?? ""));
const asColumn = (picks: Picks) => Object.fromEntries(FIELDS.filter((f) => picks[f]).map((f) => [fieldSlug(f), picks[f] as string]));

let timer: number | undefined;
function saveSoon(picks: Picks) {
  const user = sync.user;
  if (!user || sync.state === "unavailable") return;
  window.clearTimeout(timer);
  setSync("saving");
  timer = window.setTimeout(async () => {
    const { error } = await createClient().from("profiles").upsert({ id: user, field_colors: asColumn(picks), updated_at: new Date().toISOString() });
    setSync(error ? (missingColumn(error) ? "unavailable" : "browser") : "account");
  }, 600); // (a color picker fires as you drag: save once you let go)
}

// Signed in (or out). Called by FieldColorsSync, in the layout. The account's colors win; an account with none
// takes this browser's (so what you chose before signing up comes with you).
export async function adoptAccount(user: string | null) {
  if (user === sync.user && sync.state !== "browser") return;
  if (!user) return setSync("browser", null);
  setSync("saving", user);
  const { data, error } = await createClient().from("profiles").select("field_colors").eq("id", user).maybeSingle();
  if (error) return setSync(missingColumn(error) ? "unavailable" : "browser", user);
  const theirs = clean((data as { field_colors?: unknown } | null)?.field_colors);
  if (Object.keys(theirs).length) {
    setAll(theirs, false);
    return setSync("account", user);
  }
  const mine = readPicks();
  if (!Object.keys(mine).length) return setSync("account", user);
  const { error: saveError } = await createClient().from("profiles").upsert({ id: user, field_colors: asColumn(mine), updated_at: new Date().toISOString() });
  setSync(saveError ? (missingColumn(saveError) ? "unavailable" : "browser") : "account", user);
}
