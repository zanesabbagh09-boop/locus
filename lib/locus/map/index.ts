// Someone's world (\locus), from what they've written. buildWorld reads their writing (sources.ts: drafts only in their own
// world), finds its concepts and topics (topics.ts), gathers those into subjects, each with the sculpture that is shaped
// like it (subjects.ts, sculptures.ts), and says where everything stands in each arrangement (world.ts, arrange.ts).
// Nothing here draws: that's lib/locus/scene.ts. Pure, deterministic, and kept: the same writing, asked for again, is the
// same world, at once.
import { docsOf, type View, type Writing } from "./sources.ts";
import { hashOf } from "./text.ts";
import { subjectsOf } from "./subjects.ts";
import { topicsOf } from "./topics.ts";
import { worldOf, type World } from "./world.ts";

export type { Source, View, Writing } from "./sources.ts";

// A hash of everything a world is made from: the same writing gives the same number.
export function writingHash(writing: Writing, view: View): number {
  let h = hashOf(view);
  const visible = view === "own" ? [...writing.papers, ...writing.ideas, ...writing.drafts] : [...writing.papers, ...writing.ideas];
  for (const s of visible) h = hashOf(`${s.id}|${s.kind}|${s.field ?? ""}|${s.date}|${s.title}|${s.buildsOn ?? ""}|${s.abstract ?? ""}|${s.text ?? ""}|${s.liked ?? 0}|${s.latex ?? ""}`, h);
  return h;
}

// wide: the shape of the frame it's for (its width over its height, more or less).
//
// It's seeded from the first thing they published, not from all of it: so it stays where it is as they write more.
const worlds = new Map<string, World>();
export function buildWorld(writing: Writing, view: View, { wide = 1.5 }: { wide?: number } = {}): World {
  const key = `${writingHash(writing, view)}|${wide}`;
  const had = worlds.get(key);
  if (had) return had;
  const { docs, sources } = docsOf(writing, view);
  const oldest = sources.filter((s) => s.kind !== "draft").reduce<(typeof sources)[number] | null>((a, b) => (!a || b.date < a.date || (b.date === a.date && b.id < a.id) ? b : a), null);
  const seed = hashOf(oldest?.id ?? "locus");
  const world = worldOf(subjectsOf(topicsOf(docs, seed), docs, sources), sources, { wide, seed });
  worlds.set(key, world);
  if (worlds.size > 8) worlds.delete(worlds.keys().next().value!);
  return world;
}
