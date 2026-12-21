// \locus: a map of what someone writes. buildMap reads their writing (lib/locus/map/sources.ts: drafts only on their
// own map), finds its concepts and topics (topics.ts), draws each topic as its field's diagram (diagrams.ts) and sets
// the topics out as islands in one space (build.ts). Pure, deterministic (seeded from a hash of what was written) and
// kept: the same writing, asked for again, is the same map, at once.
import { buildMapModel, type MapResult } from "./build.ts";
import { docsOf, type View, type Writing } from "./sources.ts";
import { hashOf } from "./text.ts";
import { topicsOf } from "./topics.ts";

export type { MapResult, MapTopic, MapThing, MapSpot } from "./build.ts";
export type { Source, View, Writing } from "./sources.ts";

// A hash of everything a map is made from (and how it's asked for): the same writing gives the same seed.
export function writingHash(writing: Writing, view: View, phone = false): number {
  let h = hashOf(`${view}|${phone ? 1 : 0}`);
  const visible = view === "own" ? [...writing.papers, ...writing.ideas, ...writing.drafts] : [...writing.papers, ...writing.ideas];
  for (const s of visible) h = hashOf(`${s.id}|${s.kind}|${s.field ?? ""}|${s.date}|${s.title}|${s.buildsOn ?? ""}|${s.abstract ?? ""}|${s.text ?? ""}|${s.latex ?? ""}`, h);
  return h;
}

const kept = new Map<number, MapResult>(); // the last few maps made, by hash
export function buildMap(writing: Writing, view: View, { phone = false }: { phone?: boolean } = {}): MapResult {
  const key = writingHash(writing, view, phone);
  const had = kept.get(key);
  if (had) return had;
  const { docs, sources } = docsOf(writing, view);
  const graph = topicsOf(docs, key);
  const map = buildMapModel(graph, docs, sources, { phone, seed: key });
  kept.set(key, map);
  if (kept.size > 6) kept.delete(kept.keys().next().value!);
  return map;
}
