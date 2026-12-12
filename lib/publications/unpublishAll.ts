// "Unpublish all my papers" (\settings → \danger): every paper you've published is marked unpublished_at, which
// hides it from everyone but you (supabase/migrations/20261213000200_unpublish.sql). Nothing is deleted: rows,
// PDFs and versions stay, and publishing a paper again clears the mark (publishDocument).
import { createClient } from "@/lib/supabase/client";
import { markStale } from "@/lib/locus/stale";

const missing = (error: { code?: string; message?: string } | null) => !!error && (error.code === "42703" || /unpublished_at/.test(error.message ?? ""));

// How many of yours are up. Throws when the database doesn't have the mark yet.
export async function countLive(me: string): Promise<number> {
  const { count, error } = await createClient().from("publications").select("id", { count: "exact", head: true }).eq("author_id", me).is("unpublished_at", null);
  if (missing(error)) throw new Error("unavailable");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function unpublishAll(me: string): Promise<void> {
  const { error } = await createClient().from("publications").update({ unpublished_at: new Date().toISOString() }).eq("author_id", me).is("unpublished_at", null);
  if (error) throw new Error(missing(error) ? "Not set up on this server yet." : error.message);
  markStale();
}
