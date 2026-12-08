// What's joined to what on the map of everything: a thing's constellation, and the shortest chain between two things.
import type { Entity, LocusModel } from "./build";

export type Constellation = { stars: number[]; lines: { a: number; b: number }[] };

// A thing's constellation: everything it's joined to through the work itself (what it cites and what cites
// it, the ideas and problems on it, its theorems, the journals and lists it's in), a few steps out. People
// are left aside on the way: everything a person ever made would light up otherwise.
export function constellationOf(model: LocusModel, i: number, reach = 3, most = 48): Constellation {
  if (!model.entities[i]) return { stars: [], lines: [] };
  const through = (e: Entity | undefined) => !!e && e.kind !== "person" && e.kind !== "sitting";
  const depth = new Map<number, number>([[i, 0]]);
  const queue = [i];
  while (queue.length > 0 && depth.size < most) {
    const at = queue.shift() as number;
    const d = depth.get(at) as number;
    if (d >= reach) continue;
    for (const next of model.entities[at].links) {
      if (depth.has(next) || !through(model.entities[next]) || depth.size >= most) continue;
      depth.set(next, d + 1);
      queue.push(next);
    }
  }
  const lines: Constellation["lines"] = [];
  for (const a of depth.keys()) for (const b of model.entities[a].links) if (a < b && depth.has(b)) lines.push({ a, b });
  return { stars: [...depth.keys()], lines };
}

const SMALL = new Set(["a", "an", "the", "of", "on", "in", "to", "for", "and", "or", "with", "from", "by", "is", "are", "that", "this", "its", "at", "as", "into", "via", "some", "note", "notes", "about", "toward", "towards", "new"]);
// A name for it, from the thing at its middle: a paper's last two weighty words ("the Fixed Point
// constellation"), or a person's name.
export function constellationName(e: Entity): string {
  if (e.kind === "person") return `${e.title.trim().split(/\s+/).pop() ?? e.title}'s constellation`;
  const words = e.title
    .replace(/\$[^$]*\$/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !SMALL.has(w.toLowerCase()));
  const name = words
    .slice(-2)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
  return name ? `the ${name} constellation` : "a constellation";
}

// The shortest chain of joins from one thing to another (people count as links here: "her idea → her → her
// paper"). null: nothing joins them.
export function pathBetween(model: LocusModel, from: number, to: number): number[] | null {
  if (!model.entities[from] || !model.entities[to]) return null;
  if (from === to) return [from];
  const came = new Map<number, number>([[from, -1]]);
  const queue = [from];
  while (queue.length > 0) {
    const at = queue.shift() as number;
    for (const next of model.entities[at].links) {
      if (came.has(next) || model.entities[next]?.kind === "sitting") continue;
      came.set(next, at);
      if (next === to) {
        const chain = [to];
        for (let step = at; step !== -1; step = came.get(step) as number) chain.unshift(step);
        return chain;
      }
      queue.push(next);
    }
  }
  return null;
}
