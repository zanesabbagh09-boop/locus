import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { markStale } from "@/lib/locus/stale";

export type Idea = {
  id: string;
  authorId: string;
  authorName: string;
  field: string;
  body: string; // text with $math$ and $$display math$$
  createdAt: number; // ms since 1970
  buildsOn: string | null; // the paper this idea builds on, if any
};

export const IDEA_MAX_LENGTH = 1000; // must match the database rule

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a database row, checked field by field below
type Row = Record<string, any>;

function toIdea(row: Row): Idea {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    field: row.field,
    body: row.body,
    createdAt: Date.parse(row.created_at),
    buildsOn: row.builds_on ?? null,
  };
}

export const IDEAS_PAGE = 50; // how many listIdeas returns: Discover's first page

// `before`: only ideas shared earlier than this (ms since 1970): the next page, going back in time.
export async function listIdeas(field?: string, before?: number): Promise<Idea[]> {
  let query = createClient()
    .from("ideas")
    .select("id, author_id, author_name, field, body, created_at, builds_on")
    .order("created_at", { ascending: false })
    .limit(IDEAS_PAGE);
  if (field) query = query.eq("field", field);
  if (before) query = query.lt("created_at", new Date(before).toISOString());
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(toIdea);
}

// One person's ideas, newest first.
// How many ideas a field holds (a head request: no rows).
export async function countIdeasInField(field: string): Promise<number> {
  const { count, error } = await createClient().from("ideas").select("id", { count: "exact", head: true }).eq("field", field);
  if (error) throw error;
  return count ?? 0;
}

// How many ideas someone has posted (a head request: no rows).
export async function countIdeasBy(authorId: string): Promise<number> {
  const { count, error } = await createClient().from("ideas").select("id", { count: "exact", head: true }).eq("author_id", authorId);
  if (error) throw error;
  return count ?? 0;
}

export async function listIdeasBy(authorId: string, limit = 200): Promise<Idea[]> {
  const { data, error } = await createClient().from("ideas").select("id, author_id, author_name, field, body, created_at, builds_on").eq("author_id", authorId).order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).map(toIdea);
}

// The ideas that build on any of these papers, newest first.
export async function listIdeasBuildingOn(paperIds: string[], limit = 200): Promise<Idea[]> {
  const unique = [...new Set(paperIds)].slice(0, 200);
  if (unique.length === 0) return [];
  const { data, error } = await createClient().from("ideas").select("id, author_id, author_name, field, body, created_at, builds_on").in("builds_on", unique).order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).map(toIdea);
}

// How many ideas build on one paper: counted by the database, however many there are. null when it can't be told.
export async function countIdeasBuildingOn(paperId: string): Promise<number | null> {
  const { count, error } = await createClient().from("ideas").select("id", { count: "exact", head: true }).eq("builds_on", paperId);
  return error ? null : (count ?? null);
}

// How many ideas build on each paper: { paperId: count }, over the most recent thousand that build on anything.
export async function buildCounts(): Promise<Record<string, number>> {
  const { data, error } = await createClient().from("ideas").select("builds_on").not("builds_on", "is", null).order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const row of data ?? []) if (row.builds_on) counts[row.builds_on] = (counts[row.builds_on] ?? 0) + 1;
  return counts;
}

// Ideas by id, in no particular order (for the library's saved list). Ones that are gone are simply missing.
export async function getIdeasByIds(ids: string[]): Promise<Idea[]> {
  const unique = [...new Set(ids)].slice(0, 200);
  if (unique.length === 0) return [];
  const { data, error } = await createClient().from("ideas").select("id, author_id, author_name, field, body, created_at, builds_on").in("id", unique);
  if (error) throw error;
  return (data ?? []).map(toIdea);
}

// Ideas whose words or author contain `term`, newest first: older ones Discover hasn't loaded (see searchPublications).
export async function searchIdeas(term: string): Promise<Idea[]> {
  if (term.length < 2) return [];
  const pattern = `"*${term}*"`;
  const { data, error } = await createClient()
    .from("ideas")
    .select("id, author_id, author_name, field, body, created_at, builds_on")
    .or(`body.ilike.${pattern},author_name.ilike.${pattern}`)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []).map(toIdea);
}

export async function postIdea(body: string, field: string, buildsOn: string | null = null): Promise<Idea> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error("Sign in to share an idea.");

  const text = body.trim();
  if (!text) throw new Error("Write something first.");
  if (text.length > IDEA_MAX_LENGTH) throw new Error(`Ideas are limited to ${IDEA_MAX_LENGTH} characters.`);
  if (!field) throw new Error("Choose a field.");

  // Byline: the name from the Google account, or the part of the email before the @.
  const authorName =
    (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "Anonymous";

  const { data, error } = await supabase
    .from("ideas")
    .insert({ author_name: authorName, field, body: text, builds_on: buildsOn })
    .select("id, author_id, author_name, field, body, created_at, builds_on")
    .single();
  if (error) throw error;
  sendPulse("idea", String(data.id)); // (open maps of everything see a spark)
  return toIdea(data);
}

export async function deleteIdea(id: string): Promise<void> {
  const { error } = await createClient().from("ideas").delete().eq("id", id);
  if (error) throw error;
  markStale();
}