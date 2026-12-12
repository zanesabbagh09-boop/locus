// The river (/locus?view=river): every published paper by when it came out and in which field, with a line from
// each paper to every paper it built on (cited). It needs a few words per paper, not the whole site, so it has its own
// reading: one slim query on the server (app/api/locus/river/route.ts), kept there for a minute, and one request from
// the browser. Papers come oldest first; a paper's `on` are the places (in that list) of the papers it built on.
import { isPlaceholderAuthor } from "@/lib/publications/authorName";
import { createClient } from "@/lib/supabase/client";
import { FIELDS } from "@/lib/fields";
import type { LocusData } from "./data";
import { staleSince } from "./stale";

export type RiverPaper = {
  id: string;
  slug: string;
  title: string;
  by: string;
  field: string; // one of FIELDS ("Other" for anything else)
  at: number; // published, ms since 1970
  on: number[]; // the papers it built on, by their place in River.papers
};
export type River = { papers: RiverPaper[] };

type Row = { id: string; slug: string; title: string | null; author_id?: string | null; author_name: string | null; field: string | null; published_at: string; cites?: string[] | null };

const PAGE = 1000; // (the most rows the database hands back at once)
const MOST = 10_000;

// Rows (any order) into a river: oldest first, citations turned into places, ones to papers not here dropped.
function riverOf(rows: { id: string; slug: string; title: string; by: string; field: string; at: number; cites: string[] }[]): River {
  const sorted = [...rows].sort((a, b) => a.at - b.at);
  const place = new Map(sorted.map((p, k) => [p.slug, k]));
  const known = new Set<string>(FIELDS);
  return {
    papers: sorted.map((p, k) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      by: p.by,
      field: known.has(p.field) ? p.field : "Other",
      at: p.at,
      on: [...new Set(p.cites.map((s) => place.get(s)).filter((j): j is number => j !== undefined && j !== k))],
    })),
  };
}

// On the server: the slim columns of every paper, a page at a time. A database without the cites column still
// gets its river, just without lines.
export async function readRiver(): Promise<River> {
  const db = createClient();
  let columns = "id, slug, title, author_id, author_name, field, published_at, cites";
  const rows: Row[] = [];
  while (rows.length < MOST) {
    const { data, error } = await db.from("publications").select(columns).order("published_at", { ascending: false }).range(rows.length, rows.length + PAGE - 1);
    if (error && columns.includes("cites") && /cites/.test(error.message ?? "")) {
      columns = "id, slug, title, author_id, author_name, field, published_at";
      continue;
    }
    if (error) throw error;
    const batch = (data ?? []) as unknown as Row[];
    rows.push(...batch);
    if (batch.length < PAGE) break;
  }
  const placeholder = [...new Set(rows.filter((r) => isPlaceholderAuthor(r.author_name) && r.author_id).map((r) => r.author_id as string))];
  const names: Record<string, string> = {};
  if (placeholder.length > 0) {
    const { data } = await db.from("profiles").select("id, display_name").in("id", placeholder.slice(0, 200));
    for (const p of data ?? []) if (p.display_name) names[p.id as string] = p.display_name as string;
  }
  const byOf = (r: Row) => (isPlaceholderAuthor(r.author_name) ? (r.author_id && names[r.author_id]) || "someone" : (r.author_name as string));
  return riverOf(rows.map((r) => ({ id: r.id, slug: r.slug, title: r.title || "Untitled", by: byOf(r), field: r.field || "Other", at: Date.parse(r.published_at), cites: r.cites ?? [] })));
}

// The same, from the map's whole reading (for /locus?demo=<n>, which makes one up in the browser).
export function riverFromLocus(data: LocusData): River {
  return riverOf(data.papers.map((p) => ({ id: p.id, slug: p.slug, title: p.title || "Untitled", by: p.authorName, field: p.field, at: p.publishedAt, cites: data.cites[p.slug] ?? [] })));
}

// In the browser: one request, kept for a few minutes (and asked past once something new has been published here).
const KEEP = 4 * 60 * 1000;
let kept: { at: number; river: Promise<River> } | null = null;
export function loadRiver(fresh = false): Promise<River> {
  if (kept && !fresh && Date.now() - kept.at < KEEP && kept.at > staleSince()) return kept.river;
  const past = fresh || staleSince() > (kept?.at ?? 0);
  const river = fetch(past ? "/api/locus/river?fresh=1" : "/api/locus/river", { cache: past ? "no-store" : "default" }).then(async (got) => {
    if (!got.ok) throw new Error(`river: ${got.status}`);
    return (await got.json()) as River;
  });
  kept = { at: Date.now(), river };
  river.catch(() => {
    if (kept?.river === river) kept = null;
  });
  return river;
}

// Everything a paper is part of: what it built on, what that built on, and so on, and everything built on it, and on
// that. (Places in River.papers, itself included.)
export function familyOf(river: River, under: number[][], k: number): Set<number> {
  const family = new Set([k]);
  for (const step of [(j: number) => river.papers[j].on, (j: number) => under[j]]) {
    const seen = new Set([k]); // (each way on its own, so a loop of citations can't cut the other way short)
    const queue = [k];
    while (queue.length)
      for (const next of step(queue.pop()!))
        if (!seen.has(next)) {
          seen.add(next);
          family.add(next);
          queue.push(next);
        }
  }
  return family;
}
// For each paper, the papers built on it.
export function builtOn(river: River): number[][] {
  const under: number[][] = river.papers.map(() => []);
  river.papers.forEach((p, k) => p.on.forEach((j) => under[j].push(k)));
  return under;
}
