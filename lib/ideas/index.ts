import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { nameToSign } from "@/lib/profile/name";
import { markStale } from "@/lib/locus/stale";
import { withoutInvisible } from "@/lib/tex/plainText";
import { signedInTo } from "@/lib/wrong";
import { knownMissing, rememberMissing } from "@/lib/supabase/missing";

export type Idea = {
  id: string;
  authorId: string;
  authorName: string;
  field: string;
  body: string; // text with $math$ and $$display math$$
  createdAt: number; // ms since 1970
  buildsOn: string | null; // the paper this idea builds on, if any
  buildsOnIdea?: string | null; // or the idea
  editedAt?: number | null; // when its words were last changed
};

export const IDEA_MAX_LENGTH = 1000; // must match the database rule

// An idea that builds on another idea says so in its own text, as a last line: \buildson{<the idea's id>}. The line is
// taken off before anybody sees it. (A table that knows only papers can keep it that way, today and without a change;
// the database reads the same line to hold to blocks: supabase/migrations/20261226000200_editing_and_threads.sql.)
const ON_IDEA = /\s*\\buildson\{([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\}\s*$/i;
export function splitIdea(body: string): { text: string; on: string | null } {
  const m = ON_IDEA.exec(body);
  return m ? { text: body.slice(0, m.index), on: m[1].toLowerCase() } : { text: body, on: null };
}
const onIdea = (id: string) => `\n\\buildson{${id}}`;
export const IDEA_ON_IDEA_MAX = IDEA_MAX_LENGTH - onIdea("0".repeat(36)).length; // (what's left for the words)

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a database row, checked field by field below
type Row = Record<string, any>;

function toIdea(row: Row): Idea {
  const { text, on } = splitIdea(row.body);
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    field: row.field,
    body: text,
    createdAt: Date.parse(row.created_at),
    buildsOn: row.builds_on ?? null,
    buildsOnIdea: on,
    editedAt: row.edited_at ? Date.parse(row.edited_at) : null,
  };
}

// The columns every list asks for. edited_at came later: a database without it is asked once, then left alone.
const COLUMNS = "id, author_id, author_name, field, body, created_at, builds_on";
const EDITED = "ideas.edited_at";
async function read(ask: (columns: string) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<Idea[]> {
  let { data, error } = await ask(knownMissing(EDITED) ? COLUMNS : `${COLUMNS}, edited_at`);
  if (error && /edited_at/.test(error.message ?? "")) {
    rememberMissing(EDITED);
    ({ data, error } = await ask(COLUMNS));
  }
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toIdea);
}
export const ideasCanBeEdited = () => !knownMissing(EDITED); // (known once a list has been read)

export const IDEAS_PAGE = 50; // how many listIdeas returns: Discover's first page

// `before`: only ideas shared earlier than this (ms since 1970): the next page, going back in time.
export async function listIdeas(field?: string, before?: number): Promise<Idea[]> {
  return read((columns) => {
    let query = createClient().from("ideas").select(columns).order("created_at", { ascending: false }).limit(IDEAS_PAGE);
    if (field) query = query.eq("field", field);
    if (before) query = query.lt("created_at", new Date(before).toISOString());
    return query;
  });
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
  return read((columns) => createClient().from("ideas").select(columns).eq("author_id", authorId).order("created_at", { ascending: false }).limit(limit));
}

// The ideas that build on any of these papers, newest first.
export async function listIdeasBuildingOn(paperIds: string[], limit = 200): Promise<Idea[]> {
  const unique = [...new Set(paperIds)].slice(0, 200);
  if (unique.length === 0) return [];
  return read((columns) => createClient().from("ideas").select(columns).in("builds_on", unique).order("created_at", { ascending: false }).limit(limit));
}

// The ideas that build on any of these ideas, newest first.
export async function listIdeasBuildingOnIdeas(ideaIds: string[], limit = 100): Promise<Idea[]> {
  const unique = [...new Set(ideaIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 60); // (each one is a pattern in the address)
  if (unique.length === 0) return [];
  const found = await read((columns) =>
    createClient().from("ideas").select(columns).or(unique.map((id) => `body.like."*buildson{${id}}*"`).join(",")).order("created_at", { ascending: false }).limit(limit),
  );
  return found.filter((i) => i.buildsOnIdea && unique.includes(i.buildsOnIdea));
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
  return read((columns) => createClient().from("ideas").select(columns).in("id", unique));
}

// Ideas whose words or author contain `term`, newest first: older ones Discover hasn't loaded (see searchPublications).
export async function searchIdeas(term: string): Promise<Idea[]> {
  if (term.length < 2) return [];
  const pattern = `"*${term}*"`;
  return read((columns) =>
    createClient().from("ideas").select(columns).or(`body.ilike.${pattern},author_name.ilike.${pattern}`).order("created_at", { ascending: false }).limit(30),
  );
}

export async function postIdea(body: string, field: string, on: { paper?: string | null; idea?: string | null } = {}): Promise<Idea> {
  const supabase = createClient();
  await signedInTo("share an idea");

  const text = withoutInvisible(splitIdea(body).text).trim();
  const most = on.idea ? IDEA_ON_IDEA_MAX : IDEA_MAX_LENGTH;
  if (!text) throw new Error("Write something first.");
  if (text.length > most) throw new Error(`Ideas are limited to ${most} characters.`);
  if (!field) throw new Error("Choose a field.");

  const authorName = await nameToSign();

  const { data, error } = await supabase
    .from("ideas")
    .insert({ author_name: authorName, field, body: on.idea ? text + onIdea(on.idea) : text, builds_on: on.paper ?? null })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  sendPulse("idea", String(data.id));
  return toIdea(data);
}

// Change an idea's words. What it builds on, its field and its date stay.
export async function editIdea(idea: Idea, body: string): Promise<Idea> {
  await signedInTo("change an idea");
  const text = withoutInvisible(splitIdea(body).text).trim();
  if (!text) throw new Error("Write something first.");
  const { data, error } = await createClient()
    .from("ideas")
    .update({ body: idea.buildsOnIdea ? text + onIdea(idea.buildsOnIdea) : text })
    .eq("id", idea.id)
    .select(`${COLUMNS}, edited_at`)
    .single();
  if (error) throw error;
  markStale();
  return toIdea(data);
}

export async function deleteIdea(id: string): Promise<void> {
  const { error } = await createClient().from("ideas").delete().eq("id", id);
  if (error) throw error;
  markStale();
}