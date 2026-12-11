import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { markStale } from "@/lib/locus/stale";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// Reading lists: a public, ordered syllabus of papers on locus that anyone signed in can make ("start here,
// then this, then this"), each paper with an optional line on why it's there. On the map of everything a
// list is a vine from paper to paper. Two tables (supabase/migrations/20261204000000_garden.sql); until they exist, lists are off.

export type ReadingList = {
  id: string;
  slug: string; // /l/<slug>
  title: string;
  about: string;
  ownerId: string;
  ownerName: string;
  createdAt: number;
  paperIds: string[]; // in reading order
  notes: Record<string, string>; // paper id → why it's on the list
};
export const LIST_LIMITS = { title: 90, about: 600, note: 280, papers: 60, perPerson: 20 };

const L = "id, slug, title, about, owner_id, owner_name, created_at";
const I = "list_id, publication_id, position, note";
type Row = Record<string, unknown>;
type Item = { list_id: string; publication_id: string; position: number; note: string };
const off = (error: { code?: string; message?: string } | null) => (noTable(error) ? (rememberMissing("reading_lists"), true) : false);
const toList = (r: Row, items: Item[]): ReadingList => {
  const mine = items.filter((i) => i.list_id === r.id).sort((a, b) => a.position - b.position);
  return {
    id: String(r.id),
    slug: String(r.slug),
    title: String(r.title ?? ""),
    about: String(r.about ?? ""),
    ownerId: String(r.owner_id),
    ownerName: String(r.owner_name ?? ""),
    createdAt: Date.parse(String(r.created_at)),
    paperIds: mine.map((i) => i.publication_id),
    notes: Object.fromEntries(mine.filter((i) => i.note).map((i) => [i.publication_id, i.note])),
  };
};
// "Where to start with fixed points" → "where-to-start-with-fixed-points-3f9a" (the tail keeps two alike apart).
export const listSlug = (title: string) =>
  `${
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 56) || "list"
  }-${Math.random().toString(16).slice(2, 6)}`;

async function itemsOf(ids: string[]): Promise<Item[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createClient().from("reading_list_items").select(I).in("list_id", ids).order("position", { ascending: true }).limit(4000);
  if (error) return off(error), [];
  return (data ?? []) as Item[];
}

// Every list, newest first (or one person's). null: lists aren't set up yet.
export async function listReadingLists(ownerId?: string): Promise<ReadingList[] | null> {
  if (knownMissing("reading_lists")) return null;
  let query = createClient().from("reading_lists").select(L).order("created_at", { ascending: false }).limit(300);
  if (ownerId) query = query.eq("owner_id", ownerId);
  const { data, error } = await query;
  if (off(error)) return null;
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const items = await itemsOf(rows.map((r) => String(r.id)));
  return rows.map((r) => toList(r, items));
}
export async function getReadingList(slug: string): Promise<ReadingList | null> {
  if (knownMissing("reading_lists")) return null;
  const { data, error } = await createClient().from("reading_lists").select(L).eq("slug", slug).maybeSingle();
  if (off(error)) return null;
  if (error) throw error;
  return data ? toList(data as Row, await itemsOf([String((data as Row).id)])) : null;
}
// The lists a paper is on.
export async function listsWith(paperId: string): Promise<ReadingList[]> {
  if (knownMissing("reading_lists")) return [];
  const { data, error } = await createClient().from("reading_list_items").select("list_id").eq("publication_id", paperId).limit(50);
  if (error) return off(error), [];
  const ids = [...new Set(((data ?? []) as { list_id: string }[]).map((r) => r.list_id))];
  if (ids.length === 0) return [];
  const { data: rows } = await createClient().from("reading_lists").select(L).in("id", ids);
  const items = await itemsOf(ids);
  return ((rows ?? []) as Row[]).map((r) => toList(r, items));
}

export async function startReadingList(title: string, about: string): Promise<ReadingList> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error("Sign in to start a reading list.");
  const name = title.replace(/\s+/g, " ").trim();
  if (name.length < 3) throw new Error("Give it a title of at least three letters.");
  const ownerName = (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "Anonymous";
  const { data, error } = await supabase
    .from("reading_lists")
    .insert({ slug: listSlug(name), title: name.slice(0, LIST_LIMITS.title), about: about.trim().slice(0, LIST_LIMITS.about), owner_name: ownerName.slice(0, 80) })
    .select(L)
    .single();
  if (noTable(error)) throw new Error("Reading lists aren't set up on this site yet.");
  if (error && /row-level security/i.test(error.message ?? "")) throw new Error(`One person can keep ${LIST_LIMITS.perPerson} lists at most.`);
  if (error || !data) throw error ?? new Error("The list couldn't be started.");
  sendPulse("list", String((data as Row).id));
  return toList(data as Row, []);
}
export async function updateReadingList(id: string, change: { title?: string; about?: string }): Promise<void> {
  const row: Row = { updated_at: new Date().toISOString() };
  if (change.title !== undefined) row.title = change.title.replace(/\s+/g, " ").trim().slice(0, LIST_LIMITS.title);
  if (change.about !== undefined) row.about = change.about.trim().slice(0, LIST_LIMITS.about);
  const { error } = await createClient().from("reading_lists").update(row).eq("id", id);
  if (error) throw error;
}
export async function deleteReadingList(id: string): Promise<void> {
  const { error } = await createClient().from("reading_lists").delete().eq("id", id);
  if (error) throw error;
  markStale();
}
// Put a paper at the end of one of your lists.
export async function addToList(list: ReadingList, paperId: string, note = ""): Promise<void> {
  if (list.paperIds.includes(paperId)) return;
  if (list.paperIds.length >= LIST_LIMITS.papers) throw new Error(`A list holds ${LIST_LIMITS.papers} papers at most.`);
  const { error } = await createClient()
    .from("reading_list_items")
    .insert({ list_id: list.id, publication_id: paperId, position: list.paperIds.length, note: note.trim().slice(0, LIST_LIMITS.note) });
  if (error && error.code !== "23505") throw error;
  markStale();
}
export async function removeFromList(listId: string, paperId: string): Promise<void> {
  const { error } = await createClient().from("reading_list_items").delete().eq("list_id", listId).eq("publication_id", paperId);
  if (error) throw error;
  markStale();
}
export async function noteOnList(listId: string, paperId: string, note: string): Promise<void> {
  const { error } = await createClient().from("reading_list_items").update({ note: note.trim().slice(0, LIST_LIMITS.note) }).eq("list_id", listId).eq("publication_id", paperId);
  if (error) throw error;
}
// Save a new order (each paper's place is written again).
export async function reorderList(listId: string, paperIds: string[]): Promise<void> {
  const supabase = createClient();
  const results = await Promise.all(paperIds.map((paperId, position) => supabase.from("reading_list_items").update({ position }).eq("list_id", listId).eq("publication_id", paperId)));
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
  markStale();
}
