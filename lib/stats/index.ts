import { createClient } from "@/lib/supabase/client";

// What the dashboard shows: your papers' numbers, read through the database's own functions, which only ever answer
// about the caller's papers and only in totals (supabase/migrations/20261213000100_paper_stats.sql). The counts of
// readers (shown, opened, read, depth, downloads, followers from a paper) exist from when counting started; votes,
// comments, cites, read-laters and build-ons have their whole history.

export type Range = "7d" | "30d" | "all";
export const RANGES: { key: Range; label: string }[] = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "all", label: "all time" },
];
const DAY = 24 * 60 * 60 * 1000;
export const rangeStart = (r: Range, now = Date.now()): Date | null => (r === "all" ? null : new Date(now - (r === "7d" ? 7 : 30) * DAY));

export type PaperStats = {
  id: string;
  slug: string;
  title: string;
  publishedAt: number;
  shown: number;
  opened: number;
  read: number;
  depth: number | null; // average % of the paper scrolled through, of opens and reads
  followed: number;
  up: number;
  down: number;
  comments: number;
  cites: number;
  saves: number;
  builds: number;
  downloads: number;
};
export type Day = { day: string; shown: number; opened: number; read: number; followed: number; up: number };
export type SourceRow = { source: "discover" | "profile" | "search" | "other" | "direct"; domain: string | null; opened: number };
export type Totals = Omit<PaperStats, "id" | "slug" | "title" | "publishedAt">;
// (`count` and `all`: set when `papers` is only a page of them, so the page can say how many there are and total them all)
export type Stats = { since: number | null; papers: PaperStats[]; days: Day[]; sources: SourceRow[]; count?: number; all?: Totals };

export type Loaded = { status: "ready"; stats: Stats } | { status: "signed-out" } | { status: "unavailable" } | { status: "failed" };

const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;
// The functions aren't in the database yet (the migration hasn't been applied).
const missing = (e: { code?: string; message?: string } | null) => !!e && (e.code === "PGRST202" || e.code === "42883" || /could not find the function/i.test(e.message ?? ""));

// Everything for the overview (paper null) or one paper, over a range.
export async function loadStats(range: Range, paper: string | null = null): Promise<Loaded> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return { status: "signed-out" };
  const since = rangeStart(range)?.toISOString() ?? null;
  const [first, stats, days, sources] = await Promise.all([
    supabase.rpc("stats_since"),
    supabase.rpc("paper_stats", { since }),
    supabase.rpc("paper_days", { paper, since }),
    supabase.rpc("paper_sources", { paper, since }),
  ]);
  const errors = [first.error, stats.error, days.error, sources.error];
  if (errors.some(missing)) return { status: "unavailable" };
  if (errors.some(Boolean)) return { status: "failed" };
  type Raw = Record<string, unknown>;
  return {
    status: "ready",
    stats: {
      since: first.data ? Date.parse(first.data as string) : null,
      papers: ((stats.data ?? []) as Raw[]).map((r) => ({
        id: String(r.paper_id),
        slug: String(r.slug),
        title: String(r.title ?? ""),
        publishedAt: Date.parse(String(r.published_at)),
        shown: n(r.shown),
        opened: n(r.opened),
        read: n(r.read),
        depth: r.avg_depth === null || r.avg_depth === undefined ? null : n(r.avg_depth),
        followed: n(r.followed),
        up: n(r.up),
        down: n(r.down),
        comments: n(r.comments),
        cites: n(r.cites),
        saves: n(r.saves),
        builds: n(r.builds),
        downloads: n(r.downloads),
      })),
      days: ((days.data ?? []) as Raw[]).map((r) => ({ day: String(r.day), shown: n(r.shown), opened: n(r.opened), read: n(r.read), followed: n(r.followed), up: n(r.up) })),
      sources: ((sources.data ?? []) as Raw[]).map((r) => ({ source: String(r.source) as SourceRow["source"], domain: r.ref_domain ? String(r.ref_domain) : null, opened: n(r.opened) })),
    },
  };
}

// Totals over some papers (depth: weighted by opens).
export function totals(papers: PaperStats[]): Totals {
  const sum = (k: keyof PaperStats) => papers.reduce((s, p) => s + (p[k] as number), 0);
  const weighted = papers.filter((p) => p.depth !== null && p.opened + p.read > 0);
  const w = weighted.reduce((s, p) => s + p.opened + p.read, 0);
  return {
    shown: sum("shown"),
    opened: sum("opened"),
    read: sum("read"),
    depth: w ? Math.round((weighted.reduce((s, p) => s + (p.depth ?? 0) * (p.opened + p.read), 0) / w) * 10) / 10 : null,
    followed: sum("followed"),
    up: sum("up"),
    down: sum("down"),
    comments: sum("comments"),
    cites: sum("cites"),
    saves: sum("saves"),
    builds: sum("builds"),
    downloads: sum("downloads"),
  };
}

// A share as a whole percent, or null when there's nothing to divide by.
export const rate = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

// Every day in the range (UTC, as the database counts them), with the counted ones filled in. Never a day before
// counting began (`since`): those weren't zero, they weren't counted.
export function fillDays(days: Day[], range: Range, since: number | null, now = Date.now()): Day[] {
  const by = new Map(days.map((d) => [d.day, d]));
  const end = new Date(now).toISOString().slice(0, 10);
  const from = range === "all" ? (days[0] ? Date.parse(days[0].day) : now) : now - ((range === "7d" ? 7 : 30) - 1) * DAY;
  const startAt = since === null ? from : Math.max(from, since);
  const out: Day[] = [];
  for (let t = Date.parse(new Date(startAt).toISOString().slice(0, 10)); ; t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push(by.get(day) ?? { day, shown: 0, opened: 0, read: 0, followed: 0, up: 0 });
    if (day >= end || out.length > 3700) break;
  }
  return out;
}

// At most `most` points however long the range: past that, days are added together in equal runs (each named by
// its first day). `per` is how many days a point stands for.
export function bucketDays(days: Day[], most = 92): { days: Day[]; per: number } {
  const per = Math.max(1, Math.ceil(days.length / most));
  if (per === 1) return { days, per };
  const out: Day[] = [];
  days.forEach((d, i) => {
    if (i % per === 0) return void out.push({ ...d });
    const b = out[out.length - 1];
    b.shown += d.shown;
    b.opened += d.opened;
    b.read += d.read;
    b.followed += d.followed;
    b.up += d.up;
  });
  return { days: out, per };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const shortDay = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
export const shortDate = (t: number) => {
  const d = new Date(t);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};
