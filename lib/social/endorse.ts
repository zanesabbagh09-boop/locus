// Endorsements: "I vouch for this". One row per person per post (the database forbids doubles).
import { createClient } from "@/lib/supabase/client";

export type PostKind = "paper" | "idea";
export type EndorseState = { count: number; mine: boolean };
export const postKey = (kind: PostKind, id: string) => `${kind}:${id}`;

// Every count on the feed, plus which ones are yours, in one query.
export async function endorsementsFor(posts: { kind: PostKind; id: string }[], me: string | null): Promise<Record<string, EndorseState>> {
  const out: Record<string, EndorseState> = {};
  for (const p of posts) out[postKey(p.kind, p.id)] = { count: 0, mine: false };
  const ids = [...new Set(posts.map((p) => p.id))].slice(0, 500);
  if (ids.length === 0) return out;
  const { data, error } = await createClient().from("endorsements").select("kind, target_id, user_id").in("target_id", ids).limit(20000);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const s = out[postKey(row.kind as PostKind, row.target_id)];
    if (!s) continue;
    s.count++;
    if (row.user_id === me) s.mine = true;
  }
  return out;
}

export async function setEndorsed(kind: PostKind, id: string, on: boolean) {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in to endorse.");
  const { error } = on
    ? await supabase.from("endorsements").insert({ user_id: data.user.id, kind, target_id: id })
    : await supabase.from("endorsements").delete().eq("user_id", data.user.id).eq("kind", kind).eq("target_id", id);
  if (error && !(on && error.code === "23505")) throw new Error(error.message); // 23505 = already endorsed: fine
}
