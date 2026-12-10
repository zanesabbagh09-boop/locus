import { buildLocus, FORM, PLACES, type Entity, type Layout, type LocusLabel, type LocusModel, type V3 } from "./build";
import { shareOf, type LocusData } from "./data";

// The garden: everyone who has made something here, each with a plant of their own (the same plant as on
// their profile: only their work), planted in rows in a raised bed. The busiest are in the first row; each
// row holds GARDEN.perRow plants, and a new row is dug whenever the last one fills, for as many people as
// there are. The bed is drawn too: the soil, ridged along the rows, and the boards round it.
// It's one model like the map's, so the same view draws it: you can turn it, fly into any plant and pick
// anything on it.

export const GARDEN = {
  perRow: 6, // plants in a row. Rows are added as people join: there's no limit on rows
  rowsPerBed: 4, // after this many rows a board crosses the garden, and the next bed begins
  most: 240, // plants drawn at once (the busiest): past this the view would crawl. People beyond it are counted, not drawn
};
const POINTS = 170_000; // about how many points all the plants together are drawn with
export const BED = 65_535; // in plotOf: a point of the bed itself (soil, boards), nobody's plant

export type Plot = {
  id: string; // the person
  name: string;
  things: number; // what they've made
  papers: number;
  row: number; // which row they're planted in (0: the first)
  at: V3; // where their plant stands (its foot)
  top: V3; // …and its flower
  size: number; // how big it's drawn, next to the map's own plant
  person: number | null; // their lantern, in model.entities
  first: number; // their things are model.entities[first … last)
  last: number;
};
export type Garden = { model: LocusModel; plots: Plot[]; plotOf: Uint16Array; rows: number; radius: number; left: number }; // plotOf: which plant each point is part of; left: people not drawn

const LAYOUTS: Layout[] = ["plant", "fields", "time", "people"];
const SOIL: V3[] = [
  [0.52, 0.3, 0.13],
  [0.66, 0.42, 0.2],
  [0.38, 0.22, 0.1],
];
const WOOD: V3 = [0.86, 0.66, 0.4];
const POST: V3 = [0.72, 0.3, 0.18];

// The same "random" numbers every time, so the soil doesn't reshuffle whenever the garden is rebuilt.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildGarden(data: LocusData, now: number): Garden | null {
  // who has made what
  const made = new Map<string, { name: string; things: number; papers: number }>();
  const add = (id: string | null | undefined, name: string | null | undefined, paper = false) => {
    if (!id) return;
    const who = made.get(id) ?? { name: "", things: 0, papers: 0 };
    who.things++;
    if (paper) who.papers++;
    if (!who.name && name?.trim()) who.name = name.trim();
    made.set(id, who);
  };
  data.papers.forEach((p) => add(p.authorId, p.authorName, true));
  data.ideas.forEach((i) => add(i.authorId, i.authorName));
  data.journals.forEach((j) => add(j.editorId, j.editorName));
  (data.lists ?? []).forEach((l) => add(l.ownerId, l.ownerName));
  const everyone = [...made].map(([id, who]) => ({ id, ...who })).sort((a, b) => b.things - a.things || a.name.localeCompare(b.name));
  if (everyone.length === 0) return null;
  const people = everyone.slice(0, GARDEN.most);
  const most = people[0].things;

  // each person's own plant, drawn more coarsely the more plants there are
  const one = buildLocus(shareOf(data, people[0].id), now, { detail: 0.2 });
  const detail = Math.min(0.5, Math.max(0.03, (0.2 * POINTS) / Math.max(1, one.count) / people.length));
  const plants = people.map((who, k) => (k === 0 && Math.abs(detail - 0.2) < 0.01 ? one : buildLocus(shareOf(data, who.id), now, { detail })));

  // The rows. A plant's width decides how far apart they stand; a wider gap is left where one bed ends
  // and the next begins.
  let wide = 1;
  for (let i = 0; i < one.count; i++) wide = Math.max(wide, Math.hypot(one.pos.plant[i * 3], one.pos.plant[i * 3 + 2]));
  wide = Math.min(wide, 4.2);
  const cols = Math.min(people.length, GARDEN.perRow);
  const rows = Math.ceil(people.length / GARDEN.perRow);
  const [dx, dz, margin, between] = [wide * 0.72, wide * 0.82, wide * 0.42, wide * 0.3]; // (close enough that neighbours' roots mingle, as in a real bed)
  const beds = Math.ceil(rows / GARDEN.rowsPerBed);
  const deep = (rows - 1) * dz + (beds - 1) * between;
  const rowZ = (r: number) => -deep / 2 + r * dz + Math.floor(r / GARDEN.rowsPerBed) * between; // the first row is at the front
  const sizes = people.map((who) => 0.6 + 0.4 * Math.sqrt(who.things / most));
  const feet = people.map((_, k): [number, number] => {
    const [r, c] = [Math.floor(k / GARDEN.perRow), k % GARDEN.perRow];
    const inRow = Math.min(GARDEN.perRow, people.length - r * GARDEN.perRow); // (a last row that isn't full is centered)
    return [(c - (inRow - 1) / 2) * dx, -rowZ(r)];
  });
  const [halfW, halfD] = [((cols - 1) * dx) / 2 + margin, deep / 2 + margin];
  const fit = Math.min(1, 7.4 / Math.hypot(halfW, halfD)); // the whole garden fits the view
  const soil = PLACES.soil;

  // ---- the bed itself: soil and boards, as points of the form
  const bed: { p: V3; size: number; alpha: number; color: V3 }[] = [];
  const rnd = seeded(20261209);
  const [W, D] = [halfW * fit, halfD * fit];
  const unit = fit * 0.8; // lengths on the bed, next to a full-size plant
  const ridge = (z: number) => {
    // how high the soil stands at z: heaped along each row, low between rows
    let best = Infinity;
    for (let r = 0; r < rows; r++) best = Math.min(best, Math.abs(z + rowZ(r) * fit));
    return Math.max(0, Math.cos(Math.min(1, best / (dz * fit * 0.5)) * (Math.PI / 2)));
  };
  const grains = Math.round(Math.min(110_000, Math.max(36_000, 6_000 * cols * rows)));
  for (let i = 0; i < grains; i++) {
    const [x, z] = [(rnd() * 2 - 1) * W, (rnd() * 2 - 1) * D];
    const up = ridge(z);
    if (rnd() > 0.12 + 0.88 * up) continue; // the furrows between rows are nearly bare
    const tone = SOIL[Math.floor(rnd() * SOIL.length)];
    bed.push({ p: [x, soil + (0.34 * up + 0.05 * rnd()) * unit, z], size: 2.2 + rnd() * 1.8, alpha: 0.5 + 0.35 * up, color: tone });
  }
  // a board: the face of a plank from a to b, with its edges drawn firmly and a few lines of grain between
  const [low, high] = [soil - 0.8 * unit, soil + 0.45 * unit];
  const board = (a: [number, number], b: [number, number]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(300, Math.round(long * 1100));
    for (let i = 0; i < n; i++) {
      const t = rnd();
      const edge = rnd();
      // its top and bottom edges are drawn firmly; the face between is filled, with a few darker lines of grain
      const grain = edge > 0.82;
      const h = edge < 0.2 ? high : edge < 0.34 ? low : grain ? low + (high - low) * ((Math.floor(rnd() * 3) + 1) / 4 + (rnd() - 0.5) * 0.03) : low + (high - low) * rnd();
      bed.push({ p: [a[0] + (b[0] - a[0]) * t, h, a[1] + (b[1] - a[1]) * t], size: edge < 0.34 ? 2.6 : 2 + rnd(), alpha: edge < 0.34 ? 0.95 : grain ? 0.9 : 0.55, color: grain ? POST : WOOD });
    }
  };
  const post = (x: number, z: number) => {
    for (let i = 0; i < 260; i++) bed.push({ p: [x + (rnd() - 0.5) * 0.07 * unit, low - 0.08 * unit + (high - low + 0.2 * unit) * rnd(), z + (rnd() - 0.5) * 0.07 * unit], size: 2.6, alpha: 0.95, color: POST });
  };
  board([-W, D], [W, D]);
  board([-W, -D], [W, -D]);
  board([-W, -D], [-W, D]);
  board([W, -D], [W, D]);
  [[-W, D], [W, D], [-W, -D], [W, -D]].forEach(([x, z]) => post(x, z));
  for (let b = 1; b < beds; b++) {
    // the board between two beds, half way across the gap
    const z = -(rowZ(b * GARDEN.rowsPerBed) - (dz + between) / 2) * fit;
    board([-W, z], [W, z]);
    post(-W, z);
    post(W, z);
  }

  // ---- everything in one model
  const count = plants.reduce((n, m) => n + m.count, 0) + bed.length;
  const pos = new Float32Array(count * 3);
  const f32 = () => new Float32Array(count);
  const [size, alpha, born, spin, only] = [f32(), f32(), f32(), f32(), f32()];
  const owner = new Int32Array(count).fill(-1);
  const owner2 = new Int32Array(count).fill(-1);
  const kindOf = new Uint8Array(count);
  const plotOf = new Uint16Array(count);
  const base = new Float32Array(count * 3);
  const entities: Entity[] = [];
  const labels: LocusLabel[] = [];
  const plots: Plot[] = [];
  const span: [number, number] = [Math.min(...plants.map((m) => m.span[0])), Math.max(...plants.map((m) => m.span[1]))];
  const length = Math.max(1, span[1] - span[0]);
  const counts = { ...one.counts };
  (Object.keys(counts) as (keyof typeof counts)[]).forEach((k) => (counts[k] = plants.reduce((n, m) => n + (m.counts[k] ?? 0), 0)));

  let at = 0;
  plants.forEach((m, k) => {
    const s = sizes[k] * fit;
    const [fx, fz] = [feet[k][0] * fit, feet[k][1] * fit];
    const move = (p: ArrayLike<number>, i = 0): V3 => [p[i] * s + fx, (p[i + 1] - soil) * s + soil, p[i + 2] * s + fz];
    const first = entities.length;
    for (let i = 0; i < m.count; i++) {
      const j = at + i;
      const [x, y, z] = move(m.pos.plant, i * 3);
      pos[j * 3] = x;
      pos[j * 3 + 1] = y;
      pos[j * 3 + 2] = z;
      size[j] = m.size[i] * Math.max(0.3, s);
      alpha[j] = m.alpha[i];
      born[j] = (m.span[0] + m.born[i] * (m.span[1] - m.span[0]) - span[0]) / length;
      spin[j] = m.spin[i];
      owner[j] = m.owner[i] < 0 ? -1 : m.owner[i] + first;
      owner2[j] = m.owner2[i] < 0 ? -1 : m.owner2[i] + first;
      kindOf[j] = m.kindOf[i];
      plotOf[j] = k;
      base[j * 3] = m.base[i * 3];
      base[j * 3 + 1] = m.base[i * 3 + 1];
      base[j * 3 + 2] = m.base[i * 3 + 2];
    }
    for (const e of m.entities) {
      const where = move(e.at.plant);
      entities.push({ ...e, i: e.i + first, links: e.links.map((l) => l + first), at: { plant: where, fields: where, time: where, people: where } });
    }
    at += m.count;
    const who = people[k];
    const top = move(PLACES.heart);
    const lantern = m.entities.find((e) => e.kind === "person" && e.authorId === who.id) ?? m.entities.find((e) => e.kind === "person");
    plots.push({ id: who.id, name: who.name || "Someone", things: who.things, papers: who.papers, row: Math.floor(k / GARDEN.perRow), at: [fx, soil, fz], top, size: s, person: lantern ? lantern.i + first : null, first, last: entities.length });
    labels.push({ text: `${who.name || "someone"} · ${who.things}`, at: [top[0], top[1] + 1.95 * s, top[2]], small: people.length > 12 && k >= GARDEN.perRow });
  });
  bed.forEach((g, i) => {
    const j = at + i;
    pos.set(g.p, j * 3);
    size[j] = g.size;
    alpha[j] = g.alpha;
    kindOf[j] = FORM;
    plotOf[j] = BED;
    base.set(g.color, j * 3);
  });

  const same = <T,>(value: T) => Object.fromEntries(LAYOUTS.map((l) => [l, value])) as Record<Layout, T>;
  const model: LocusModel = { ...one, entities, count, pos: same(pos), size, alpha, born, spin, only, owner, owner2, kindOf, base, span, labels: same(labels), counts };
  return { model, plots, plotOf, rows, radius: Math.hypot(W, D), left: everyone.length - people.length };
}
