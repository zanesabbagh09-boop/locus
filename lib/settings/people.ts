// Muted words and accounts, blocked accounts (yours, private), and the few settings of other people that their
// pages depend on (public_prefs). What you mute or block is hidden wherever this site lists posts or people
// for you: Discover, search, threads, notifications. Blocking also stops them, in the database, from commenting,
// replying, voting, following you or building on your papers (supabase/migrations/20261213000000_settings.sql).
import { createClient } from "@/lib/supabase/client";
import { noTable } from "@/lib/supabase/missing";
import { texToPlain } from "@/lib/tex/plain";

export type Muted = { words: { id: string; word: string }[]; accounts: { id: string; accountId: string }[]; blocked: string[] };
export type FilterState = { ready: boolean; me: string | null; muted: Muted };
const NONE: Muted = { words: [], accounts: [], blocked: [] };
let state: FilterState = { ready: false, me: null, muted: NONE };
let loading: Promise<FilterState> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function loadMuted(fresh = false): Promise<FilterState> {
  if (state.ready && !fresh) return Promise.resolve(state);
  loading ??= (async () => {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    const me = data.session?.user.id ?? null;
    if (!me) return (state = { ready: true, me: null, muted: NONE });
    const [mutes, blocks] = await Promise.all([
      supabase.from("mutes").select("id, word, account_id").eq("owner_id", me).order("created_at").limit(1000),
      supabase.from("blocks").select("blocked_id").eq("blocker_id", me).order("created_at").limit(1000),
    ]);
    const rows = (mutes.data ?? []) as { id: string; word: string | null; account_id: string | null }[];
    return (state = {
      ready: true,
      me,
      muted: {
        words: rows.flatMap((r) => (r.word ? [{ id: r.id, word: r.word }] : [])),
        accounts: rows.flatMap((r) => (r.account_id ? [{ id: r.id, accountId: r.account_id }] : [])),
        blocked: ((blocks.data ?? []) as { blocked_id: string }[]).map((r) => r.blocked_id),
      },
    });
  })()
    .catch(() => (state = { ready: true, me: null, muted: NONE }))
    .finally(() => {
      loading = null;
      emit();
    });
  return loading;
}

// For useMuted (./useMuted.ts: the hooks live apart, so server code can import this file).
export function subscribeMuted(l: () => void) {
  listeners.add(l);
  if (!state.ready) loadMuted().catch(() => {});
  return () => {
    listeners.delete(l);
  };
}
export const currentMuted = () => state;
export const NO_MUTES = NONE;

const fail = (error: { code?: string; message?: string }) => new Error(noTable(error) ? "Muting and blocking aren't set up on this server yet." : error.message ?? "That didn't save.");

export async function muteWord(word: string) {
  const clean = word.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!clean) return;
  if (state.muted.words.some((w) => w.word.toLowerCase() === clean.toLowerCase())) return;
  const { error } = await createClient().from("mutes").insert({ word: clean });
  if (error && error.code !== "23505") throw fail(error);
  await loadMuted(true);
}
export async function muteAccount(accountId: string, on: boolean) {
  const supabase = createClient();
  const { error } = on ? await supabase.from("mutes").insert({ account_id: accountId }) : await supabase.from("mutes").delete().eq("account_id", accountId);
  if (error && error.code !== "23505") throw fail(error);
  await loadMuted(true);
}
export async function unmute(id: string) {
  const { error } = await createClient().from("mutes").delete().eq("id", id);
  if (error) throw fail(error);
  await loadMuted(true);
}
export async function setBlocked(accountId: string, on: boolean) {
  const supabase = createClient();
  const { error } = on ? await supabase.from("blocks").insert({ blocked_id: accountId }) : await supabase.from("blocks").delete().eq("blocked_id", accountId);
  if (error && error.code !== "23505") throw fail(error);
  await loadMuted(true);
}

// ---------- hiding ----------

// A post's words, checked against the muted words (whole words or phrases, any case, LaTeX read as text).
export function wordFilter(words: string[]): (text: string) => boolean {
  if (words.length === 0) return () => false;
  const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${words.map(escape).join("|")})(?=$|[^\\p{L}\\p{N}])`, "iu");
  return (text) => re.test(texToPlain(text));
}

// ---------- other people's settings ----------

export type PublicPrefs = { whoCanComment: "everyone" | "following" | "nobody"; showUpvotes: boolean; showCalendar: boolean; discoverable: boolean; allowBuildOn: boolean; indexable: boolean };
export const OPEN_PREFS: PublicPrefs = { whoCanComment: "everyone", showUpvotes: false, showCalendar: true, discoverable: true, allowBuildOn: true, indexable: true };

const prefsCache = new Map<string, Promise<PublicPrefs>>();
// Someone's public settings (the defaults when the database doesn't have them yet). Kept for the tab.
export function publicPrefs(id: string): Promise<PublicPrefs> {
  let got = prefsCache.get(id);
  if (!got) {
    got = (async () => {
      const { data, error } = await createClient().rpc("public_prefs", { ids: [id] });
      if (error || !Array.isArray(data) || !data[0]) return OPEN_PREFS;
      const r = data[0] as Record<string, unknown>;
      return {
        whoCanComment: (["everyone", "following", "nobody"] as const).find((w) => w === r.who_can_comment) ?? "everyone",
        showUpvotes: r.show_upvotes === true,
        showCalendar: r.show_calendar !== false,
        discoverable: r.discoverable !== false,
        allowBuildOn: r.allow_build_on !== false,
        indexable: r.indexable !== false,
      };
    })().catch(() => OPEN_PREFS);
    prefsCache.set(id, got);
  }
  return got;
}
export const forgetPublicPrefs = (id: string) => prefsCache.delete(id);
export { hiddenAuthors } from "./hidden";
