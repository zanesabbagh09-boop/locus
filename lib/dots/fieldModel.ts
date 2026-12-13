// The dot kit's point cloud, as a model the locus's own renderer can draw (components/LocusMap.tsx, mode "field"):
// no second engine. Each real thing is one bright point with a little halo; around them a faint dust gives the
// cloud its body, so it looks full however few things there are. The dust belongs to nothing: it has no name, it
// can't be pointed at or pressed, and it counts for nothing. Two arrangements of the same points:
//   time    a stream for each field, weaving left (oldest) to right (newest)
//   ranked  a cluster for each field, the best received in its middle, bigger and brighter
import { FIELDS } from "@/lib/fields";
import { FORM, type Entity, type Kind, type Layout, type LocusLabel, type LocusModel, type V3 } from "@/lib/locus/build";
import type { FormShape } from "@/lib/locus/forms";

export type FieldPoint = { id: string; title: string; field: string; when: number; weight?: number; small?: boolean; kind?: Kind }; // small: a lesser thing (an idea); weight: how well it was received
export type FieldModel = {
  model: LocusModel;
  ranked: FormShape;
  fieldOf: Int8Array; // a point's field (its place in FIELDS), or -1 for the haze that belongs to none
  index: Map<string, number>; // a thing's id → its place in model.entities
  center: { time: V3[]; ranked: V3[] }; // where each field is, in each arrangement
};

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const FOCAL = 2.4; // the renderer's
export const FIELD_DIST = 6; // how far back a field is seen from: what's in view is ±HALF high, ±HALF × aspect wide
const HALF = FIELD_DIST / FOCAL;
// Where in the frame the clusters of the ranked arrangement go (x0, y0, x1, y1 as parts of it, y downward): a page
// with a headline over its cloud keeps them clear of it.
export type Room = [number, number, number, number];
const FULL: Room = [0.03, 0.08, 0.97, 0.86];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = (color: string): V3 => {
  const n = parseInt(color.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function buildField(points: FieldPoint[], { aspect, dust, colorOf, day = false, room = FULL, names = true, textOf }: { aspect: number; dust: number; colorOf: (field: string) => string; day?: boolean; room?: Room; names?: boolean; textOf?: (field: string) => string }): FieldModel {
  const r = rng(20261213);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
  const F = FIELDS.length;
  const [H, W] = [HALF, HALF * aspect];
  const fieldIndex = (name: string) => Math.max(0, (FIELDS as readonly string[]).indexOf(name) < 0 ? F - 1 : (FIELDS as readonly string[]).indexOf(name));
  const rgb = FIELDS.map((f) => hex(colorOf(f)));

  const per = (p: FieldPoint) => (p.small ? 8 : 15); // a thing's points: its core, a glow, a little fuzz
  const own = points.reduce((n, p) => n + per(p), 0);
  const count = own + dust;
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const owner = new Int32Array(count).fill(-1);
  const kindOf = new Uint8Array(count).fill(FORM);
  const base = new Float32Array(count * 3);
  const move = new Float32Array(count * 4);
  const fieldOf = new Int8Array(count).fill(-1);
  const ranked = { pos: new Float32Array(count * 3), look: new Float32Array(count * 3), at: new Float32Array(points.length * 3) };

  // ---- time: a stream for each field. Each is a slow wave across the whole width; they weave over each other. ----
  const order = [3, 0, 5, 1, 6, 2, 7, 4]; // which height each field's stream keeps to (neighbors in the legend aren't neighbors here)
  const wave = FIELDS.map((_, f) => ({ mid: H * (0.56 - (1.12 * order[f]) / (F - 1)), amp: H * (0.17 + 0.13 * r()), turns: 0.34 + 0.3 * r(), at: r(), at2: r() }));
  const stream = (f: number, u: number) => {
    const w = wave[f];
    return w.mid + w.amp * Math.sin(TAU * (w.turns * u + w.at)) + 0.32 * w.amp * Math.sin(TAU * (2.3 * w.turns * u + w.at2));
  };
  // ---- ranked: a cluster for each field, set out across the frame (one row when it's very wide, else two or three). ----
  const [boxW, boxH] = [(room[2] - room[0]) * 2 * W, (room[3] - room[1]) * 2 * H];
  const [boxX, boxY] = [-W + (room[0] + room[2]) * W, H - (room[1] + room[3]) * H];
  const cols = boxW / boxH >= 4.5 ? 8 : boxW / boxH >= 1.1 ? 4 : boxW / boxH >= 0.6 ? 3 : 2;
  const rows = Math.ceil(F / cols);
  const share = FIELDS.map((f) => points.filter((p) => p.field === f).length / Math.max(1, points.length));
  const [cellW, cellH] = [boxW / cols, boxH / rows];
  const cluster = FIELDS.map((_, f) => {
    const [row, col] = [Math.floor(f / cols), f % cols];
    const inRow = Math.min(cols, F - row * cols);
    const x = boxX + (col - (inRow - 1) / 2) * cellW;
    const y = boxY + ((rows - 1) / 2 - row) * cellH + (names ? cellH * 0.07 : 0) + (rows === 1 ? (col % 2 ? -0.1 : 0.1) * cellH : 0);
    return { x, y, radius: Math.min(cellW, cellH * (names ? 0.86 : 1)) * (0.25 + 0.2 * Math.sqrt(share[f])) };
  });

  // ---- the things ----
  const [oldest, newest] = points.length ? [Math.min(...points.map((p) => p.when)), Math.max(...points.map((p) => p.when))] : [0, 1];
  const byTime = points.map((_, i) => i).sort((a, b) => points[a].when - points[b].when);
  const rank = new Float32Array(points.length);
  byTime.forEach((i, n) => (rank[i] = points.length > 1 ? n / (points.length - 1) : 0.72));
  const best = Math.max(1e-9, ...points.map((p) => p.weight ?? 0));
  // (within its field, by how well it was received: the best in the middle of the cluster)
  const place = new Int32Array(points.length);
  const inField = new Int32Array(F);
  FIELDS.forEach((f, fi) => {
    const mine = points.map((p, i) => ({ p, i })).filter(({ p }) => fieldIndex(p.field) === fi).sort((a, b) => (b.p.weight ?? 0) - (a.p.weight ?? 0) || b.p.when - a.p.when);
    mine.forEach(({ i }, n) => (place[i] = n));
    inField[fi] = mine.length;
    void f;
  });

  const few = points.length <= 12 ? 1.45 : points.length <= 40 ? 1.2 : 1; // (a handful of things: each is drawn larger, so they stand out of the dust)
  const entities: Entity[] = [];
  const index = new Map<string, number>();
  let n = 0;
  points.forEach((p, i) => {
    const f = fieldIndex(p.field);
    const age = newest > oldest ? (p.when - oldest) / (newest - oldest) : 0.72;
    const u = -0.9 + 1.8 * (0.62 * rank[i] + 0.38 * age);
    const a: V3 = [u * W, stream(f, u) + gauss() * H * 0.045, gauss() * 0.3];
    const c = cluster[f];
    const spread = c.radius * 0.92 * Math.sqrt((place[i] + 0.35) / Math.max(1, inField[f]));
    const b: V3 = [c.x + spread * Math.cos(place[i] * GOLDEN + f), c.y + spread * Math.sin(place[i] * GOLDEN + f), gauss() * 0.2];
    const liked = (p.weight ?? 0) / best;
    const big = (p.small ? 0.62 : 1) * few;
    ranked.at.set(b, i * 3);
    entities.push({ i, id: p.id, kind: p.kind ?? "paper", title: p.title, sub: "", field: p.field, authorId: null, authorName: "", date: p.when, href: null, links: [], at: { plant: a, fields: a, time: a, people: a }, spin: 0 });
    index.set(p.id, i);
    for (let k = 0; k < per(p); k++, n++) {
      // 0: the core. 1–3: a soft glow on it. the rest: fuzz close round it.
      const fuzz = k > 3 ? [gauss() * 0.05, gauss() * 0.05, gauss() * 0.05] : [0, 0, 0];
      pos.set([a[0] + fuzz[0], a[1] + fuzz[1], a[2] + fuzz[2]], n * 3);
      ranked.pos.set([b[0] + fuzz[0] * (1 + liked), b[1] + fuzz[1] * (1 + liked), b[2] + fuzz[2]], n * 3);
      // (on white a wide glow reads as a smudge: there it's a tight ring of tone round a larger core)
      const [s, al] = k === 0 ? [(day ? 10.5 : 8) * big, 1] : k <= 3 ? (day ? [(12 + 4 * k) * big, 0.085] : [(11 + 6 * k) * big, 0.12]) : [2.2 + 1.4 * r(), 0.34 + 0.3 * r()];
      size[n] = s;
      alpha[n] = al;
      ranked.look.set([s * (0.72 + 0.95 * liked), k === 0 ? 1 : al * (0.7 + 1.1 * liked), 0], n * 3);
      owner[n] = i;
      kindOf[n] = 0;
      fieldOf[n] = f;
      base.set(k === 0 && !day ? rgb[f].map((v) => v + (1 - v) * 0.25) : rgb[f], n * 3);
    }
  });

  // ---- the dust: most of it along the streams (more where a field has more), the rest a haze through everything ----
  const weights = FIELDS.map((_, f) => 0.45 / F + 0.55 * (points.length ? share[f] : 1 / F));
  const total = weights.reduce((a, b) => a + b, 0);
  for (let d = 0; d < dust; d++, n++) {
    const haze = r() < 0.16;
    let f = 0;
    for (let pick = r() * total, acc = 0; f < F - 1 && (acc += weights[f]) < pick; f++);
    const u = -1.06 + 2.12 * r();
    const thick = H * (0.07 + 0.09 * (0.5 + 0.5 * Math.sin(TAU * (1.7 * u + wave[f].at2))));
    const a: V3 = haze ? [gauss() * W * 0.6, gauss() * H * 0.5, gauss() * 1.2] : [u * W, stream(f, u) + gauss() * thick, gauss() * 0.7];
    const c = cluster[f];
    const far = Math.abs(gauss()) * c.radius * 0.72;
    const turn = TAU * r();
    const b: V3 = haze ? [gauss() * W * 0.62, gauss() * H * 0.52, gauss() * 1.2] : [c.x + far * Math.cos(turn), c.y + far * Math.sin(turn), gauss() * 0.6];
    pos.set(a, n * 3);
    ranked.pos.set(b, n * 3);
    size[n] = haze ? 1.5 + 1.3 * r() : 1.7 + 2.8 * r() * r();
    alpha[n] = (haze ? 0.13 + 0.17 * r() : 0.2 + 0.45 * r()) * (day ? 0.62 : 1); // (on white the dust is drawn fainter, so the real things stand out of it)
    ranked.look.set([size[n], alpha[n] * (!haze && points.length > 0 && share[f] === 0 ? 0.3 : 1), 0], n * 3); // (ranked: a field with nothing in it is only a trace)
    fieldOf[n] = haze ? -1 : f;
    base.set(haze ? [0.74, 0.76, 0.82] : rgb[f].map((v) => v + (1 - v) * 0.12 * r()), n * 3);
    // it drifts: a slow sway, each speck its own way (the renderer's move 9)
    move.set([gauss() * 0.06, gauss() * 0.045, 0, 9 + r() * 0.999], n * 4);
  }

  const nothing: Record<Layout, LocusLabel[]> = { plant: [], fields: [], time: [], people: [] };
  const model: LocusModel = {
    entities,
    count,
    pos: { plant: pos, fields: pos, time: pos, people: pos },
    size,
    alpha,
    born: new Float32Array(count),
    spin: new Float32Array(count),
    only: new Float32Array(count),
    owner,
    owner2: new Int32Array(count).fill(-1),
    kindOf,
    base,
    span: [oldest, newest + 1],
    months: [],
    labels: nothing,
    counts: {} as LocusModel["counts"],
    season: { key: "growing", label: "growing", week: 0, quiet: 0 },
    move,
  };
  const words: LocusLabel[] = names ? FIELDS.map((f, i) => ({ text: f.toLowerCase(), at: [cluster[i].x, cluster[i].y - cluster[i].radius - H * 0.06, 0] as V3, color: (textOf ?? colorOf)(f), small: true })) : [];
  return {
    model,
    ranked: { pos: ranked.pos, at: ranked.at, look: ranked.look, move, tint: null, labels: words, camera: { target: [0, 0, 0], dist: FIELD_DIST, pitch: 0 }, wide: 0.1 },
    fieldOf,
    index,
    center: { time: wave.map((w) => [0, w.mid * 0.85, 0] as V3), ranked: cluster.map((c) => [c.x, c.y, 0] as V3) },
  };
}
