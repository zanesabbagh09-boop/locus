import { createClient } from "@/lib/supabase/client";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// The scriptorium: sittings in the editor's focus mode, timed by a candle. Each sealed sitting is kept as a
// ring (how long it was, how many words it added, when it ended) and drawn on the writer's profile like the
// rings of a tree. Nothing about what was written is kept.
// One table (run once in Supabase's SQL editor):
//
//   create table if not exists writing_sessions (
//     id uuid primary key default gen_random_uuid(),
//     user_id uuid not null default auth.uid() references auth.users on delete cascade,
//     minutes int not null check (minutes between 1 and 600),
//     words int not null default 0 check (words between 0 and 100000),
//     ended_at timestamptz not null default now()
//   );
//   create index if not exists writing_sessions_by_user on writing_sessions (user_id, ended_at);
//   alter table writing_sessions enable row level security;
//   create policy "sessions: anyone can read" on writing_sessions for select using (true);
//   create policy "sessions: record your own" on writing_sessions for insert with check (auth.uid() = user_id);
//   create policy "sessions: remove your own" on writing_sessions for delete using (auth.uid() = user_id);
//
// Until the table exists (and for anyone signed out), sittings are kept in this browser only.

export type WritingSession = { minutes: number; words: number; endedAt: number };
export const MIN_SESSION = 5; // minutes: a shorter sitting isn't sealed
const LOCAL = "locus-sessions";
const KEEP = 400;

const clean = (v: unknown): WritingSession | null => {
  const r = v as Partial<WritingSession> | null;
  const minutes = Math.round(Number(r?.minutes));
  const endedAt = Number(r?.endedAt);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600 || !Number.isFinite(endedAt)) return null;
  return { minutes, words: Math.min(100000, Math.max(0, Math.round(Number(r?.words) || 0))), endedAt };
};

// The sittings kept in this browser, oldest first.
export function localSessions(): WritingSession[] {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL) ?? "[]");
    return Array.isArray(list) ? list.flatMap((x) => clean(x) ?? []) : [];
  } catch {
    return [];
  }
}

// Seal a sitting: on your profile when you're signed in and the table exists, otherwise in this browser.
export async function recordSession(minutes: number, words: number, endedAt: number): Promise<"profile" | "browser"> {
  const session = clean({ minutes, words, endedAt });
  if (!session) throw new Error("That sitting was too short to keep.");
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    if (data.session && !knownMissing("writing_sessions")) {
      const { error } = await supabase.from("writing_sessions").insert({ minutes: session.minutes, words: session.words, ended_at: new Date(session.endedAt).toISOString() });
      if (!error) return "profile";
      if (noTable(error)) rememberMissing("writing_sessions");
    }
  } catch {
    // offline, or no table: keep it here
  }
  try {
    localStorage.setItem(LOCAL, JSON.stringify([...localSessions(), session].slice(-KEEP)));
  } catch {
    // no storage: the sitting still happened
  }
  return "browser";
}

// Someone's sealed sittings, oldest first. null: there's no table yet.
export async function listSessions(userId: string): Promise<WritingSession[] | null> {
  if (knownMissing("writing_sessions")) return null;
  const { data, error } = await createClient().from("writing_sessions").select("minutes, words, ended_at").eq("user_id", userId).order("ended_at", { ascending: true }).limit(KEEP);
  if (noTable(error)) return rememberMissing("writing_sessions"), null;
  if (error) throw error;
  return (data ?? []).flatMap((r) => clean({ minutes: r.minutes, words: r.words, endedAt: Date.parse(r.ended_at) }) ?? []);
}

// Every sealed sitting, anyone's (for the map of everything).
export async function listAllSessions(): Promise<(WritingSession & { userId: string })[]> {
  if (knownMissing("writing_sessions")) return [];
  const { data, error } = await createClient().from("writing_sessions").select("user_id, minutes, words, ended_at").order("ended_at", { ascending: true }).limit(5000);
  if (error) return noTable(error) ? (rememberMissing("writing_sessions"), []) : [];
  return (data ?? []).flatMap((r) => {
    const s = clean({ minutes: r.minutes, words: r.words, endedAt: Date.parse(r.ended_at) });
    return s ? [{ ...s, userId: String(r.user_id) }] : [];
  });
}

// "9 h 20 min", "45 min".
export function spanOf(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}
