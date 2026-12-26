// Read later: the papers and ideas you keep to come back to. Private: only you can see them.
// Signed in, they're rows in the `saves` table (one per person per post; supabase/migrations/…_rooms.sql). Signed
// out, they're kept in this browser, and move into your account the first time you sign in here.
// One list for the whole page: every read-later button, \later and the "l" key share it, so they always agree.
import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { postKey, type PostKind } from "@/lib/social/endorse";
import { inOrder } from "@/lib/social/inOrder";
import { forgetOpened } from "@/lib/social/opened";
import { say } from "@/lib/say";

export type Saved = { kind: PostKind; id: string; at: number };
// items: newest saved first; null until they've been read. account: in your account, or only in this browser.
export type Saves = { items: Saved[] | null; account: boolean; failed: boolean };

const KEY = "locus-later";
const MOST = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i; // (made-up posts, ?demo=N, have other ids: those are only kept until you leave)
const START: Saves = { items: null, account: false, failed: false };

let state: Saves = START;
let me: string | null | undefined; // undefined: not known yet
const listeners = new Set<() => void>();
function set(next: Saves) {
  state = next;
  listeners.forEach((tell) => tell());
}

// ---------- this browser ----------
function inBrowser(): Saved[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(kept)) return [];
    return kept.filter((s): s is Saved => !!s && (s.kind === "paper" || s.kind === "idea") && typeof s.id === "string" && UUID.test(s.id) && typeof s.at === "number");
  } catch {
    return [];
  }
}
function keepInBrowser(items: Saved[]) {
  localStorage.setItem(KEY, JSON.stringify(items.filter((s) => UUID.test(s.id)).slice(0, MOST))); // (throws when storage is blocked: the caller says so)
}

// ---------- the account ----------
async function inAccount(user: string): Promise<Saved[]> {
  const { data, error } = await createClient().from("saves").select("kind, target_id, created_at").eq("user_id", user).order("created_at", { ascending: false }).limit(MOST);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ kind: r.kind as PostKind, id: r.target_id as string, at: Date.parse(r.created_at) }));
}
// What was saved here before signing in goes into the account; anything that can't stays in the browser.
async function moveIn(items: Saved[], had: Saved[]): Promise<Saved[]> {
  const have = new Set(had.map((s) => postKey(s.kind, s.id)));
  const moved: Saved[] = [];
  const left: Saved[] = [];
  for (const s of [...items].reverse()) {
    if (have.has(postKey(s.kind, s.id))) continue;
    const { error } = await createClient().from("saves").insert({ kind: s.kind, target_id: s.id });
    if (error && error.code !== "23505") left.push(s);
    else moved.push(s);
  }
  try {
    keepInBrowser(left);
  } catch {
    // storage is blocked: there was nothing in it either
  }
  return [...had, ...moved].sort((a, b) => b.at - a.at);
}

async function read() {
  const user = me;
  if (user === undefined) return;
  if (user === null) return set({ items: inBrowser(), account: false, failed: false });
  try {
    const had = await inAccount(user);
    if (me !== user) return; // (signed out, or in as someone else, meanwhile)
    set({ items: had, account: true, failed: false });
    const here = inBrowser();
    if (here.length === 0) return;
    const all = await moveIn(here, had);
    if (me === user) set({ items: all, account: true, failed: false });
  } catch {
    if (me === user) set({ items: state.items ?? [], account: true, failed: true });
  }
}
export const retrySaves = () => void read();

let started = false;
function start() {
  if (started) return;
  started = true;
  // (this fires once at the start with whoever is signed in, then on every change)
  createClient().auth.onAuthStateChange((_event, session) => {
    const now = session?.user.id ?? null;
    if (now === me) return;
    me = now;
    set(START);
    setTimeout(read, 0); // (not inside the callback: supabase-js holds a lock while it runs)
  });
  window.addEventListener("storage", (e) => {
    if (e.key === KEY && me === null) set({ ...state, items: inBrowser() }); // saved in another tab
  });
}
function subscribe(tell: () => void) {
  listeners.add(tell);
  start();
  return () => void listeners.delete(tell);
}
export const useSaves = () => useSyncExternalStore(subscribe, () => state, () => START);
export const isSaved = (saves: Saves, kind: PostKind, id: string) => !!saves.items?.some((s) => s.kind === kind && s.id === id);

// Save it, or let it go. The screen changes at once; if it can't be kept, it changes back and says so.
export async function toggleSaved(kind: PostKind, id: string) {
  const was = state.items ?? [];
  const on = !was.some((s) => s.kind === kind && s.id === id);
  const others = (items: Saved[] | null) => (items ?? []).filter((s) => !(s.kind === kind && s.id === id));
  const before = was.find((s) => s.kind === kind && s.id === id);
  set({ ...state, items: on ? [{ kind, id, at: Date.now() }, ...others(state.items)] : others(state.items) });
  if (on) forgetOpened(kind, id); // saved again: unread again
  try {
    if (UUID.test(id)) {
      if (me) await inOrder(`save:${postKey(kind, id)}`, () => keep(me!, kind, id, on));
      else keepInBrowser(state.items ?? []);
    }
    if (on) say("saved for later", { label: "\\later", href: "/later" });
    else say("removed from \\later", { label: "undo", run: () => void toggleSaved(kind, id) });
  } catch {
    set({ ...state, items: on ? others(state.items) : before ? [...others(state.items), before].sort((a, b) => b.at - a.at) : state.items });
    say(on ? "that couldn't be saved. try again." : "that couldn't be removed. try again.", undefined, true);
  }
}
async function keep(user: string, kind: PostKind, id: string, on: boolean) {
  const saves = createClient().from("saves"); // (user_id is filled in by the database: it's always you)
  const { error } = on ? await saves.insert({ kind, target_id: id }) : await saves.delete().eq("user_id", user).eq("kind", kind).eq("target_id", id);
  if (error && !(on && error.code === "23505")) throw new Error(error.message); // 23505: already saved, which is fine
}
