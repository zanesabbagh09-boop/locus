// Following people. One row per (follower, followee); the database forbids doubles and self-follows.
import { createClient } from "@/lib/supabase/client";
import { inOrder } from "@/lib/social/inOrder";

export async function followCounts(id: string): Promise<{ followers: number; following: number }> {
  const supabase = createClient();
  const [a, b] = await Promise.all([
    // just the count, no rows. (A named column, not "*": where a follow came from isn't readable, so "*" is refused.)
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("followee_id", id),
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("follower_id", id),
  ]);
  return { followers: a.count ?? 0, following: b.count ?? 0 };
}

export async function isFollowing(me: string, id: string): Promise<boolean> {
  const { data } = await createClient().from("follows").select("followee_id").eq("follower_id", me).eq("followee_id", id).maybeSingle();
  return !!data;
}

// Everyone you follow (for the Following feed).
export async function myFollowees(me: string): Promise<Set<string>> {
  const { data, error } = await createClient().from("follows").select("followee_id").eq("follower_id", me).limit(5000);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r) => r.followee_id as string));
}

// follower_id is filled in by the database (it's always you).
export function setFollowing(me: string, id: string, on: boolean) {
  return inOrder(`follow:${id}`, async () => {
    const supabase = createClient();
    const { error } = on
      ? await supabase.from("follows").insert({ followee_id: id })
      : await supabase.from("follows").delete().eq("follower_id", me).eq("followee_id", id);
    if (error && !(on && error.code === "23505")) throw new Error(error.message); // 23505 = already following: fine
  });
}

// Who follows someone, and who they follow: ids, newest 200.
export async function listFollowers(id: string): Promise<string[]> {
  const { data } = await createClient().from("follows").select("follower_id").eq("followee_id", id).limit(200);
  return (data ?? []).map((r) => r.follower_id as string);
}
export async function listFollowing(id: string): Promise<string[]> {
  const { data } = await createClient().from("follows").select("followee_id").eq("follower_id", id).limit(200);
  return (data ?? []).map((r) => r.followee_id as string);
}
