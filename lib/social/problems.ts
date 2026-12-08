import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// Open problems. Whoever shares an idea can pose it as a problem: it gets a number, keeps it, and hangs on
// \problems as open until its poser marks it proved or refuted and names the paper that settled it.
// One table (run once in Supabase's SQL editor):
//
//   create table if not exists problems (
//     no bigint generated always as identity primary key,
//     idea_id uuid not null unique references ideas (id) on delete cascade,
//     author_id uuid not null default auth.uid() references auth.users on delete cascade,
//     status text not null default 'open' check (status in ('open', 'proved', 'refuted')),
//     solved_by uuid references publications (id) on delete set null,
//     settled_at timestamptz,
//     created_at timestamptz not null default now()
//   );
//   alter table problems enable row level security;
//   create policy "problems: anyone can read" on problems for select using (true);
//   create policy "problems: pose your own idea" on problems for insert
//     with check (auth.uid() = author_id and exists (select 1 from ideas i where i.id = idea_id and i.author_id = auth.uid()));
//   create policy "problems: settle your own" on problems for update using (auth.uid() = author_id) with check (auth.uid() = author_id);
//   create policy "problems: withdraw your own" on problems for delete using (auth.uid() = author_id);
//
// Until the table exists, listProblems answers null and the site simply shows no problems.

export type ProblemStatus = "open" | "proved" | "refuted";
export type Problem = {
  no: number; // "Problem 7": given once, never reused
  ideaId: string; // the statement is an idea, so it's discussed and endorsed like any other
  authorId: string;
  status: ProblemStatus;
  solvedBy: string | null; // the paper that settled it
  settledAt: number | null;
  posedAt: number;
};
export const PROBLEM_COLORS: Record<ProblemStatus, string> = { open: "#b58900", proved: "#859900", refuted: "#dc322f" };

const COLUMNS = "no, idea_id, author_id, status, solved_by, settled_at, created_at";
type Row = { no: number; idea_id: string; author_id: string; status: string; solved_by: string | null; settled_at: string | null; created_at: string };
const toProblem = (r: Row): Problem => ({
  no: Number(r.no),
  ideaId: r.idea_id,
  authorId: r.author_id,
  status: r.status === "proved" || r.status === "refuted" ? r.status : "open",
  solvedBy: r.solved_by ?? null,
  settledAt: r.settled_at ? Date.parse(r.settled_at) : null,
  posedAt: Date.parse(r.created_at),
});

// Every problem, lowest number first. null: there's no table yet.
export async function listProblems(): Promise<Problem[] | null> {
  if (knownMissing("problems")) return null;
  const { data, error } = await createClient().from("problems").select(COLUMNS).order("no", { ascending: true }).limit(500);
  if (noTable(error)) return rememberMissing("problems"), null;
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toProblem);
}

// Pose one of your own ideas as an open problem.
export async function poseProblem(ideaId: string): Promise<Problem> {
  const { data, error } = await createClient().from("problems").insert({ idea_id: ideaId }).select(COLUMNS).single();
  if (noTable(error)) throw new Error("Open problems aren't set up on this site yet.");
  if (error || !data) throw error ?? new Error("That couldn't be posed.");
  sendPulse("problem", String((data as Row).no));
  return toProblem(data as Row);
}

// Mark your problem proved or refuted by a paper, or open again (paperId: null).
export async function settleProblem(no: number, status: ProblemStatus, paperId: string | null): Promise<Problem> {
  const open = status === "open";
  const { data, error } = await createClient()
    .from("problems")
    .update({ status, solved_by: open ? null : paperId, settled_at: open ? null : new Date().toISOString() })
    .eq("no", no)
    .select(COLUMNS)
    .single();
  if (error || !data) throw error ?? new Error("That couldn't be saved.");
  if (!open) sendPulse("settled", String(no));
  return toProblem(data as Row);
}

// Take your problem off the wall. The idea it states stays where it is.
export async function withdrawProblem(no: number): Promise<void> {
  const { error } = await createClient().from("problems").delete().eq("no", no);
  if (error) throw error;
}

// The slug in a link to a paper: "https://locus.pub/p/a-proof-of-x?replay" → "a-proof-of-x". A bare slug is kept.
export function slugFromLink(text: string): string | null {
  const t = text.trim();
  const slug = /\/p\/([a-z0-9-]{1,120})/i.exec(t)?.[1] ?? (/^[a-z0-9-]{1,120}$/i.test(t) ? t : null);
  return slug ? slug.toLowerCase() : null;
}
