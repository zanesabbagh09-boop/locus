// Discussion under papers and ideas. A reply (reply_to) can answer a comment or another reply; they are shown one level deep, like Substack.
import { readDate } from "@/lib/date";
import { createClient } from "@/lib/supabase/client";
import { knownMissing, noFunction, rememberMissing } from "@/lib/supabase/missing";
import { withoutInvisible } from "@/lib/tex/plainText";
import { sendPulse } from "@/lib/social/pulse";
import { postKey, type PostKind } from "@/lib/social/endorse";

export type Comment = { id: string; kind: PostKind; targetId: string; authorId: string; replyTo: string | null; body: string; createdAt: number; editedAt: number | null };
export const MAX_COMMENT = 2000;

type Row = { id: string; kind: string; target_id: string; author_id: string; reply_to: string | null; body: string; created_at: string; edited_at?: string | null };
const toComment = (r: Row): Comment => ({
  id: r.id,
  kind: r.kind as PostKind,
  targetId: r.target_id,
  authorId: r.author_id,
  replyTo: r.reply_to,
  body: r.body,
  createdAt: readDate(r.created_at),
  editedAt: r.edited_at ? readDate(r.edited_at) : null,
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

// edited_at came later (supabase/migrations/20261226000200_editing_and_threads.sql), and with it the right to edit.
const COLUMNS = "id, kind, target_id, author_id, reply_to, body, created_at";
const EDITED = "comments.edited_at";
export const commentsCanBeEdited = () => !knownMissing(EDITED); // (known once a discussion has been read)

export async function listComments(kind: PostKind, id: string): Promise<Comment[]> {
  const ask = (columns: string) => createClient().from("comments").select(columns).eq("kind", kind).eq("target_id", id).order("created_at", { ascending: true }).limit(500);
  let { data, error } = await ask(knownMissing(EDITED) ? COLUMNS : `${COLUMNS}, edited_at`);
  if (error && /edited_at/.test(error.message ?? "")) {
    rememberMissing(EDITED);
    ({ data, error } = await ask(COLUMNS));
  }
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).map(toComment);
}

// author_id is filled in by the database (it's always you).
export async function addComment(kind: PostKind, id: string, body: string, replyTo: string | null): Promise<Comment> {
  const text = withoutInvisible(body).trim();
  if (!text) throw new Error("Write something first.");
  if (text.length > MAX_COMMENT) throw new Error(`Comments can be up to ${MAX_COMMENT} characters.`);
  const { data, error } = await createClient()
    .from("comments")
    .insert({ kind, target_id: id, body: text, reply_to: replyTo })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  sendPulse("comment", `${kind}:${id}`);
  return toComment(data as Row);
}

export async function editComment(id: string, body: string): Promise<Comment> {
  const text = withoutInvisible(body).trim();
  if (!text) throw new Error("Write something first.");
  const { data, error } = await createClient().from("comments").update({ body: text.slice(0, MAX_COMMENT) }).eq("id", id).select(`${COLUMNS}, edited_at`).single();
  if (error) throw new Error(error.message);
  return toComment(data as unknown as Row);
}

export async function deleteComment(id: string) {
  const { error } = await createClient().from("comments").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
