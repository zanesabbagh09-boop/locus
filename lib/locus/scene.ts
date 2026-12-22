// The world at \locus, drawn: what stands in it (lib/locus/map/world.ts) put on the stage (lib/locus/worldGl.ts). The
// same scene is the live one (components/locus/World.tsx) and a still of it (components/locus/worldPicture.ts).
//
// Sculptures are made and sampled a few milliseconds at a time (work), the biggest first, and only as fine as they're
// seen: far off a few thousand points each, close up as many as they have. Once cast they're kept, by what they're made
// of, for as long as the tab is open. A frame draws at most `budget` points, shared out by how much of the picture each
// sculpture fills.
import { fieldHex } from "@/lib/fields";
import { FOCAL } from "./gl";
import { clamp, emptyCast, mix, smooth, type Cast, type V3 } from "./map/sculpt";
import { sculpt, type Sculpted } from "./map/sculptures";
import { rng } from "./map/text";
import { seatsOf, type Arrangement, type Placed, type Thing, type World } from "./map/world";
import { coverOf, familyOf, LINK, patchOf, sizeOf, turnOf, wantOf, type Body, type Drawn, type Eye, type Nodes, type Place, type Stage, type Turned } from "./worldGl";

export type Look = {
  eye: Eye;
  w: number; // the picture, in its own pixels
  h: number;
  dpr: number; // pixels to a pixel
  time: number; // seconds
  from: Arrangement; // the arrangement it's leaving, the one it's going to, and how far along it is
  to: Arrangement;
  go: number;
  flat: number; // 0: in depth, 1: all on one plane
  links: number; // how much the links show, 0 … 1
  pulses: number; // and the pulses along them
  still: boolean; // nothing drifts, turns or breathes
  budget: number; // points
  lit: number; // the subject pointed at (−1: none)
  hot: number; // the paper pointed at
};
export type Seen = { x: number; y: number; z: number; px: number }; // where a thing is in the picture, how deep, and how far it reaches there

// ---- what's been cast, kept while the tab is open ------------------------------------------------------------------
type Made = { made: Sculpted; cast: Cast; marks: Float32Array | null };
const kept = new Map<string, Made>();
const KEPT = 5_000_000; // points
const roomIn = (c: Cast) => c.pos.length / 4;
function madeOf(s: Placed): Made {
  const key = [s.is, s.seed, s.plot?.tex ?? "", ...s.parts].join("|");
  const it = kept.get(key) ?? { made: sculpt(s.is, { parts: s.parts, plot: s.plot }, s.seed), cast: emptyCast(8192), marks: null };
  kept.delete(key); // (asked for again: the last to be let go)
  kept.set(key, it);
  let all = [...kept.values()].reduce((n, k) => n + roomIn(k.cast), 0);
  for (const [k, v] of kept) {
    if (all <= KEPT || v === it) break;
    all -= roomIn(v.cast);
    kept.delete(k);
  }
  return it;
}
function castTo(it: Made, n: number, most: number) {
  if (n > roomIn(it.cast)) {
    const more = emptyCast(Math.max(n, Math.min(most, roomIn(it.cast) * 2)));
    more.pos.set(it.cast.pos);
    more.nor.set(it.cast.nor);
    more.look.set(it.cast.look);
    more.count = it.cast.count;
    it.cast = more;
  }
  it.made.draw(it.cast, n);
}

// A few of its own points (x, y, z), out of the thick of it and far from each other: its outline, near enough from
// anywhere. A name stands clear of them, and its line ends on one.
const MARKS = 96;
function marksOf({ pos, count }: Cast): Float32Array {
  const n = Math.min(1100, count);
  const at = Float32Array.from({ length: n * 3 }, (_, k) => (pos[Math.floor(k / 3) * 4 + (k % 3)] * 1.5) / 32767);
  const apart = (a: number, b: number) => (at[a * 3] - at[b * 3]) ** 2 + (at[a * 3 + 1] - at[b * 3 + 1]) ** 2 + (at[a * 3 + 2] - at[b * 3 + 2]) ** 2;
  // (one with hardly any others near it is a stray, and no part of the outline)
  const around = new Uint16Array(n);
  for (let a = 0; a < n; a++)
    for (let b = 0; b < a; b++) {
      if (apart(a, b) >= 0.03) continue;
      around[a]++;
      around[b]++;
    }
  const far = new Float32Array(n).fill(Infinity);
  const out = new Float32Array(MARKS * 3);
  let next = around.indexOf(Math.max(...around));
  for (let k = 0; k < MARKS; k++) {
    out.set(at.subarray(next * 3, next * 3 + 3), k * 3);
    let most = -1;
    const from = next;
    for (let i = 0; i < n; i++) {
      if (around[i] < 3) continue;
      far[i] = Math.min(far[i], apart(i, from));
      if (far[i] > most) [next, most] = [i, far[i]];
    }
  }
  return out;
}

// ---- points put down one by one: papers, the core, the dust ----------------------------------------------------------
type Dot = { hue?: number; white?: number; lum?: number; size?: number; facing?: V3 };
function put(cast: Cast, p: V3, { hue = 0, white = 0, lum = 1, size = 1, facing }: Dot, r: () => number) {
  const o = cast.count++ * 4;
  for (let k = 0; k < 3; k++) {
    cast.pos[o + k] = clamp((p[k] * 32767) / 1.5, -32767, 32767);
    cast.nor[o + k] = facing ? Math.round(facing[k] * 127) : 0;
  }
  cast.pos[o + 3] = r() * 32767;
  cast.nor[o + 3] = Math.round(clamp(lum, 0, 2) * 63.5);
  cast.look[o] = Math.round(clamp(hue * 0.5 + 0.5) * 255);
  cast.look[o + 1] = Math.round(clamp(white) * 255);
  cast.look[o + 2] = Math.round(clamp(size / 4) * 255);
  cast.look[o + 3] = Math.floor(r() * 256);
}
const TAU = Math.PI * 2;
const onBall = (r: () => number): V3 => {
  const h = 2 * r() - 1;
  const a = TAU * r();
  const s = Math.sqrt(1 - h * h);
  return [s * Math.cos(a), h, s * Math.sin(a)];
};
const reachOf = (s: Placed) => s.spots.constellation.r;

// A paper: a small dense ball, white hot in the middle; the more it's been upvoted, the wider its glow. An idea: a
// smaller one. A draft: dim, with a ring round it (only you ever see it).
const dotsOf = (t: Thing) => (t.kind === "idea" ? 60 : t.kind === "draft" ? 180 : Math.round(mix(240, 580, clamp((t.r - 0.05) / 0.08)) + 200 * t.glow));
function node(cast: Cast, t: Thing, size: number, r: () => number) {
  const n = dotsOf(t);
  for (let i = 0; i < n; i++) {
    const w = onBall(r);
    if (t.kind === "draft" && i >= 104) {
      const a = ((i - 104) / 76) * TAU;
      put(cast, [size * 2 * Math.cos(a), size * 1.9 * Math.sin(a), size * 0.6 * Math.sin(a)], { white: 0.8, lum: 0.9, size: 0.85 }, r);
      continue;
    }
    const halo = t.kind !== "draft" && i / n > 0.86 - 0.24 * t.glow;
    const far = halo ? 1.15 + (0.5 + 1.4 * t.glow) * r() * r() : Math.pow(r(), 0.42);
    const look = t.kind === "draft" ? { white: 0.12, lum: 0.42 } : halo ? { white: 0.25, lum: 0.55 + 0.55 * t.glow } : { white: clamp(1.2 - far) + (r() < 0.22 ? 0.4 : 0.05), lum: 1.5 + 0.45 * t.glow };
    put(cast, [w[0] * far * size, w[1] * far * size, w[2] * far * size], { hue: (r() - 0.5) * 0.7, ...look }, r);
  }
}

type Piece = {
  s: Placed;
  it: Made | null;
  body: Body;
  hues: Float32Array;
  nodes: Body | null;
  seats: Float32Array; // 3 a thing: where it sits, in the sculpture's own space
  rings: Float32Array; // 4 a thing: an idea's way round its paper (how far out, how fast, from where, how it leans)
  cells: Float32Array; // 2 a thing: its place in its box, on the shelves
  cols: number; // (how many stand in a row)
  heart: { at: V3; r: number }; // the middle of its papers, and how far they are from it (its own space)
  want: number; // how many points it was last asked to show
  here: number; // how much of it has come in, out of the dust
  phase: number;
  // as it was last drawn
  from: Place;
  to: Place;
  turn: Turned;
  at: V3;
  r: number;
  unit: number; // a unit of the world, where it stands, in pixels
  grow: number; // how much bigger its papers are drawn than they are, to be seen from here
  seen: Seen;
  marks: Float32Array; // where a few of its points are in the picture (x, y), when asked
};

export type Scene = {
  world: World;
  work: (ms: number) => boolean; // makes more of it, for about this long: true while there's more to make
  make: (i: number) => void; // this one now (it's being flown to)
  made: (i: number) => boolean; // is this sculpture made yet
  arrive: (i: number, here: number) => void; // how much of it has come in, out of the dust: 0 … 1
  here: (i: number) => number; // (so how much of it there is to see)
  recolor: () => void; // (someone's field colors changed)
  draw: (look: Look) => number; // how many points that was
  // where things were, the last time it was drawn
  subject: (i: number) => Seen & { at: V3; r: number };
  heart: (i: number) => { at: V3; r: number }; // the middle of its papers, and how far round it they are
  thing: (i: number) => Seen & { at: V3; room: number }; // (room: how wide its place in its box is, on the shelves)
  core: () => Seen;
  tips: (i: number) => Seen[]; // where each subtopic's nerve or limb ends
  marks: (i: number, unit: number) => Float32Array | null; // a few of its own points, all over it (x, y; unit: how much a pixel counts)
  place: (at: V3) => Seen;
  dispose: () => void;
};

// A sculpture that's coming in has its papers light up once this much of it is there.
export const PAPERS_AT = 0.6;

// (the shader sets off some of a sculpture's points before others: its middle, and a paper, go halfway through)
const eased = (go: number) => smooth(0, 1, clamp(go * 1.6 - 0.3));

export function sceneOf(stage: Stage, world: World, { phone = false }: { phone?: boolean } = {}): Scene {
  const most = (s: Placed) => Math.round(s.points * (phone ? 0.45 : 1.7));
  const r = rng(world.seed ^ 0xd057);
  const nowhere = (): Place => ({ at: [0, 0, 0], r: 1, box: null });
  const pieces = world.subjects.map(
    (s, i): Piece => ({
      s,
      it: null,
      body: stage.body(8192),
      hues: familyOf(fieldHex(s.field)),
      nodes: null,
      seats: new Float32Array(s.things.length * 3),
      rings: new Float32Array(s.things.length * 4),
      cells: new Float32Array(s.things.length * 2),
      cols: 1,
      heart: { at: [0, 0, 0], r: 1 },
      want: 6000,
      here: 1,
      phase: i * 2.4 + r() * 2,
      from: nowhere(),
      to: nowhere(),
      turn: turnOf(0),
      at: [0, 0, 0],
      r: 1,
      unit: 1,
      grow: 1,
      seen: { x: 0, y: 0, z: 1, px: 1 },
      marks: new Float32Array(MARKS * 2),
    }),
  );
  const whose = new Map<number, [piece: number, nth: number]>(); // where each thing is
  pieces.forEach((p, i) => p.s.things.forEach((t, k) => whose.set(t, [i, k])));

  // ---- the papers, on their sculpture ----
  const seat = (p: Piece, i: number) => {
    const things = p.s.things.map((t) => world.things[t]);
    if (!things.length || !p.it) return;
    const rand = rng(p.s.seed ^ 0x0de5);
    const roundIt = (t: Thing) => t.kind === "idea" && whose.get(t.on)?.[0] === i;
    // papers in the order they were written, then drafts, then ideas that build on nothing: a new one moves none of the rest
    const rank = { paper: 0, draft: 1, idea: 2 };
    const order = things.map((_, k) => k).filter((k) => !roundIt(things[k]));
    order.sort((a, b) => rank[things[a].kind] - rank[things[b].kind] || things[a].date - things[b].date);
    const { seats } = p.it.made;
    const own = (): V3[] => Array.from({ length: 240 }, (_, k) => [0, 1, 2].map((j) => (p.it!.cast.pos[k * 28 + j] * 1.5) / 32767) as V3); // (none given: some of its own points)
    seatsOf(seats.length ? seats : own(), order.length, p.s.seed).forEach((at, k) => p.seats.set(at, order[k] * 3));
    // the ideas on a paper go round it, each its own way
    const round = new Map<number, number>();
    things.forEach((t, k) => {
      if (!roundIt(t)) return;
      const on = whose.get(t.on)![1];
      const nth = round.get(on) ?? 0;
      round.set(on, nth + 1);
      p.seats.copyWithin(k * 3, on * 3, on * 3 + 3);
      p.rings.set([(world.things[t.on].r * 1.8 + 0.05 + 0.045 * nth) / reachOf(p.s), (0.34 - 0.03 * Math.min(6, nth)) * (nth % 2 ? -1 : 1), rand(), 0.4 + rand() * 1.5], k * 4);
    });
    const seated = order.map((k) => [0, 1, 2].map((j) => p.seats[k * 3 + j]) as V3);
    const middle = [0, 1, 2].map((j) => seated.reduce((n, q) => n + q[j], 0) / Math.max(1, seated.length)) as V3;
    p.heart = { at: middle, r: Math.max(0, ...seated.map((q) => Math.hypot(q[0] - middle[0], q[1] - middle[1], q[2] - middle[2]))) };
    // on the shelves they stand in rows, the oldest first
    const [bw, bh] = p.s.spots.shelves.box ?? [1, 1];
    const cols = Math.max(1, Math.round(Math.sqrt((things.length * bw) / bh)));
    const rows = Math.max(1, Math.ceil(things.length / cols));
    const byDate = things.map((_, k) => k).sort((a, b) => things[a].date - things[b].date);
    p.cols = cols;
    // (somewhere in its place there, not in the middle of it: they're lights, not a table)
    const loose = things.length > 4 ? 0.42 : 0.2;
    byDate.forEach((k, c) => p.cells.set([(((c % cols) + 0.5 + (rand() - 0.5) * loose) / cols) * 1.7 - 0.85, 0.66 - ((Math.floor(c / cols) + 0.5 + (rand() - 0.5) * loose) / rows) * 1.45], k * 2));

    const total = things.reduce((n, t) => n + dotsOf(t), 0);
    const cast = emptyCast(total);
    const nodes: Nodes = { count: total, seat: new Float32Array(total * 3), ring: new Float32Array(total * 4), spot: new Float32Array(total * 3) };
    things.forEach((t, k) => {
      const from = cast.count;
      node(cast, t, t.r / reachOf(p.s), rand);
      for (let o = from; o < cast.count; o++) {
        nodes.seat.set(p.seats.subarray(k * 3, k * 3 + 3), o * 3);
        nodes.ring.set(p.rings.subarray(k * 4, k * 4 + 4), o * 4);
        nodes.spot.set([p.cells[k * 2], p.cells[k * 2 + 1], k], o * 3);
      }
    });
    p.nodes = stage.body(total, nodes);
    stage.fill(p.nodes, cast);
  };

  // ---- the core: you. A dense ball with your fields' colors running round it, and light coming off it ----
  const mine = world.core.fields.slice(0, 5);
  const coreHues = () => {
    const out = new Float32Array(15).fill(0.85); // (nothing written yet: no color yet)
    for (let i = 0; i < 5 && mine.length; i++) out.set(familyOf(fieldHex(mine[i % mine.length])).subarray(6, 9), i * 3);
    return out;
  };
  const core = { body: stage.body(phone ? 9000 : 26_000), hues: coreHues(), from: nowhere(), to: nowhere(), turn: turnOf(0), seen: { x: 0, y: 0, z: 1, px: 1 } as Seen, at: [0, 0, 0] as V3 };
  {
    const cast = emptyCast(core.body.most);
    for (let i = 0; i < core.body.most; i++) {
      const w = onBall(r);
      const kind = r(); // (all of it from the first point on: far off, only some of them are drawn)
      const far = kind < 0.08 ? 0.55 * Math.cbrt(r()) : kind < 0.88 ? 0.9 + 0.1 * Math.sqrt(r()) : 1.02 + 0.45 * r() ** 3;
      const band = Math.sin(w[1] * 2.6 + 1.1 * Math.sin(w[0] * 2.2 + 1) + w[2] * 1.4);
      put(cast, [w[0] * far, w[1] * far, w[2] * far], { hue: band * (mine.length > 1 ? 1 : 0.3), white: r() < 0.17 ? 0.9 : 0.06, lum: kind < 0.88 ? 1.4 : 0.75, facing: kind >= 0.08 && kind < 0.88 ? w : undefined }, r);
    }
    stage.fill(core.body, cast);
  }

  // ---- the dust: faint, everywhere, thicker in a few drifts ----
  const spread = Math.max(3.4, ...world.subjects.map(({ spots: { constellation: q } }) => Math.hypot(...q.at) + q.r)) * 2;
  const dust = { body: stage.body(phone ? 6000 : 20_000), hues: new Float32Array([0.42, 0.5, 1, 0.75, 0.5, 1, 1, 0.55, 0.85, 1, 0.8, 0.55, 0.5, 1, 0.9]), place: { at: [0, 0, 0] as V3, r: spread, box: null }, turn: turnOf(0) };
  {
    const cast = emptyCast(dust.body.most);
    const drifts = Array.from({ length: 9 }, () => ({ at: onBall(r), way: onBall(r), long: 0.4 + 0.5 * r() }));
    for (let i = 0; i < dust.body.most; i++) {
      let p: V3 = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
      if (i % 3 === 0) {
        const { at, way, long } = drifts[Math.floor(r() * drifts.length)];
        const t = (r() + r() - 1) * long;
        p = [0, 1, 2].map((k) => at[k] * 0.7 + way[k] * t + (r() + r() - 1) * 0.16) as V3;
      }
      put(cast, p, { hue: r() * 2 - 1, white: 0.15 + 0.7 * r(), lum: 0.42 + 1.2 * r() ** 2.4, size: 0.95 + 1.2 * r() ** 4 }, r);
    }
    stage.fill(dust.body, cast);
  }

  // ---- the links: from the core to each subject, and on to each of its papers; from a paper to whatever else it's about ----
  type Link = { kind: "subject" | "paper" | "touch"; subject: number; thing: number; to: number; bow: number; phase: number; hues: [number, number] }; // (hues: which of its colors it starts and ends in)
  const links: Link[] = [];
  pieces.forEach((p, i) => {
    const bow = (r() < 0.5 ? -1 : 1) * (0.06 + 0.08 * r());
    links.push({ kind: "subject", subject: i, thing: -1, to: -1, bow, phase: r(), hues: [2, 2] });
    p.s.things.forEach((t, k) => {
      if (world.things[t].kind === "idea") return;
      links.push({ kind: "paper", subject: i, thing: t, to: -1, bow: bow + (r() - 0.5) * 0.24, phase: r(), hues: [(k * 2) % 5, (k * 2 + 1 + (k % 2)) % 5] });
      for (const to of world.things[t].touches) links.push({ kind: "touch", subject: i, thing: t, to, bow: (r() - 0.5) * 0.3, phase: r(), hues: [2, 2] });
    });
  });
  const linkData = new Float32Array((links.length + 1) * LINK);

  // ---- making it, a little at a time ----
  const make = (p: Piece, i: number) => {
    p.it = madeOf(p.s);
    if (p.it.cast.count < 6000) castTo(p.it, Math.min(most(p.s), 6000), most(p.s));
    p.it.marks ??= marksOf(p.it.cast);
    stage.fill(p.body, p.it.cast);
    seat(p, i);
  };
  const work = (ms: number) => {
    const until = performance.now() + ms;
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].it) continue;
      make(pieces[i], i);
      if (performance.now() > until) return true;
    }
    for (;;) {
      // the one that's shortest of what it's asked to show
      let next: Piece | null = null;
      let least = 0.97;
      for (const p of pieces) {
        const share = p.it!.cast.count / Math.min(p.want, most(p.s));
        if (share < least) [next, least] = [p, share];
      }
      const late = performance.now() > until;
      if (next && !late) {
        castTo(next.it!, Math.min(most(next.s), next.it!.cast.count + 2500), most(next.s));
        continue;
      }
      for (const p of pieces) stage.fill(p.body, p.it!.cast);
      return !!next;
    }
  };

  // ---- a frame of it ----
  const sight = new Float32Array(9);
  let look: Look | null = null;
  const place = (p: V3): Seen => {
    const { eye, w, h } = look!;
    const [x, y, z] = [p[0] - eye.target[0], p[1] - eye.target[1], p[2] - eye.target[2]];
    const deep = sight[2] * x + sight[5] * y + sight[8] * z + eye.dist;
    const px = ((h / 2) * FOCAL) / Math.max(0.05, deep); // (a unit of the world, there, in pixels)
    return { x: w / 2 + (sight[0] * x + sight[3] * y + sight[6] * z) * px, y: h / 2 - (sight[1] * x + sight[4] * y + sight[7] * z) * px, z: deep, px };
  };
  const mixed = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // (a place of a sculpture's own, in the world: k's place in its box, when it's on the shelves)
  const ofPiece = (p: Piece, x: number, y: number, z: number, k: number): V3 => {
    const m = p.turn;
    const [tx, ty, tz] = [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
    const at = (q: Place): V3 => (q.box ? [q.at[0] + p.cells[k * 2] * q.box[0], q.at[1] + p.cells[k * 2 + 1] * q.box[1], q.at[2]] : [q.at[0] + tx * q.r, q.at[1] + ty * q.r, q.at[2] + tz * q.r]);
    return mixed(at(p.from), at(p.to), eased(look!.go));
  };
  const nodeAt = (p: Piece, k: number): V3 => {
    let [x, y, z] = [p.seats[k * 3], p.seats[k * 3 + 1], p.seats[k * 3 + 2]];
    const far = p.rings[k * 4] * p.grow;
    if (far > 0) {
      const a = p.rings[k * 4 + 2] * TAU + (look!.still ? 0 : look!.time) * p.rings[k * 4 + 1];
      const lean = p.rings[k * 4 + 3];
      [x, y, z] = [x + Math.cos(a) * far, y + Math.sin(a) * far * Math.sin(lean), z + Math.sin(a) * far * Math.cos(lean)];
    }
    return ofPiece(p, x, y, z, k);
  };

  const marksIn = (p: Piece, unit: number): Float32Array | null => {
    const own = p.it?.marks;
    if (!own || !look) return null;
    const { eye, w, h } = look;
    // (its own space as the eye has it, worked out once: where its middle is, and a step along each of its axes)
    const seen = ([x, y, z]: V3): V3 => [sight[0] * x + sight[3] * y + sight[6] * z, sight[1] * x + sight[4] * y + sight[7] * z, sight[2] * x + sight[5] * y + sight[8] * z];
    const o = ofPiece(p, 0, 0, 0, 0);
    const [a, b, c] = [ofPiece(p, 1, 0, 0, 0), ofPiece(p, 0, 1, 0, 0), ofPiece(p, 0, 0, 1, 0)].map((q) => seen([q[0] - o[0], q[1] - o[1], q[2] - o[2]]));
    const m = seen([o[0] - eye.target[0], o[1] - eye.target[1], o[2] - eye.target[2]]);
    for (let k = 0; k < MARKS; k++) {
      const [x, y, z] = [own[k * 3], own[k * 3 + 1], own[k * 3 + 2]];
      const px = (((h / 2) * FOCAL) / Math.max(0.05, m[2] + x * a[2] + y * b[2] + z * c[2] + eye.dist)) * unit;
      p.marks[k * 2] = (w / 2) * unit + (m[0] + x * a[0] + y * b[0] + z * c[0]) * px;
      p.marks[k * 2 + 1] = (h / 2) * unit - (m[1] + x * a[1] + y * b[1] + z * c[1]) * px;
    }
    return p.marks;
  };

  const order = pieces.map((_, i) => i);
  const linkTo = (n: number, a: V3, b: V3, hues: [Float32Array, number, Float32Array, number], strength: number, bow: number, phase: number, wide: number) => {
    const [from, i, into, j] = hues;
    linkData.set([a[0], a[1], a[2], b[0], b[1], b[2], from[i * 3], from[i * 3 + 1], from[i * 3 + 2], strength, into[j * 3], into[j * 3 + 1], into[j * 3 + 2], bow, phase, wide], n * LINK);
    return n + 1;
  };
  const WHITE = new Float32Array([1, 1, 1]);

  const draw = (v: Look): number => {
    look = v;
    turnOf(v.eye.yaw, v.eye.pitch, sight);
    const t = eased(v.go);
    const time = v.still ? 0 : v.time;
    const onShelf = mix(v.from === "shelves" ? 1 : 0, v.to === "shelves" ? 1 : 0, t);
    const onLine = mix(v.from === "timeline" ? 1 : 0, v.to === "timeline" ? 1 : 0, t);
    const breath = (phase: number) => 1 + 0.07 * Math.sin(time * 0.5 + phase);
    stage.begin(v.eye, v.w, v.h, v.go, time);

    // ---- where each stands now, and how many points it wants ----
    let wanted = 0;
    for (const p of pieces) {
      const drift = 0.05 * reachOf(p.s) * Math.sin(time * 0.31 + p.phase);
      for (const [q, name] of [[p.from, v.from], [p.to, v.to]] as const) {
        const spot = p.s.spots[name];
        q.at = [mix(spot.at[0], spot.flat[0], v.flat), mix(spot.at[1], spot.flat[1], v.flat) + (spot.box ? 0 : drift), spot.at[2] * (1 - v.flat)];
        q.r = spot.r;
        q.box = spot.box;
      }
      turnOf(0.24 * Math.sin(time * 0.11 + p.phase), 0, p.turn);
      p.at = mixed(p.from.at, p.to.at, t);
      p.r = mix(p.from.r, p.to.r, t);
      const at = place(p.at);
      p.unit = at.px;
      const reach = (q: Place) => (q.box ? Math.sqrt((4 * q.box[0] * q.box[1]) / Math.PI) : q.r); // (a box: of the round that's as big)
      p.seen = { ...at, px: at.px * mix(reach(p.from), reach(p.to), t) };
      const out = p.seen.px * (1.35 + onShelf);
      const off = at.z < -p.r || at.x + out < 0 || at.x - out > v.w || at.y + out < 0 || at.y - out > v.h;
      p.want = off ? 0 : Math.min(most(p.s), wantOf(p.seen.px, mix(coverOf(p.s.full), 3.2, onShelf), v.dpr));
      p.grow = clamp((3.2 * v.dpr * reachOf(p.s)) / (0.058 * p.r * p.unit), 1, 5);
      wanted += p.want;
    }
    // (you and the dust come out of it first)
    const share = Math.min(1, Math.max(0.1 * v.budget, v.budget - core.body.there - dust.body.there) / Math.max(1, wanted));
    for (const p of pieces) p.want = Math.ceil(p.want * share);
    order.sort((a, b) => pieces[b].seen.z - pieces[a].seen.z);
    let points = 0;
    const drawnOf = (i: number): Drawn | null => {
      const p = pieces[i];
      if (!p.want || !p.it) return null;
      const count = Math.min(p.body.there, p.want);
      const lit = v.lit === i;
      return {
        body: p.body,
        count,
        from: p.from,
        to: p.to,
        turnFrom: p.turn,
        turnTo: p.turn,
        hues: p.hues,
        light: 1.2 * breath(p.phase) * mix(1, 0.6, onShelf) * (lit ? mix(1.3, 2, onShelf) : 1),
        size: sizeOf(p.seen.px, mix(coverOf(p.s.full), 3.2, onShelf), count, v.dpr),
        deep: Math.max(0.2, p.seen.z),
        here: p.here,
      };
    };
    const all = order.map((i) => ({ i, d: drawnOf(i) })).filter((x): x is { i: number; d: Drawn } => !!x.d);
    core.from.at = world.core.at[v.from];
    core.to.at = world.core.at[v.to];
    core.from.r = world.core.r * (v.from === "shelves" ? 0 : 1); // (a wall of boxes has no middle)
    core.to.r = world.core.r * (v.to === "shelves" ? 0 : 1);
    core.at = mixed(core.from.at, core.to.at, t);
    const middle = place(core.at);
    core.seen = { ...middle, px: middle.px * mix(core.from.r, core.to.r, t) };
    turnOf(time * 0.09, 0.22, core.turn);
    const coreCount = Math.min(core.body.there, Math.ceil(wantOf(core.seen.px, 18, v.dpr) / 2.6)); // (big dots: it's the brightest thing there is)
    const you: Drawn = { body: core.body, count: coreCount, from: core.from, to: core.to, turnFrom: core.turn, turnTo: core.turn, hues: core.hues, light: (pieces.length ? 1.45 : 0.55) * breath(0), size: sizeOf(core.seen.px, 17, coreCount, v.dpr), deep: Math.max(0.2, core.seen.z), patch: patchOf(core.seen.px, coreCount), sink: 0.16 };

    // ---- what hides what, then the light: dust, sculptures from the back, links, papers, you ----
    for (const { i, d } of all) {
      const count = Math.ceil(d.count * 0.7);
      stage.solid({ ...d, count, patch: patchOf(pieces[i].seen.px, count) });
    }
    if (core.seen.px > 1) stage.solid(you);
    turnOf(time * 0.004, 0, dust.turn);
    stage.points({ body: dust.body, count: dust.body.there, from: dust.place, to: dust.place, turnFrom: dust.turn, turnTo: dust.turn, hues: dust.hues, light: 1, size: 1.4 * v.dpr, deep: v.eye.dist });
    for (const { d } of all) {
      stage.points(d);
      points += d.count;
    }

    let n = 0;
    const show = v.links * (1 - onShelf);
    const thin = Math.min(1, Math.sqrt(100 / Math.max(1, world.things.length)));
    if (show > 0.01)
      for (const l of links) {
        const p = pieces[l.subject];
        if (!p.it) continue;
        const lit = v.lit === l.subject || (l.thing >= 0 && v.hot === l.thing) || (v.lit >= 0 && l.to === v.lit) ? 1.8 : 1;
        const k = show * p.here * lit;
        const own: [Float32Array, number, Float32Array, number] = [p.hues, l.hues[0], p.hues, l.hues[1]];
        if (l.kind === "subject") {
          if (onLine < 0.98) n = linkTo(n, core.at, ofPiece(p, ...p.heart.at, 0), own, 1.05 * k * (1 - onLine), l.bow, l.phase, 1.5 + 1.3 * p.s.full);
          continue;
        }
        const node = nodeAt(p, whose.get(l.thing)![1]);
        // (along the timeline a paper hangs from its date; otherwise it's joined to you)
        const date: V3 = [world.whens[l.thing], world.axis.y, 0];
        if (l.kind === "paper") n = linkTo(n, onLine > 0 ? mixed(core.at, date, onLine) : core.at, node, own, 0.7 * thin * k, l.bow * (1 - onLine), l.phase, 1.1);
        else if (pieces[l.to].it) n = linkTo(n, node, pieces[l.to].at, [p.hues, 2, pieces[l.to].hues, 2], 0.34 * k, l.bow, l.phase, 1);
      }
    if (onLine > 0.01) n = linkTo(n, [world.axis.from, world.axis.y, 0], [world.axis.to, world.axis.y, 0], [WHITE, 0, WHITE, 0], 0.75 * onLine, 0, 0.5, 1.2);
    stage.links(linkData, n, v.pulses, v.dpr);

    for (const { i, d } of all) {
      const p = pieces[i];
      if (!p.nodes || p.here < PAPERS_AT) continue;
      const near = 0.085 * (p.r / reachOf(p.s)) * p.unit * p.grow;
      const hot = v.hot >= 0 && whose.get(v.hot)?.[0] === i ? whose.get(v.hot)![1] : -9;
      stage.points({ ...d, body: p.nodes, count: p.nodes.there, light: 1.15 * smooth(PAPERS_AT, 1, p.here), size: clamp(0.19 * near, 1.1 * v.dpr, 2.8 * v.dpr), patch: 0, behind: 0.5, hot, grow: p.grow, here: 1 });
    }
    if (core.seen.px > 1) stage.points(you);
    return points + you.count + dust.body.there;
  };

  return {
    world,
    work,
    make: (i) => void (pieces[i].it || make(pieces[i], i)),
    made: (i) => !!pieces[i]?.it,
    arrive: (i, here) => void (pieces[i].here = here),
    here: (i) => (pieces[i].it ? pieces[i].here : 0),
    recolor: () => {
      for (const p of pieces) p.hues = familyOf(fieldHex(p.s.field));
      core.hues = coreHues();
    },
    draw,
    subject: (i) => ({ ...pieces[i].seen, at: pieces[i].at, r: pieces[i].r }),
    heart: (i) => ({ at: ofPiece(pieces[i], ...pieces[i].heart.at, 0), r: pieces[i].heart.r * pieces[i].r }),
    thing: (i) => {
      const [on, k] = whose.get(i)!;
      const p = pieces[on];
      const at = nodeAt(p, k);
      const seen = place(at);
      return { ...seen, px: world.things[i].r * (p.r / reachOf(p.s)) * p.grow * seen.px, at, room: ((p.to.box?.[0] ?? 0) * 1.7 * seen.px) / p.cols };
    },
    core: () => core.seen,
    marks: (i, unit) => marksIn(pieces[i], unit),
    tips: (i) => (pieces[i].it?.made.tips ?? []).map((p) => place(ofPiece(pieces[i], p[0], p[1], p[2], 0))),
    place,
    dispose: () => {
      for (const p of pieces) {
        stage.drop(p.body);
        if (p.nodes) stage.drop(p.nodes);
      }
      stage.drop(core.body);
      stage.drop(dust.body);
    },
  };
}
