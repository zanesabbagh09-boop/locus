// The world at \locus, drawn: what stands in it (lib/locus/map/world.ts) put on the stage (lib/locus/worldGl.ts). The
// same scene is the live one (components/locus/World.tsx) and a still of it (components/locus/worldPicture.ts).
//
// Nothing in it moves by itself: the core, the curves, a node for each paper, and the lines between them, as plain
// dots on black. What moves is where it's seen from, and how it's arranged.
import { fieldHex } from "@/lib/fields";
import { FOCAL } from "./gl";
import { parseHex, type RGB } from "@/lib/oklch";
import { curveOf } from "./map/curves";
import { lineOf } from "./map/growth";
import { clamp, mix, smooth, type V3 } from "./map/space";
import { rng } from "./map/text";
import type { Arrangement, Placed, Thing, World } from "./map/world";
import { DOT, LINK, NODE, turnOf, type Dots, type Eye, type Place, type Stage } from "./worldGl";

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
  lit?: number; // the subject pointed at: the rest step back (−1: none)
  lift?: number; // and how far they have, 0 … 1
  drawn?: number; // how much of the lines that are new is drawn, 0 … 1
};
export type Seen = { x: number; y: number; z: number; px: number }; // where a thing is in the picture, how deep, and how far it reaches there

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const WHITE = [1, 1, 1] as [number, number, number];
const reachOf = (s: Placed) => s.spots.constellation.r;
const DIM = 0.32; // how strong what isn't pointed at is
const CORE = 300; // dots in the core

// A few of its own dots (x, y, z), far from each other: its outline, near enough from anywhere. A name stands clear of
// them, and its line ends on one.
const MARKS = 96;
function marksOf(data: Float32Array): Float32Array {
  const all = data.length / DOT;
  const n = Math.min(900, all);
  const at = Float32Array.from({ length: n * 3 }, (_, k) => data[Math.floor((Math.floor(k / 3) * all) / Math.max(1, n)) * DOT + (k % 3)]);
  const far = new Float32Array(n).fill(Infinity);
  const out = new Float32Array(MARKS * 3);
  let next = 0;
  for (let k = 0; n && k < MARKS; k++) {
    out.set(at.subarray(next * 3, next * 3 + 3), k * 3);
    const [x, y, z] = at.subarray(next * 3, next * 3 + 3);
    let most = -1;
    for (let i = 0; i < n; i++) {
      far[i] = Math.min(far[i], (at[i * 3] - x) ** 2 + (at[i * 3 + 1] - y) ** 2 + (at[i * 3 + 2] - z) ** 2);
      if (far[i] > most) [next, most] = [i, far[i]];
    }
  }
  return out;
}

type Piece = {
  s: Placed;
  dots: Dots | null; // (null: not made yet)
  ink: RGB;
  onLine: Int16Array; // the line of its curve each thing drew (−1: none)
  when: Float32Array; // how much of what's new is drawn before each thing is there (−1: it was there already)
  seats: Float32Array; // 3 a thing: where it sits, in the curve's own space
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
  made: (i: number) => boolean; // is this curve made yet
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

// before: how many lines of each subject were there last time (by its key): the ones after are drawn on (Look.drawn).
export function sceneOf(stage: Stage, world: World, before?: Record<string, number>): Scene {
  const nowhere = (): Place => ({ at: [0, 0, 0], r: 1 });
  const pieces = world.subjects.map(
    (s): Piece => ({ s, dots: null, ink: parseHex(fieldHex(s.field)), onLine: new Int16Array(s.things.length).fill(-1), when: new Float32Array(s.things.length).fill(-1), seats: new Float32Array(s.things.length * 3), heart: { at: [0, 0, 0], r: 1 }, own: null, from: nowhere(), to: nowhere(), at: [0, 0, 0], r: 1, seen: { x: 0, y: 0, z: 1, px: 1 }, marks: new Float32Array(MARKS * 2) }),
  );
  const whose = new Map<number, [piece: number, nth: number]>(); // where each thing is
  pieces.forEach((p, i) => p.s.things.forEach((t, k) => whose.set(t, [i, k])));

  // ---- the core: you. A small sphere of white dots, evenly over it and nothing inside ----
  const ball = Float32Array.from({ length: CORE * DOT }, (_, k) => {
    const [i, j] = [Math.floor(k / DOT), k % DOT];
    const y = 1 - (2 * i + 1) / CORE;
    const s = Math.sqrt(1 - y * y);
    return [Math.cos(i * GOLDEN) * s, y, Math.sin(i * GOLDEN) * s, 0, -1][j];
  });
  const core = { dots: stage.dots(ball), from: nowhere(), to: nowhere(), at: [0, 0, 0] as V3, seen: { x: 0, y: 0, z: 1, px: 1 } as Seen };

  // ---- a curve, and its papers on it: each on the line it drew ----
  const make = (p: Piece, i: number) => {
    const { s } = p;
    const curve = curveOf(s.is, s.plot);
    const had = before ? (before[s.key] ?? 0) : s.lines;
    const out: number[] = [];
    for (let k = 0; k < s.lines; k++) {
      const line = curve.lines[k];
      // (nothing published yet: every other dot)
      for (let o = 0; o < line.length; o += s.faint ? 8 : 4) out.push(line[o], line[o + 1], line[o + 2], k, k < had ? -1 : line[o + 3]);
    }
    const data = Float32Array.from(out);
    p.dots = stage.dots(data);
    p.own = marksOf(data);
    const things = s.things.map((t) => world.things[t]);
    if (!things.length || !data.length) return;
    const rand = rng(s.seed ^ 0x0de5);
    const roundIt = (t: Thing) => t.kind === "idea" && whose.get(t.on)?.[0] === i;
    // papers in the order they were written, then drafts, then ideas that build on nothing
    const rank = { paper: 0, draft: 1, idea: 2 };
    const order = things.map((_, k) => k).filter((k) => !roundIt(things[k]));
    order.sort((a, b) => rank[things[a].kind] - rank[things[b].kind] || things[a].date - things[b].date);
    // (each as far as it can get from those before it, without leaving its own line; so a new one never moves the old)
    const taken: V3[] = [];
    order.forEach((k, nth) => {
      const n = things[k].kind === "paper" ? lineOf(nth) : nth % Math.max(1, s.lines);
      if (things[k].kind === "paper") p.onLine[k] = n;
      const line = curve.lines[n];
      let [best, most] = [0, -Infinity];
      for (let o = 0; o < line.length; o += 4) {
        const least = taken.reduce((d, q) => Math.min(d, Math.hypot(q[0] - line[o], q[1] - line[o + 1], q[2] - line[o + 2])), 2);
        const score = least - 0.15 * line[o + 2] + 0.1 * line[o + 1]; // (of two as far, the nearer to whoever is looking)
        if (score > most) [best, most] = [o, score];
      }
      const at: V3 = [line[best], line[best + 1], line[best + 2]];
      taken.push(at);
      if (n >= had) p.when[k] = line[best + 3];
      p.seats.set(at, k * 3);
    });
    // the ideas on a paper stand by it
    const round = new Map<number, number>();
    things.forEach((t, k) => {
      if (!roundIt(t)) return;
      const on = whose.get(t.on)![1];
      const nth = round.get(on) ?? 0;
      round.set(on, nth + 1);
      p.when[k] = p.when[on];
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
  // (a place of a curve's own, in the world)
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
    const lit = pieces[v.lit ?? -1];
    const strongOf = (p: Piece) => (p.s.faint ? 0.6 : 1) * (lit && lit !== p ? mix(1, DIM, v.lift ?? 0) : 1);
    let points = 0;
    for (const p of pieces) {
      if (!p.dots) continue;
      const on = v.hot >= 0 ? whose.get(v.hot) : undefined;
      stage.show({ dots: p.dots, from: p.from, to: p.to, ink: p.ink, line: on && pieces[on[0]] === p ? p.onLine[on[1]] : -1, drawn: v.drawn ?? 1, strong: strongOf(p) });
      points += p.dots.n;
    }
    if (core.seen.px > 1) {
      stage.show({ dots: core.dots, from: core.from, to: core.to, ink: WHITE, ball: true });
      points += CORE;
    }

    // ---- the papers ----
    let n = 0;
    const node = (at: V3, wide: number, strong: number) => void nodeData.set([...at, wide * v.dpr, strong, strong, strong], n++ * NODE);
    for (const p of pieces) {
      if (!p.dots) continue;
      p.s.things.forEach((i, k) => {
        if (p.when[k] > (v.drawn ?? 1)) return;
        const { kind, r } = world.things[i];
        const at = nodeAt(p, k);
        const wide = (kind === "idea" ? 3 : kind === "draft" ? 4 : mix(4, 5, clamp((r - 0.052) / 0.078))) * (v.hot === i ? 1.45 : 1);
        const strong = (kind === "draft" ? 0.6 : 1) * (lit && lit !== p ? mix(1, DIM, v.lift ?? 0) : 1);
        node(at, wide, strong);
        if (kind === "draft") node(at, -(wide + 6), strong);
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
          if (onLine < 0.98) link(mixed(core.at, to, Math.min(1, (1.12 * mix(core.from.r, core.to.r, t)) / way)), to, p.ink, strong * (1 - onLine), l.bow);
        } else if (pieces[l.to].dots && onLine < 0.98) link(nodeAt(p, whose.get(l.thing)![1]), pieces[l.to].at, p.ink, strong * (1 - onLine), l.bow);
      }
    // (along the timeline a paper hangs from its date)
    if (onLine > 0.01) {
      for (const p of pieces) if (p.dots && strong > 0.01) p.s.things.forEach((i, k) => world.things[i].kind !== "idea" && link([world.whens[i], world.axis.y, 0], nodeAt(p, k), p.ink, strong * onLine, 0));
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
    recolor: () => pieces.forEach((p) => (p.ink = parseHex(fieldHex(p.s.field)))),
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
