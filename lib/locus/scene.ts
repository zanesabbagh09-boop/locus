// The world at \locus, drawn: what stands in it (lib/locus/map/world.ts) put on the stage (lib/locus/worldGl.ts). The
// same scene is the live one (components/locus/World.tsx) and a still of it (components/locus/worldPicture.ts).
//
// Nothing in it moves by itself: the core, the sculptures, a node for each paper, and the lines between them, as plain
// dots on black. What moves is where it's seen from, and how it's arranged.
import { fieldHex } from "@/lib/fields";
import { FOCAL } from "./gl";
import { clamp, emptyCast, mix, smooth, type V3 } from "./map/sculpt";
import { sculpt } from "./map/sculptures";
import { rng } from "./map/text";
import { seatsOf, type Arrangement, type Placed, type Thing, type World } from "./map/world";
import { DOT, inksOf, LINK, NODE, turnOf, type Dots, type Eye, type Place, type Stage } from "./worldGl";

export type Look = {
  eye: Eye;
  w: number; // the picture, in its own pixels
  h: number;
  dpr: number; // pixels to a pixel
  from: Arrangement; // the arrangement it's leaving, the one it's going to, and how far along it is
  to: Arrangement;
  go: number;
  flat: number; // 0: in depth, 1: all on one plane
  links: number; // how much the links show, 0 … 1
  hot: number; // the paper pointed at (−1: none)
};
export type Seen = { x: number; y: number; z: number; px: number }; // where a thing is in the picture, how deep, and how far it reaches there

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const WHITE = [1, 1, 1] as [number, number, number];
const reachOf = (s: Placed) => s.spots.constellation.r;
const FEW = 2400; // points a sculpture
const CORE = 300; // and the core

// A few of its own points (x, y, z), out of the thick of it and far from each other: its outline, near enough from
// anywhere. A name stands clear of them, and its line ends on one.
const MARKS = 96;
function marksOf(data: Float32Array): Float32Array {
  const n = Math.min(1100, data.length / DOT);
  const at = Float32Array.from({ length: n * 3 }, (_, k) => data[Math.floor(k / 3) * DOT + (k % 3)]);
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

type Piece = {
  s: Placed;
  dots: Dots | null; // (null: not made yet)
  inks: ReturnType<typeof inksOf>;
  seats: Float32Array; // 3 a thing: where it sits, in the sculpture's own space
  heart: { at: V3; r: number }; // the middle of its papers, and how far they are from it (its own space)
  own: Float32Array | null; // a few of its own points
  // as it was last drawn
  from: Place;
  to: Place;
  at: V3;
  r: number;
  seen: Seen;
  marks: Float32Array; // where a few of its points are in the picture (x, y), when asked
};

export type Scene = {
  world: World;
  work: (ms: number) => boolean; // makes more of it, for about this long: true while there's more to make
  make: (i: number) => void; // this one now (it's being flown to)
  made: (i: number) => boolean; // is this sculpture made yet
  recolor: () => void; // (someone's field colors changed)
  draw: (look: Look) => number; // how many dots that was
  // where things were, the last time it was drawn
  subject: (i: number) => Seen & { at: V3; r: number };
  heart: (i: number) => { at: V3; r: number }; // the middle of its papers, and how far round it they are
  thing: (i: number) => Seen & { at: V3; room: number }; // (room: how wide its place in its box is, on the shelves)
  core: () => Seen;
  marks: (i: number, unit: number) => Float32Array | null; // a few of its own points, all over it (x, y; unit: how much a pixel counts)
  place: (at: V3) => Seen;
  dispose: () => void;
};

export function sceneOf(stage: Stage, world: World): Scene {
  const nowhere = (): Place => ({ at: [0, 0, 0], r: 1 });
  const pieces = world.subjects.map(
    (s): Piece => ({ s, dots: null, inks: inksOf(fieldHex(s.field)), seats: new Float32Array(s.things.length * 3), heart: { at: [0, 0, 0], r: 1 }, own: null, from: nowhere(), to: nowhere(), at: [0, 0, 0], r: 1, seen: { x: 0, y: 0, z: 1, px: 1 }, marks: new Float32Array(MARKS * 2) }),
  );
  const whose = new Map<number, [piece: number, nth: number]>(); // where each thing is
  pieces.forEach((p, i) => p.s.things.forEach((t, k) => whose.set(t, [i, k])));

  // ---- the core: you. A small sphere of white dots, evenly over it and nothing inside ----
  const ball = Float32Array.from({ length: CORE * DOT }, (_, k) => {
    const [i, j] = [Math.floor(k / DOT), k % DOT];
    const y = 1 - (2 * i + 1) / CORE;
    const s = Math.sqrt(1 - y * y);
    return [Math.cos(i * GOLDEN) * s, y, Math.sin(i * GOLDEN) * s, 0, 0, -1][j];
  });
  const core = { dots: stage.dots(ball), from: nowhere(), to: nowhere(), at: [0, 0, 0] as V3, seen: { x: 0, y: 0, z: 1, px: 1 } as Seen };

  // ---- a sculpture, and its papers on it ----
  const make = (p: Piece, i: number) => {
    const made = sculpt(p.s.is, { parts: p.s.parts, plot: p.s.plot }, p.s.seed);
    const cast = emptyCast(FEW);
    made.draw(cast, FEW);
    const data = Float32Array.from({ length: cast.count * DOT }, (_, k) => (k % DOT < 3 ? (cast.pos[Math.floor(k / DOT) * 4 + (k % DOT)] * 1.5) / 32767 : k % DOT === 5 ? -1 : 0));
    p.dots = stage.dots(data);
    p.own = marksOf(data);
    const things = p.s.things.map((t) => world.things[t]);
    if (!things.length) return;
    const rand = rng(p.s.seed ^ 0x0de5);
    const roundIt = (t: Thing) => t.kind === "idea" && whose.get(t.on)?.[0] === i;
    // papers in the order they were written, then drafts, then ideas that build on nothing
    const rank = { paper: 0, draft: 1, idea: 2 };
    const order = things.map((_, k) => k).filter((k) => !roundIt(things[k]));
    order.sort((a, b) => rank[things[a].kind] - rank[things[b].kind] || things[a].date - things[b].date);
    const places = made.seats.length ? made.seats : Array.from({ length: 240 }, (_, k) => [0, 1, 2].map((j) => data[(k * 7 * DOT + j) % data.length]) as V3);
    seatsOf(places, order.length, p.s.seed).forEach((at, k) => p.seats.set(at, order[k] * 3));
    // the ideas on a paper stand by it
    const round = new Map<number, number>();
    things.forEach((t, k) => {
      if (!roundIt(t)) return;
      const on = whose.get(t.on)![1];
      const nth = round.get(on) ?? 0;
      round.set(on, nth + 1);
      const a = rand() * TAU + nth * 2.4;
      const off = 0.1 + 0.02 * nth;
      p.seats.set([p.seats[on * 3] + Math.cos(a) * off, p.seats[on * 3 + 1] + Math.sin(a) * off, p.seats[on * 3 + 2]], k * 3);
    });
    const seated = order.map((k) => [0, 1, 2].map((j) => p.seats[k * 3 + j]) as V3);
    const middle = [0, 1, 2].map((j) => seated.reduce((n, q) => n + q[j], 0) / Math.max(1, seated.length)) as V3;
    p.heart = { at: middle, r: Math.max(0, ...seated.map((q) => Math.hypot(q[0] - middle[0], q[1] - middle[1], q[2] - middle[2]))) };
  };
  const work = (ms: number) => {
    const until = performance.now() + ms;
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].dots) continue;
      if (performance.now() > until) return true;
      make(pieces[i], i);
    }
    return false;
  };

  // ---- the links: from the core to each subject; from a paper to whatever else it's about ----
  type Link = { subject: number; thing: number; to: number; bow: number };
  const r = rng(world.seed ^ 0xd057);
  const bow = (most: number) => (r() < 0.5 ? -1 : 1) * most * (0.5 + 0.5 * r());
  const links: Link[] = pieces.flatMap((p, i) => [{ subject: i, thing: -1, to: -1, bow: bow(0.09) }, ...p.s.things.flatMap((t) => world.things[t].touches.map((to) => ({ subject: i, thing: t, to, bow: bow(0.11) })))]);
  const linkData = new Float32Array((links.length + world.things.length + 1) * LINK);
  const nodeData = new Float32Array(world.things.length * 2 * NODE);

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
  const eased = () => smooth(0, 1, look!.go);
  // (a place of a sculpture's own, in the world)
  const ofPiece = (p: Piece, [x, y, z]: V3): V3 => [p.at[0] + x * p.r, p.at[1] + y * p.r, p.at[2] + z * p.r];
  const nodeAt = (p: Piece, k: number): V3 => ofPiece(p, [p.seats[k * 3], p.seats[k * 3 + 1], p.seats[k * 3 + 2]]);

  const marksIn = (p: Piece, unit: number): Float32Array | null => {
    if (!p.own || !look) return null;
    for (let k = 0; k < MARKS; k++) {
      const q = place(ofPiece(p, [p.own[k * 3], p.own[k * 3 + 1], p.own[k * 3 + 2]]));
      p.marks[k * 2] = q.x * unit;
      p.marks[k * 2 + 1] = q.y * unit;
    }
    return p.marks;
  };

  const draw = (v: Look): number => {
    look = v;
    turnOf(v.eye.yaw, v.eye.pitch, sight);
    const t = eased();
    const onShelf = mix(v.from === "shelves" ? 1 : 0, v.to === "shelves" ? 1 : 0, t);
    const onLine = mix(v.from === "timeline" ? 1 : 0, v.to === "timeline" ? 1 : 0, t);
    stage.begin(v.eye, v.w, v.h, v.dpr, t, v.flat);

    // ---- where each stands now ----
    for (const p of pieces) {
      for (const [q, name] of [[p.from, v.from], [p.to, v.to]] as const) {
        const spot = p.s.spots[name];
        q.at = [mix(spot.at[0], spot.flat[0], v.flat), mix(spot.at[1], spot.flat[1], v.flat), spot.at[2] * (1 - v.flat)];
        q.r = spot.r;
      }
      p.at = mixed(p.from.at, p.to.at, t);
      p.r = mix(p.from.r, p.to.r, t);
      const at = place(p.at);
      p.seen = { ...at, px: at.px * p.r };
    }
    core.from.at = world.core.at[v.from];
    core.to.at = world.core.at[v.to];
    core.from.r = world.core.r * (v.from === "shelves" ? 0 : 1); // (a wall of boxes has no middle)
    core.to.r = world.core.r * (v.to === "shelves" ? 0 : 1);
    core.at = mixed(core.from.at, core.to.at, t);
    const middle = place(core.at);
    core.seen = { ...middle, px: middle.px * mix(core.from.r, core.to.r, t) };

    // ---- the dots ----
    let points = 0;
    for (const p of pieces) {
      if (!p.dots) continue;
      stage.show({ dots: p.dots, from: p.from, to: p.to, ...p.inks });
      points += p.dots.n;
    }
    if (core.seen.px > 1) {
      stage.show({ dots: core.dots, from: core.from, to: core.to, ink: WHITE, tint: WHITE, ball: true });
      points += CORE;
    }

    // ---- the papers ----
    let n = 0;
    const node = (at: V3, wide: number, strong: number) => void nodeData.set([...at, wide * v.dpr, strong, strong, strong], n++ * NODE);
    for (const p of pieces) {
      if (!p.dots) continue;
      p.s.things.forEach((i, k) => {
        const { kind, r } = world.things[i];
        const at = nodeAt(p, k);
        const wide = (kind === "idea" ? 3 : kind === "draft" ? 4 : mix(4, 5, clamp((r - 0.052) / 0.078))) * (v.hot === i ? 1.45 : 1);
        node(at, wide, kind === "draft" ? 0.6 : 1);
        if (kind === "draft") node(at, -(wide + 6), 0.6);
      });
    }
    stage.nodes(nodeData, n);

    // ---- the lines ----
    n = 0;
    const link = (a: V3, b: V3, ink: ArrayLike<number>, strong: number, bow: number) => void linkData.set([...a, ...b, ink[0], ink[1], ink[2], strong, bow], n++ * LINK);
    const strong = 0.6 * v.links * (1 - onShelf);
    if (strong > 0.01)
      for (const l of links) {
        const p = pieces[l.subject];
        if (!p.dots) continue;
        if (l.thing < 0) {
          // (from the core's edge, not through it)
          const to = ofPiece(p, p.heart.at);
          const way = Math.hypot(to[0] - core.at[0], to[1] - core.at[1], to[2] - core.at[2]) || 1;
          if (onLine < 0.98) link(mixed(core.at, to, Math.min(1, (1.12 * mix(core.from.r, core.to.r, t)) / way)), to, p.inks.ink, strong * (1 - onLine), l.bow);
        } else if (pieces[l.to].dots) link(nodeAt(p, whose.get(l.thing)![1]), pieces[l.to].at, p.inks.ink, strong, l.bow);
      }
    // (along the timeline a paper hangs from its date)
    if (onLine > 0.01) {
      for (const p of pieces) if (p.dots && strong > 0.01) p.s.things.forEach((i, k) => world.things[i].kind !== "idea" && link([world.whens[i], world.axis.y, 0], nodeAt(p, k), p.inks.ink, strong * onLine, 0));
      link([world.axis.from, world.axis.y, 0], [world.axis.to, world.axis.y, 0], WHITE, 0.6 * onLine, 0);
    }
    stage.links(linkData, n);
    return points + world.things.length;
  };

  return {
    world,
    work,
    make: (i) => void (pieces[i].dots || make(pieces[i], i)),
    made: (i) => !!pieces[i]?.dots,
    recolor: () => pieces.forEach((p) => (p.inks = inksOf(fieldHex(p.s.field)))),
    draw,
    subject: (i) => ({ ...pieces[i].seen, at: pieces[i].at, r: pieces[i].r }),
    heart: (i) => ({ at: ofPiece(pieces[i], pieces[i].heart.at), r: pieces[i].heart.r * pieces[i].r }),
    thing: (i) => {
      const [on, k] = whose.get(i)!;
      const p = pieces[on];
      const at = nodeAt(p, k);
      const seen = place(at);
      return { ...seen, px: world.things[i].r * (p.r / reachOf(p.s)) * seen.px, at, room: 0 };
    },
    core: () => core.seen,
    marks: (i, unit) => marksIn(pieces[i], unit),
    place,
    dispose: () => {
      for (const p of pieces) if (p.dots) stage.drop(p.dots);
      stage.drop(core.dots);
    },
  };
}
