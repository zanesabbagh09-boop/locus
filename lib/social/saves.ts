// Saving: keep a paper or an idea to come back to. Private: only you can see what you've saved.
// One row per (you, post). The table (run once in Supabase's SQL editor):
//
//   create table if not exists saves (
//     user_id uuid not null default auth.uid() references auth.users on delete cascade,
//     kind text not null check (kind in ('paper', 'idea')),
//     target_id uuid not null,
//     created_at timestamptz not null default now(),
//     primary key (user_id, kind, target_id)
//   );
//   alter table saves enable row level security;
//   create policy "saves: read your own" on saves for select using (auth.uid() = user_id);
//   create policy "saves: add your own" on saves for insert with check (auth.uid() = user_id);
//   create policy "saves: remove your own" on saves for delete using (auth.uid() = user_id);
//
// Until the table exists, nothing shows as saved and saving says what's missing.
import { createClient } from "@/lib/supabase/client";
import { postKey, type PostKind } from "@/lib/social/endorse";
import { inOrder } from "@/lib/social/inOrder";

export type Saved = { kind: PostKind; id: string; at: number };

// Everything you've saved, newest first.
export async function listSaved(me: string): Promise<Saved[]> {
  const { data, error } = await createClient().from("saves").select("kind, target_id, created_at").eq("user_id", me).order("created_at", { ascending: false }).limit(500);
  if (error) return []; // the table isn't there yet (or you're offline): nothing saved, as far as we can tell
  return (data ?? []).map((r) => ({ kind: r.kind as PostKind, id: r.target_id as string, at: Date.parse(r.created_at) }));
}

// The same, as keys ("paper:<id>") for looking up whether a post is saved.
export async function mySaves(me: string): Promise<Set<string>> {
  return new Set((await listSaved(me)).map((s) => postKey(s.kind, s.id)));
}

// Save it, or let it go. user_id is filled in by the database (it's always you).
export function setSaved(kind: PostKind, id: string, on: boolean) {
  return inOrder(`save:${postKey(kind, id)}`, () => saveNow(kind, id, on)); // (clicks on one post go in order)
}
async function saveNow(kind: PostKind, id: string, on: boolean) {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in to keep things to read later.");
  const { error } = on
    ? await supabase.from("saves").insert({ kind, target_id: id })
    : await supabase.from("saves").delete().eq("user_id", data.user.id).eq("kind", kind).eq("target_id", id);
  if (error && !(on && error.code === "23505")) {
    // 23505 = already saved: fine
    throw new Error(/relation|schema cache|does not exist/i.test(error.message) ? "Read later isn't set up yet: the database needs the saves table (the SQL is in lib/social/saves.ts)." : error.message);
  }
}
