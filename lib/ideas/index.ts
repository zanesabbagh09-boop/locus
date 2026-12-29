import { readDate } from "@/lib/date";
import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { nameToSign } from "@/lib/profile/name";
import { markStale } from "@/lib/locus/stale";
import { withoutInvisible } from "@/lib/tex/plainText";
import { plainOf, readRich } from "@/lib/ideas/rich";
import { fieldFromSlug, fieldSlug } from "@/lib/fields";
import { signedInTo } from "@/lib/wrong";
import { knownMissing, rememberMissing } from "@/lib/supabase/missing";

export type Idea = {
  id: string;
  authorId: string;
  authorName: string;
  field: string;
  fields?: string[]; // all of them, when it's in several (fieldsOf, lib/fields.ts)
  body: string; // text with $math$ and $$display math$$
  rich?: string; // the same words with their looks (rich.ts), when they have any: `body` is without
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
// Its fields, when there are several, are kept the same way, just before it: \fields{biology,physics}. (The first is in the
// field column as well, as it always was.)
const IN_FIELDS = /\s*\\fields\{([a-z,-]*)\}\s*$/;
export function splitIdea(body: string): { text: string; rich?: string; on: string | null; fields: string[] } {
  const m = ON_IDEA.exec(body);
  const said = m ? body.slice(0, m.index) : body;
  const f = IN_FIELDS.exec(said);
  const raw = f ? said.slice(0, f.index) : said;
  const text = plainOf(readRich(raw));
  return { text, ...(text === raw ? {} : { rich: raw }), on: m ? m[1].toLowerCase() : null, fields: f ? f[1].split(",").flatMap((slug) => fieldFromSlug(slug) ?? []) : [] };
}
const fieldsLine = (fields: string[]) => (fields.length > 1 ? `\n\\fields{${fields.map(fieldSlug).join(",")}}` : "");
export const ideaMax = (fields: string[]) => IDEA_MAX_LENGTH - fieldsLine(fields).length; // (what's left for the words)
// In a field: its own, or one of several. (A pattern: whoever asks looks again, with fieldsOf.)
const inField = (field: string) => `field.eq."${field}",body.like."*fields{*${fieldSlug(field)}*}*"`;
const onIdea = (id: string) => `\n\\buildson{${id}}`;
export const IDEA_ON_IDEA_MAX = IDEA_MAX_LENGTH - onIdea("0".repeat(36)).length; // (what's left for the words)

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a database row, checked field by field below
type Row = Record<string, any>;

function toIdea(row: Row): Idea {
  const { text, rich, on, fields } = splitIdea(row.body);
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: row.author_name,
    field: row.field,
    ...(fields.length > 1 ? { fields } : {}),
    body: text,
    ...(rich ? { rich } : {}),
    createdAt: readDate(row.created_at),
    buildsOn: row.builds_on ?? null,
    buildsOnIdea: on,
    editedAt: row.edited_at ? readDate(row.edited_at) : null,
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
    if (field) query = query.or(inField(field));
    if (before) query = query.lt("created_at", new Date(before).toISOString());
    return query;
  });
}

// One person's ideas, newest first.
// How many ideas a field holds (a head request: no rows).
export async function countIdeasInField(field: string): Promise<number> {
  const { count, error } = await createClient().from("ideas").select("id", { count: "exact", head: true }).or(inField(field));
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

export async function postIdea(body: string, into: string | string[], on: { paper?: string | null; idea?: string | null } = {}): Promise<Idea> {
  const supabase = createClient();
  await signedInTo("share an idea");

  const { text: words, rich } = splitIdea(body);
  const text = words.trim() && withoutInvisible(rich ?? words).trim();
  const fields = [into].flat();
  const field = fields[0];
  const most = (on.idea ? IDEA_ON_IDEA_MAX : IDEA_MAX_LENGTH) - fieldsLine(fields).length;
  if (!text) throw new Error("Write something first.");
  if (text.length > most) throw new Error(`Ideas are limited to ${most} characters.`);
  if (!field) throw new Error("Choose a field.");

  const authorName = await nameToSign();

  const { data, error } = await supabase
    .from("ideas")
    .insert({ author_name: authorName, field, body: text + fieldsLine(fields) + (on.idea ? onIdea(on.idea) : ""), builds_on: on.paper ?? null })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  sendPulse("idea", String(data.id));
  return toIdea(data);
}

// Change an idea's words. What it builds on, its field and its date stay.
export async function editIdea(idea: Idea, body: string): Promise<Idea> {
  await signedInTo("change an idea");
  const { text: words, rich } = splitIdea(body);
  const text = words.trim() && withoutInvisible(rich ?? words).trim();
  if (!text) throw new Error("Write something first.");
  const most = (idea.buildsOnIdea ? IDEA_ON_IDEA_MAX : IDEA_MAX_LENGTH) - fieldsLine(idea.fields ?? []).length;
  if (text.length > most) throw new Error(`Ideas are limited to ${most} characters.`);
  const { data, error } = await createClient()
    .from("ideas")
    .update({ body: text + fieldsLine(idea.fields ?? []) + (idea.buildsOnIdea ? onIdea(idea.buildsOnIdea) : "") })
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