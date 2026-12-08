import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// Marginalia: short notes readers leave in the margins of a paper, each pinned to a spot on a page.
// Short on purpose (Fermat's margin was too narrow too). Anyone can read them; you can erase your own,
// and a paper's author can erase any note on their paper.
// One table (run once in Supabase's SQL editor):
//
//   create table if not exists margin_notes (
//     id uuid primary key default gen_random_uuid(),
//     publication_id uuid not null references publications (id) on delete cascade,
//     author_id uuid not null default auth.uid() references auth.users on delete cascade,
//     author_name text not null check (char_length(author_name) between 1 and 80),
//     page int not null check (page between 1 and 2000),
//     y real not null check (y >= 0 and y <= 1),
//     body text not null check (char_length(body) between 1 and 140),
//     created_at timestamptz not null default now()
//   );
//   create index if not exists margin_notes_by_paper on margin_notes (publication_id);
//   alter table margin_notes enable row level security;
//   create policy "margin notes: anyone can read" on margin_notes for select using (true);
//   create policy "margin notes: write your own" on margin_notes for insert with check (auth.uid() = author_id);
//   create policy "margin notes: erase your own, or any on your paper" on margin_notes for delete
//     using (auth.uid() = author_id or exists (select 1 from publications p where p.id = publication_id and p.author_id = auth.uid()));
//
// Until the table exists, listMarginNotes answers null and the margins stay closed.

export const MARGIN_MAX = 140; // must match the database rule
export const MARGIN_PER_PAPER = 300; // how many a paper shows

export type MarginNote = {
  id: string;
  paperId: string;
  authorId: string;
  authorName: string;
  page: number; // from 1
  y: number; // how far down the page, 0 (top) to 1 (bottom)
  body: string; // text with $math$
  createdAt: number;
};

const COLUMNS = "id, publication_id, author_id, author_name, page, y, body, created_at";
type Row = { id: string; publication_id: string; author_id: string; author_name: string; page: number; y: number; body: string; created_at: string };
const toNote = (r: Row): MarginNote => ({
  id: r.id,
  paperId: r.publication_id,
  authorId: r.author_id,
  authorName: r.author_name,
  page: Number(r.page),
  y: Math.min(1, Math.max(0, Number(r.y))),
  body: String(r.body ?? "").slice(0, MARGIN_MAX),
  createdAt: Date.parse(r.created_at),
});

// A paper's notes, oldest first. null: there's no table yet.
export async function listMarginNotes(paperId: string): Promise<MarginNote[] | null> {
  if (knownMissing("margin_notes")) return null;
  const { data, error } = await createClient().from("margin_notes").select(COLUMNS).eq("publication_id", paperId).order("created_at", { ascending: true }).limit(MARGIN_PER_PAPER);
  if (noTable(error)) return rememberMissing("margin_notes"), null;
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toNote);
}

// Every note: which paper, who, when (for the map of everything).
export async function listAllMarginNotes(): Promise<{ paperId: string; authorId: string; createdAt: number }[]> {
  if (knownMissing("margin_notes")) return [];
  const { data, error } = await createClient().from("margin_notes").select("publication_id, author_id, created_at").limit(5000);
  if (error) return noTable(error) ? (rememberMissing("margin_notes"), []) : [];
  return (data ?? []).map((r) => ({ paperId: String(r.publication_id), authorId: String(r.author_id), createdAt: Date.parse(String(r.created_at)) }));
}

export async function addMarginNote(paperId: string, page: number, y: number, body: string): Promise<MarginNote> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error("Sign in to write in the margin.");
  const text = body.replace(/\s+/g, " ").trim();
  if (!text) throw new Error("Write something first.");
  if (text.length > MARGIN_MAX) throw new Error("This margin is too narrow to contain it.");
  const authorName = (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "Anonymous";
  const { data, error } = await supabase
    .from("margin_notes")
    .insert({ publication_id: paperId, author_name: authorName.slice(0, 80), page, y: Math.round(Math.min(1, Math.max(0, y)) * 10000) / 10000, body: text })
    .select(COLUMNS)
    .single();
  if (error || !data) throw error ?? new Error("The note couldn't be written.");
  sendPulse("note", paperId);
  return toNote(data as Row);
}

export async function deleteMarginNote(id: string): Promise<void> {
  const { error } = await createClient().from("margin_notes").delete().eq("id", id);
  if (error) throw error;
}
