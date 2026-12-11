import { createClient } from "@/lib/supabase/client";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// Credence: how likely each person thinks an open problem's statement is true, from 0 to 100.
// One number per person per problem, changeable any time while the problem is open. The wall shows the
// room's spread and its middle. The table is in supabase/migrations/20261203000000_academy.sql.

export type Credence = { problemNo: number; userId: string; credence: number };

// Everyone's credences, for every problem. null: not set up yet.
export async function listCredences(): Promise<Credence[] | null> {
  if (knownMissing("problem_credences")) return null;
  const { data, error } = await createClient().from("problem_credences").select("problem_no, user_id, credence").limit(5000);
  if (noTable(error)) return rememberMissing("problem_credences"), null;
  if (error) throw error;
  return (data ?? []).map((r) => ({ problemNo: Number(r.problem_no), userId: String(r.user_id), credence: Math.min(100, Math.max(0, Number(r.credence))) }));
}
export async function setCredence(problemNo: number, credence: number): Promise<void> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Sign in to say what you think.");
  const { error } = await supabase
    .from("problem_credences")
    .upsert({ problem_no: problemNo, user_id: data.session.user.id, credence: Math.round(Math.min(100, Math.max(0, credence))), updated_at: new Date().toISOString() });
  if (error) throw error;
}

// The middle of the room.
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}
