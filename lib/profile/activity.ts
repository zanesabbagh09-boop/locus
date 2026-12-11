// What someone did on locus, day by day, for the calendar on their profile (components/WritingCalendar.tsx).
// Anyone sees what's public: the papers they published, the ideas they shared, the comments they left (replies are
// comments too). Only they see the days they spent drafting: their sittings in the editor and the days their drafts
// were started and last changed. Those are asked for only when it's their own profile (and drafts can't be read by
// anyone else anyway).
import { createClient } from "@/lib/supabase/client";

export type Day = { papers: number; ideas: number; comments: number; drafting: boolean };
export type Activity = { days: Map<string, Day>; since: number };

const DAY = 86_400_000;
// A day's key, in the reader's own time zone: "2026-03-14".
export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const contributions = (d: Day | undefined) => (d ? d.papers + d.ideas + d.comments : 0);

async function times(table: string, column: string, who: string, owner: string, since: string): Promise<number[]> {
  const { data, error } = await createClient().from(table).select(column).eq(owner, who).gte(column, since).limit(5000);
  if (error) return []; // (a table that isn't there yet, or can't be read: nothing from it)
  return ((data ?? []) as unknown as Record<string, string>[]).map((r) => Date.parse(r[column])).filter(Number.isFinite);
}

export async function loadActivity(who: string, own: boolean, now = Date.now()): Promise<Activity> {
  const since = now - 371 * DAY; // (53 weeks: the calendar's first column can start before a year ago)
  const from = new Date(since).toISOString();
  const [papers, ideas, comments, sittings, drafts] = await Promise.all([
    times("publications", "published_at", who, "author_id", from),
    times("ideas", "created_at", who, "author_id", from),
    times("comments", "created_at", who, "author_id", from),
    own ? times("writing_sessions", "ended_at", who, "user_id", from) : Promise.resolve([]),
    own ? draftDays(who, from) : Promise.resolve([]),
  ]);
  const days = new Map<string, Day>();
  const at = (t: number) => {
    const key = dayKey(t);
    let day = days.get(key);
    if (!day) days.set(key, (day = { papers: 0, ideas: 0, comments: 0, drafting: false }));
    return day;
  };
  for (const t of papers) at(t).papers++;
  for (const t of ideas) at(t).ideas++;
  for (const t of comments) at(t).comments++;
  if (own) for (const t of [...sittings, ...drafts]) if (t >= since) at(t).drafting = true;
  return { days, since };
}

// The days their drafts were started and last changed.
async function draftDays(who: string, since: string): Promise<number[]> {
  const { data, error } = await createClient().from("documents").select("created_at, updated_at").eq("owner_id", who).gte("updated_at", since).limit(2000);
  if (error) return [];
  return ((data ?? []) as { created_at: string; updated_at: string }[]).flatMap((r) => [Date.parse(r.created_at), Date.parse(r.updated_at)]).filter(Number.isFinite);
}
