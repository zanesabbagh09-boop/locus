// What every form in this folder is made with. A form is the same points as the plant, each told a new place: a
// thing's own points (a paper's cluster, a person's lantern), the threads between things, and the dust, which is the
// plant's own shape (about 70,000 points on a big screen, half that on a phone) and here becomes whatever the form
// needs: rings, bark, grass, water. Nothing is added or taken away, so the number of points on screen is the plant's.
// A form places what it cares about; done() gives everything else a sensible place (a thing nobody placed sits by
// what it belongs to, a thread arcs between its ends, dust nobody used is switched off).
import { FIELDS, fieldHex } from "@/lib/fields";
import { FORM, KINDS, THREAD, type Entity, type Kind, type LocusLabel, type LocusModel, type V3 } from "../build";
import type { FormContext, FormShape } from "../forms";

export const TAU = Math.PI * 2;
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const rgb = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const mix = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A number in [0, 1) from a whole number: the same in, the same out (a point's own bit of chance).
export function hash(n: number): number {
  let a = (n + 0x9e3779b9) | 0;
  a = Math.imul(a ^ (a >>> 16), 0x85ebca6b);
  a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
// …and one from the bell curve.
export const bell = (n: number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, hash(n)))) * Math.cos(TAU * hash(n + 0x51ed));
export const fieldIndex = (field: string | null) => {
  const k = (FIELDS as readonly string[]).indexOf(field ?? "Other");
  return k < 0 ? FIELDS.length - 1 : k;
};
export const fieldAngle = (k: number) => (k / FIELDS.length) * TAU - Math.PI / 2; // (where the plant's petal for it is)
export const fieldRgb = (k: number) => rgb(fieldHex(FIELDS[k]));
export const shortMonth = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toLowerCase();
// How a point moves: what the shader's aMove reads (components/LocusMap.tsx). The kinds a form may use:
// 2 a firefly drifting and blinking; 7 a pulse of light passing along a thread (x: how far along it this point is);
// 8 carried off on the wind and back; 9 swaying; 10 a slow ring going out and fading.
export const MOVES = { firefly: 2, pulse: 7, wind: 8, sway: 9, ripple: 10 } as const;

export type Kit = ReturnType<typeof kit>;
export function kit(model: LocusModel, ctx: FormContext, seed: number) {
  const n = model.count;
  const things = model.entities;
  const E = things.length;
  const pos = new Float32Array(n * 3);
  const look = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    look[i * 3] = model.size[i];
    look[i * 3 + 1] = model.alpha[i];
    look[i * 3 + 2] = model.born[i];
  }
  const at = new Float32Array(E * 3);
  const placed = new Uint8Array(n);
  const atSet = new Uint8Array(E);
  let move: Float32Array | null = null;
  const tint = new Float32Array(n * 3);
  const random = rng(seed);

  // ---- whose point is whose ---------------------------------------------------------------------------------
  const first = new Int32Array(E + 1); // a thing's own points are own[first[e] … first[e + 1]); the last is its core
  const dustList: number[] = [];
  const threads: { a: number; b: number; from: number; to: number }[] = []; // points from … to (not including `to`)
  for (let i = 0; i < n; i++) {
    const kind = model.kindOf[i];
    if (kind === FORM || model.owner[i] < 0) dustList.push(i);
    else if (kind === THREAD || model.owner2[i] >= 0) {
      const last = threads[threads.length - 1];
      if (last && last.to === i && last.a === model.owner[i] && last.b === model.owner2[i]) last.to = i + 1;
      else threads.push({ a: model.owner[i], b: model.owner2[i], from: i, to: i + 1 });
    } else first[model.owner[i] + 1]++;
  }
  for (let e = 0; e < E; e++) first[e + 1] += first[e];
  const own = new Int32Array(first[E]);
  const fill = new Int32Array(E);
  for (let i = 0; i < n; i++) {
    const e = model.owner[i];
    if (e >= 0 && model.owner2[i] < 0 && model.kindOf[i] !== FORM && model.kindOf[i] !== THREAD) own[first[e] + fill[e]++] = i;
  }
  const dust = Int32Array.from(dustList);
  for (let i = dust.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [dust[i], dust[j]] = [dust[j], dust[i]];
  }
  const D = dust.length;

  // ---- what belongs to what ---------------------------------------------------------------------------------
  const byId = new Map<string, number>(things.map((e) => [e.id, e.i]));
  const kinds = Object.fromEntries(KINDS.map((k) => [k.key, [] as number[]])) as Record<Kind, number[]>;
  const parent = new Int32Array(E).fill(-1); // a theorem's, note's or report's paper; a problem's idea; a sitting's person; a list's first paper; the paper an idea builds on
  for (const e of things) {
    kinds[e.kind].push(e.i);
    if (e.kind === "theorem" || e.kind === "note" || e.kind === "report") parent[e.i] = byId.get(`paper:${e.id.split(":")[1]}`) ?? -1;
    else if (e.kind === "problem") parent[e.i] = e.links.find((l) => things[l].kind === "idea") ?? -1;
    else if (e.kind === "sitting") parent[e.i] = byId.get(`person:${e.authorId}`) ?? -1;
    else if (e.kind === "list" || e.kind === "idea") parent[e.i] = e.links.find((l) => things[l].kind === "paper") ?? -1;
  }
  const span = Math.max(1, model.span[1] - model.span[0]);
  const when = (e: number) => clamp((things[e].date - model.span[0]) / span, 0, 1);
  const ups = (e: number) => ctx.data.upvotes?.[things[e].id] ?? Math.max(0, ctx.data.votes[things[e].id] ?? 0);
  const talk = (e: number) => ctx.data.talk[things[e].id] ?? 0;

  // ---- placing ------------------------------------------------------------------------------------------------
  const put = (i: number, x: number, y: number, z: number) => {
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    placed[i] = 1;
  };
  const core = (e: number) => own[first[e + 1] - 1];
  const points = (e: number) => first[e + 1] - first[e] - 1; // (not counting its core)
  // Where a thing is: its core goes there, and it's picked, ringed and joined from there.
  const stand = (e: number, x: number, y: number, z: number) => {
    at[e * 3] = x;
    at[e * 3 + 1] = y;
    at[e * 3 + 2] = z;
    atSet[e] = 1;
    if (first[e + 1] > first[e]) put(core(e), x, y, z);
  };
  const where = (e: number): V3 => [at[e * 3], at[e * 3 + 1], at[e * 3 + 2]];
  // Each of a thing's points but its core: fn(which of them, how many, the point).
  const each = (e: number, fn: (j: number, m: number, i: number) => void) => {
    const [a, m] = [first[e], first[e + 1] - first[e] - 1];
    for (let j = 0; j < m; j++) fn(j, m, own[a + j]);
  };
  // A loose ball of them round where it stands (flat: squashed in y).
  const blob = (e: number, spread: number, flat = 1) => {
    const [x, y, z] = [at[e * 3], at[e * 3 + 1], at[e * 3 + 2]];
    each(e, (_, __, i) => put(i, x + bell(i * 3) * spread, y + bell(i * 3 + 1) * spread * flat, z + bell(i * 3 + 2) * spread));
  };
  // Every one of a thing's points, its core too: fn(the point).
  const all = (e: number, fn: (i: number) => void) => {
    for (let k = first[e]; k < first[e + 1]; k++) fn(own[k]);
  };
  const resize = (e: number, size: number, alpha = 1) => {
    for (let k = first[e]; k < first[e + 1]; k++) {
      look[own[k] * 3] *= size;
      look[own[k] * 3 + 1] = Math.min(1, look[own[k] * 3 + 1] * alpha);
    }
  };
  const moving = (i: number, kind: number, phase: number, dx: number, dy: number, dz: number) => {
    move ??= new Float32Array(n * 4);
    move[i * 4] = dx;
    move[i * 4 + 1] = dy;
    move[i * 4 + 2] = dz;
    move[i * 4 + 3] = kind + (((phase % 1) + 1) % 1) * 0.999;
  };

  // ---- the dust -----------------------------------------------------------------------------------------------
  let used = 0;
  const share = (part: number) => Math.max(0, Math.floor(D * part)); // so many of the dust's points
  const left = () => D - used;
  // The next point of dust: where, how big, how bright, when it appears (0…1), its color. -1: there's none left.
  const speck = (x: number, y: number, z: number, size: number, alpha: number, born: number, c: V3): number => {
    if (used >= D) return -1;
    const i = dust[used++];
    put(i, x, y, z);
    look[i * 3] = size;
    look[i * 3 + 1] = alpha;
    look[i * 3 + 2] = born;
    tint[i * 3] = c[0];
    tint[i * 3 + 1] = c[1];
    tint[i * 3 + 2] = c[2];
    return i;
  };

  // ---- threads ------------------------------------------------------------------------------------------------
  // Each thread's points along a curve between its ends: fn(a, b, how far along 0…1) gives the place.
  const thread = (fn: (a: V3, b: V3, t: number, k: number) => V3, o: { size?: number; alpha?: number; pulse?: number } = {}) => {
    threads.forEach((th, k) => {
      const [a, b] = [where(th.a), where(th.b)];
      const m = th.to - th.from;
      const phase = hash(k * 31 + 7);
      for (let i = th.from; i < th.to; i++) {
        const t = m > 1 ? (i - th.from) / (m - 1) : 0.5;
        const p = fn(a, b, t, k);
        put(i, p[0], p[1], p[2]);
        if (o.size) look[i * 3] *= o.size;
        if (o.alpha) look[i * 3 + 1] = Math.min(1, look[i * 3 + 1] * o.alpha);
        if (o.pulse) moving(i, MOVES.pulse, phase, o.pulse < 0 ? 1 - t : t, Math.abs(o.pulse), 0); // (a pulse runs from its first end to its second; a negative one, back)
      }
    });
  };
  // …the usual way: an arc, lifted in the middle by `lift` × its length (and pulled toward the middle of the form by `pull`).
  const arcs = (lift = 0.25, pull = 0, o: { size?: number; alpha?: number; pulse?: number } = {}) =>
    thread((a, b, t) => {
      const len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const k = 4 * t * (1 - t);
      const s = 1 - pull * k;
      return [lerp(a[0], b[0], t) * s, lerp(a[1], b[1], t) + lift * len * k, lerp(a[2], b[2], t) * s];
    }, o);

  const done = (labels: LocusLabel[], camera: FormShape["camera"], wide: number): FormShape => {
    // a thing nobody placed: by what it belongs to, or in the middle
    for (let e = 0; e < E; e++) {
      if (atSet[e]) continue;
      const p = parent[e];
      const a = hash(e * 13 + 5) * TAU;
      if (p >= 0 && atSet[p]) stand(e, at[p * 3] + 0.07 * Math.cos(a), at[p * 3 + 1] + 0.04 + 0.04 * hash(e), at[p * 3 + 2] + 0.07 * Math.sin(a));
      else stand(e, 0.2 * Math.cos(a), 0, 0.2 * Math.sin(a));
    }
    for (let e = 0; e < E; e++) {
      let any = false;
      for (let k = first[e]; k < first[e + 1] - 1 && !any; k++) any = placed[own[k]] === 1;
      if (!any) blob(e, 0.045);
    }
    if (threads.length && !placed[threads[0].from]) arcs();
    // dust nobody used: off, and waiting where some of the form is (so it comes from there when it's wanted again)
    for (let k = used; k < D; k++) {
      const i = dust[k];
      const from = used ? dust[Math.floor(hash(i) * used)] : -1;
      if (from >= 0) put(i, pos[from * 3], pos[from * 3 + 1], pos[from * 3 + 2]);
      look[i * 3 + 1] = 0;
      look[i * 3 + 2] = 0;
    }
    return { pos, at, look, move, tint, labels, camera, wide };
  };

  return { model, ctx, things, n, E, D, random, kinds, parent, byId, threads, when, ups, talk, put, stand, where, core, points, each, all, blob, resize, moving, share, left, speck, thread, arcs, done };
}

// A form built with its own x across the screen, turned to lie that way: the map is first seen from along x, so
// what should read left to right (the wind) has to run along z. (x, y, z) → (−z, y, x), for places, the ways points
// move, the words and the camera.
export function turned(shape: FormShape): FormShape {
  const turn = (a: Float32Array, step: number, from = 0, to = a.length / step) => {
    for (let i = from; i < to; i++) [a[i * step], a[i * step + 2]] = [-a[i * step + 2], a[i * step]];
  };
  turn(shape.pos, 3);
  turn(shape.at, 3);
  if (shape.move) for (let i = 0; i < shape.move.length / 4; i++) if (Math.floor(shape.move[i * 4 + 3] + 0.0005) !== MOVES.pulse) turn(shape.move, 4, i, i + 1);
  const flip = (p: V3): V3 => [-p[2], p[1], p[0]];
  return { ...shape, labels: shape.labels.map((l) => ({ ...l, at: flip(l.at) })), camera: { ...shape.camera, target: flip(shape.camera.target) } };
}

// The fields with something in them, the papers of each in date order, and when each one started.
export function byField(K: Kit) {
  const lists: number[][] = FIELDS.map(() => []);
  for (const e of K.kinds.paper) lists[fieldIndex(K.things[e].field)].push(e);
  for (const list of lists) list.sort((a, b) => K.things[a].date - K.things[b].date);
  return lists;
}
export const title = (e: Entity, most = 26) => {
  const text = e.title.replace(/\$+/g, "").replace(/\s+/g, " ").trim();
  return text.length > most ? `${text.slice(0, most - 1)}…` : text;
};
