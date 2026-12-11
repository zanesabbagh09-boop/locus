// Votes: one per person per post, +1 (up) or −1 (down). The database forbids doubles.
import { createClient } from "@/lib/supabase/client";
import { knownMissing, noFunction, rememberMissing } from "@/lib/supabase/missing";
import { inOrder } from "@/lib/social/inOrder";

export type PostKind = "paper" | "idea";
export type Vote = -1 | 0 | 1; // 0 = no vote
// count = score (ups − downs); mine = you upvoted; vote = your vote.
export type EndorseState = { count: number; mine: boolean; up: number; down: number; vote: Vote };
export const postKey = (kind: PostKind, id: string) => `${kind}:${id}`;

// Every post's votes, plus yours. The totals are counted in the database (post_votes, in
// supabase/migrations/20261211000200_votes.sql), and the only rows read are your own, since votes are private.
// Until that migration has run, it falls back to reading the rows and counting them here.
export async function endorsementsFor(posts: { kind: PostKind; id: string }[], me: string | null): Promise<Record<string, EndorseState>> {
  const out: Record<string, EndorseState> = {};
  for (const p of posts) out[postKey(p.kind, p.id)] = { count: 0, mine: false, up: 0, down: 0, vote: 0 };
  const ids = [...new Set(posts.map((p) => p.id))].slice(0, 500);
  if (ids.length === 0) return out;
  const supabase = createClient();

  const [totals, mine] = await Promise.all([
    knownMissing("post_votes") ? null : supabase.rpc("post_votes", { ids }),
    me ? supabase.from("endorsements").select("kind, target_id, value").eq("user_id", me).in("target_id", ids) : null,
  ]);
  if (totals && !totals.error) {
    for (const row of (totals.data ?? []) as { kind: string; target_id: string; up: number; down: number }[]) {
      const s = out[postKey(row.kind as PostKind, row.target_id)];
      if (s) Object.assign(s, { up: row.up, down: row.down, count: row.up - row.down });
    }
    if (mine?.error) throw new Error(mine.error.message);
    for (const row of mine?.data ?? []) {
      const s = out[postKey(row.kind as PostKind, row.target_id)];
      if (s) Object.assign(s, { vote: row.value === -1 ? -1 : 1, mine: row.value !== -1 });
    }
    return out;
  }
  if (totals?.error && !noFunction(totals.error)) throw new Error(totals.error.message);
  if (totals?.error) rememberMissing("post_votes");

  // The old way (before the migration): every row, counted here.
  const { data, error } = await supabase.from("endorsements").select("kind, target_id, user_id, value").in("target_id", ids).limit(20000);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const s = out[postKey(row.kind as PostKind, row.target_id)];
    if (!s) continue;
    const v: Vote = row.value === -1 ? -1 : 1;
    if (v === 1) s.up++;
    else s.down++;
    s.count = s.up - s.down;
    if (row.user_id === me) {
      s.vote = v;
      s.mine = v === 1;
    }
  }
  return out;
}

// Cast, switch, or take back (0) your vote. One row per person per post (the database's unique key), and a
// post's clicks are sent in order, so quick double clicks can't stack or cross.
export function setVote(kind: PostKind, id: string, vote: Vote) {
  return inOrder(`vote:${postKey(kind, id)}`, async () => {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new Error("Sign in to vote.");
    const { error } =
      vote === 0
        ? await supabase.from("endorsements").delete().eq("user_id", data.user.id).eq("kind", kind).eq("target_id", id)
        : await supabase.from("endorsements").upsert({ user_id: data.user.id, kind, target_id: id, value: vote }, { onConflict: "user_id,kind,target_id" });
    if (error) throw new Error(error.message);
  });
}

// Controversial = enough votes, close to evenly split. Returns the rank C = n^b, or null if it doesn't qualify.
//   n = up + down (how many care), b = min/max (1 = perfectly split)
export function controversy(s: EndorseState): number | null {
  const n = s.up + s.down;
  if (n < 4 || s.up === 0 || s.down === 0) return null;
  const b = Math.min(s.up, s.down) / Math.max(s.up, s.down);
  return b >= 0.6 ? Math.pow(n, b) : null;
}
