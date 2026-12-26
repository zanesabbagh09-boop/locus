// Your settings: one row in user_settings (supabase/migrations/20261213000000_settings.sql), read once per tab and
// kept in a small store so every part of the site that depends on one (the editor, the bell, Discover, /create)
// reads the same values and updates the moment one changes. Signed out, or before the table exists, everything
// is the default and saving says why it can't.
import { createClient } from "@/lib/supabase/client";
import { noTable } from "@/lib/supabase/missing";
import type { DesignSettings } from "@/lib/design/buildCompileInput";

export const LICENSES = [
  { value: "cc-by-4.0", label: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
  { value: "cc-by-nc-4.0", label: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  { value: "all-rights-reserved", label: "all rights reserved", url: null },
] as const;
export type License = (typeof LICENSES)[number]["value"];
export const licenseOf = (value: string | null | undefined) => LICENSES.find((l) => l.value === value) ?? null;

export const NOTE_KINDS = ["upvotes", "comments", "replies", "referee", "follows", "buildon", "cites"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export type WhoCanComment = "everyone" | "following" | "nobody";

export type Settings = {
  defaultAuthor: string;
  defaultDesign: Partial<DesignSettings>;
  defaultField: string;
  defaultLicense: License;
  editorFontSize: number;
  editorWrap: boolean;
  notify: Record<NoteKind, boolean>;
  email: Record<NoteKind, boolean>;
  feedFields: string[];
  whoCanComment: WhoCanComment;
  showUpvotes: boolean;
  showCalendar: boolean;
  discoverable: boolean;
  allowBuildOn: boolean;
  indexable: boolean;
};

const all = (on: boolean) => Object.fromEntries(NOTE_KINDS.map((k) => [k, on])) as Record<NoteKind, boolean>;
export const DEFAULTS: Settings = {
  defaultAuthor: "",
  defaultDesign: {},
  defaultField: "",
  defaultLicense: "cc-by-4.0",
  editorFontSize: 14,
  editorWrap: true,
  notify: all(true),
  email: all(false),
  feedFields: [],
  whoCanComment: "everyone",
  showUpvotes: false,
  showCalendar: true,
  discoverable: true,
  allowBuildOn: true,
  indexable: true,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a database row, read field by field
type Row = Record<string, any>;
const COLUMN: Record<Exclude<keyof Settings, "notify" | "email">, string> = {
  defaultAuthor: "default_author",
  defaultDesign: "default_design",
  defaultField: "default_field",
  defaultLicense: "default_license",
  editorFontSize: "editor_font_size",
  editorWrap: "editor_wrap",
  feedFields: "feed_fields",
  whoCanComment: "who_can_comment",
  showUpvotes: "show_upvotes",
  showCalendar: "show_calendar",
  discoverable: "discoverable",
  allowBuildOn: "allow_build_on",
  indexable: "indexable",
};

function fromRow(r: Row | null): Settings {
  if (!r) return DEFAULTS;
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  return {
    defaultAuthor: String(r.default_author ?? ""),
    defaultDesign: r.default_design && typeof r.default_design === "object" && !Array.isArray(r.default_design) ? (r.default_design as Partial<DesignSettings>) : {},
    defaultField: String(r.default_field ?? ""),
    defaultLicense: licenseOf(r.default_license)?.value ?? "cc-by-4.0",
    editorFontSize: Number.isFinite(r.editor_font_size) ? Number(r.editor_font_size) : 14,
    editorWrap: bool(r.editor_wrap, true),
    notify: Object.fromEntries(NOTE_KINDS.map((k) => [k, bool(r[`notify_${k}`], true)])) as Record<NoteKind, boolean>,
    email: Object.fromEntries(NOTE_KINDS.map((k) => [k, bool(r[`email_${k}`], false)])) as Record<NoteKind, boolean>,
    feedFields: Array.isArray(r.feed_fields) ? r.feed_fields.map(String) : [],
    whoCanComment: (["everyone", "following", "nobody"] as const).find((w) => w === r.who_can_comment) ?? "everyone",
    showUpvotes: bool(r.show_upvotes, false),
    showCalendar: bool(r.show_calendar, true),
    discoverable: bool(r.discoverable, true),
    allowBuildOn: bool(r.allow_build_on, true),
    indexable: bool(r.indexable, true),
  };
}

// A change, as the row's columns.
function toRow(change: Partial<Settings>): Row {
  const row: Row = {};
  for (const [key, value] of Object.entries(change) as [keyof Settings, unknown][]) {
    if (key === "notify" || key === "email") for (const [k, on] of Object.entries(value as Record<string, boolean>)) row[`${key}_${k}`] = on;
    else if (key === "defaultAuthor" || key === "defaultField") row[COLUMN[key]] = String(value ?? "").trim() || null;
    else row[COLUMN[key]] = value;
  }
  return row;
}

// ---------- the store ----------

// row: whether you have saved anything yet (the editor keeps its own look until you do)
export type SettingsState = { status: "loading" | "ready" | "signed-out" | "unavailable"; me: string | null; settings: Settings; row?: boolean };
let state: SettingsState = { status: "loading", me: null, settings: DEFAULTS };
let loading: Promise<SettingsState> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// The fields you picked, kept in this browser too: until the table exists (or your first save), they're all there is.
const FEED_FIELDS = "locus-feed-fields";
function fieldsHere(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(FEED_FIELDS) ?? "[]");
    return Array.isArray(kept) ? kept.map(String) : [];
  } catch {
    return [];
  }
}
// Pick them from the welcome: in your account if it can hold them, else here.
export async function pickFeedFields(fields: string[]): Promise<void> {
  try {
    localStorage.setItem(FEED_FIELDS, JSON.stringify(fields));
  } catch {}
  await loadSettings();
  if (state.status === "ready") return saveSettings({ feedFields: fields });
  state = { ...state, settings: { ...state.settings, feedFields: fields } };
  emit();
}

export function loadSettings(fresh = false): Promise<SettingsState> {
  if (!fresh && state.status !== "loading") return Promise.resolve(state);
  loading ??= (async () => {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const me = data.session?.user.id ?? null;
    if (!me) return (state = { status: "signed-out", me: null, settings: DEFAULTS });
    const { data: row, error } = await supabase.from("user_settings").select("*").eq("user_id", me).maybeSingle();
    if (error) return (state = noTable(error) ? { status: "unavailable", me, settings: { ...DEFAULTS, feedFields: fieldsHere() } } : { status: "ready", me, settings: DEFAULTS });
    return (state = { status: "ready", me, settings: fromRow(row), row: !!row });
  })()
    .catch(() => (state = { ...state, status: "ready" }))
    .finally(() => {
      loading = null;
      emit();
    });
  return loading;
}

// For useSettings (./useSettings.ts: the hook lives apart, so server code can import this file).
export function subscribeSettings(l: () => void) {
  listeners.add(l);
  if (state.status === "loading") loadSettings().catch(() => {});
  return () => {
    listeners.delete(l);
  };
}
export const currentSettings = () => state;

// Save a change. The store changes at once (so the page answers at once); if the database says no, it goes back
// and the error is thrown for the row to show.
export async function saveSettings(change: Partial<Settings>): Promise<void> {
  const before = state;
  if (before.status === "signed-out") throw new Error("Sign in to change this.");
  if (before.status === "unavailable") throw new Error("Settings aren't set up on this server yet.");
  state = { ...before, row: true, settings: { ...before.settings, ...change, ...(change.notify ? { notify: { ...before.settings.notify, ...change.notify } } : {}), ...(change.email ? { email: { ...before.settings.email, ...change.email } } : {}) } };
  emit();
  // (no user_id in the row: the database fills it in as you, and only you can update it)
  const { error } = await createClient()
    .from("user_settings")
    .upsert({ ...toRow(change), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    state = before;
    emit();
    throw new Error(noTable(error) ? "Settings aren't set up on this server yet." : error.message);
  }
}
