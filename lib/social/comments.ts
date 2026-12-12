// Discussion under papers and ideas. One level of replies (reply_to), like Substack.
import { createClient } from "@/lib/supabase/client";
import { knownMissing, noFunction, rememberMissing } from "@/lib/supabase/missing";
import { sendPulse } from "@/lib/social/pulse";
import { postKey, type PostKind } from "@/lib/social/endorse";

export type Comment = { id: string; kind: PostKind; targetId: string; authorId: string; replyTo: string | null; body: string; createdAt: number };
export const MAX_COMMENT = 2000;

type Row = { id: string; kind: string; target_id: string; author_id: string; reply_to: string | null; body: string; created_at: string };
const toComment = (r: Row): Comment => ({
  id: r.id,
  kind: r.kind as PostKind,
  targetId: r.target_id,
  authorId: r.author_id,
  replyTo: r.reply_to,
  body: r.body,
  createdAt: Date.parse(r.created_at),
});

// Every comment count on the feed, in one query.
export async function commentCountsFor(posts: { kind: PostKind; id: string }[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const ids = [...new Set(posts.map((p) => p.id))].slice(0, 500);
  if (ids.length === 0) return out;
  // Counted in the database (supabase/migrations/…_page_reads.sql), one row per post.
  if (!knownMissing("comment_counts")) {
    const totals = await createClient().rpc("comment_counts", { ids });
    if (!totals.error) {
      for (const r of (totals.data ?? []) as { kind: string; target_id: string; n: number }[]) out[postKey(r.kind as PostKind, r.target_id)] = r.n;
      return out;
    }
    if (!noFunction(totals.error)) throw new Error(totals.error.message);
    rememberMissing("comment_counts");
  }
  // The old way (before the migration): every comment row, counted here.
  const { data, error } = await createClient().from("comments").select("kind, target_id").in("target_id", ids).limit(20000);
  if (error) throw new Error(error.message);
  for (const r of data ?? []) {
    const key = postKey(r.kind as PostKind, r.target_id);
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

export async function listComments(kind: PostKind, id: string): Promise<Comment[]> {
  const { data, error } = await createClient()
    .from("comments")
    .select("id, kind, target_id, author_id, reply_to, body, created_at")
    .eq("kind", kind)
    .eq("target_id", id)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toComment);
}

// author_id is filled in by the database (it's always you).
export async function addComment(kind: PostKind, id: string, body: string, replyTo: string | null): Promise<Comment> {
  const text = body.trim();
  if (!text) throw new Error("Write something first.");
  if (text.length > MAX_COMMENT) throw new Error(`Comments can be up to ${MAX_COMMENT} characters.`);
  const { data, error } = await createClient()
    .from("comments")
    .insert({ kind, target_id: id, body: text, reply_to: replyTo })
    .select("id, kind, target_id, author_id, reply_to, body, created_at")
    .single();
  if (error) throw new Error(error.message);
  sendPulse("comment", `${kind}:${id}`);
  return toComment(data as Row);
}

export async function deleteComment(id: string) {
  const { error } = await createClient().from("comments").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
