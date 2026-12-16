import { createClient } from "@/lib/supabase/client";
import { followCounts } from "@/lib/social/follow";
import { contributions, dayKey, loadActivity } from "@/lib/profile/activity";
import { countWords } from "@/lib/tex/words";
import { publicPrefs } from "@/lib/settings/people";
import { streakOf } from "./levels";
import type { WorldExtras } from "./scene";

// What grows a person's world on \locus that isn't in the site's snapshot (lib/locus/scene.ts): their followers, the
// days they wrote (a streak, and the last 30 for dew) and, on their own locus only, the words in their drafts.
// Everything here is read, never written. Someone else's drafts can't be read, so on their locus the days are the
// public ones (papers, ideas, comments) and the words are their sittings', and if they've hidden their calendar
// (settings, privacy) their days aren't read at all: no stream, no dew.

const DAY = 86_400_000;
const noon = (key: string) => Date.parse(`${key}T12:00:00`);

export async function loadExtras(who: string, own: boolean, now: number): Promise<WorldExtras> {
  const [follows, activity, drafts] = await Promise.all([
    followCounts(who).catch(() => ({ followers: 0, following: 0 })),
    (own ? Promise.resolve(true) : publicPrefs(who).then((p) => p.showCalendar)).then((shown) => (shown ? loadActivity(who, own, now) : null)).catch(() => null),
    own ? ownDrafts(who) : Promise.resolve(null),
  ]);
  const written = new Set([...(activity?.days ?? new Map())].filter(([, d]) => contributions(d) > 0 || d.drafting).map(([key]) => key as string));
  return {
    followers: follows.followers,
    streak: streakOf(written, now, dayKey),
    days: [...written].map(noon).filter((t) => t > now - 30 * DAY && t <= now + DAY),
    ...(drafts ?? {}),
  };
}

// Their own drafts (row-level security lets nobody else read them): the words in them, and when each was started.
async function ownDrafts(who: string): Promise<{ draftWords: number; drafts: number[] } | null> {
  const { data, error } = await createClient().from("documents").select("source, created_at").eq("owner_id", who).order("created_at", { ascending: true }).limit(500);
  if (error || !data) return null;
  const rows = data as { source: string | null; created_at: string }[];
  return { draftWords: rows.reduce((n, r) => n + countWords(r.source ?? ""), 0), drafts: rows.map((r) => Date.parse(r.created_at)).filter(Number.isFinite) };
}
