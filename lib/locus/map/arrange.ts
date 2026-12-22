// Where things stand in the world at \locus, three ways. Pure and seeded. All in the world's own units (a big subject
// reaches about 2), x to the right, y up, z away from whoever is looking.
//
// constellation: the core in the middle and the subjects in a ring round it, the ones that share papers side by side; seen
// from the front none covers another. timeline: along one line, each over the time its papers were written. shelves: a
// wall of boxes, one a subject, as big as what's in it.
import { FOCAL } from "../gl.ts";
import { mix, type V3 } from "./space.ts";
import { rng } from "./text.ts";

export type Body = { r: number; side: number; up: number; down: number }; // how big a curve is, and how far it reaches each way
export type Spot = {
  at: V3;
  flat: [number, number]; // and where, when it's all on one plane
  r: number;
  box: [number, number] | null; // half its width and height, on the shelves
};

// What each takes up, seen from the front: an ellipse half as wide as a, half as high as b, with clear room round it; and
// how far its middle is above the curve's own.
type Room = { a: number; b: number; lift: number };
const roomOf = (d: Body): Room => ({ a: d.side + 0.2, b: (d.up + d.down) / 2 + 0.2, lift: (d.up - d.down) / 2 });
const across = (o: Room, ux: number, uy: number) => Math.hypot(o.a * ux, o.b * uy); // how far it reaches that way

export const ABOVE = 0.2; // how far from above the constellation is first seen (radians)
const NAME = 0.5; // room under the core for a name

// A ring round the core, or a few: the biggest nearest, those that share papers side by side, evenly apart, as wide for
// its height as the frame is. It's set out flat, as it will be seen, where nothing may cover anything; then each is moved
// a little nearer or farther along the line it's seen along. So from where you first see it all of it shows, and it's
// deep as soon as you move.
export function constellation(list: Body[], between: number[][], core: number, wide: number, seed: number): Spot[] {
  const n = list.length;
  if (!n) return [];
  const r = rng(seed ^ 0x51a7);
  const s = Math.sqrt(Math.max(0.5, Math.min(2, wide))); // (how much wider than high: s² to 1)
  const rooms = list.map(roomOf);
  // how far back each stands, one nearer, one farther; and nearer it looks bigger, so it's given that much more room
  const back = list.map((_, i) => (n < 2 ? 0 : (i % 2 ? 1 : -1) * (0.25 + 0.35 * r())));
  const far = 6;
  rooms.forEach((d, i) => {
    const k = Math.max(1, far / (far + back[i]));
    d.a *= k;
    d.b *= k;
  });

  // ---- which ring each is on: the biggest first, as many as go round it ----
  const order = list.map((_, i) => i).sort((a, b) => list[b].r - list[a].r || a - b);
  const wideOf = (i: number) => Math.max(rooms[i].a, rooms[i].b);
  const rings: { of: number[]; out: number }[] = [];
  let inner = core + NAME; // (how far out the last ring reaches)
  for (let k = 0; k < n; ) {
    const out = inner + wideOf(order[k]);
    const of: number[] = [];
    let room = Math.PI * 2 * out * 0.92;
    while (k < n && (n <= 10 || of.length < 2 || room >= 2 * wideOf(order[k]))) {
      room -= 2 * wideOf(order[k]);
      of.push(order[k++]);
    }
    if (n - k > 0 && n - k < 3) while (k < n) of.push(order[k++]); // (one or two alone on a ring of their own look lost)
    rings.push({ of, out });
    inner = out + wideOf(of[0]);
  }

  // ---- round each ring ----
  const X = new Float64Array(n);
  const Y = new Float64Array(n);
  const put: number[] = [];
  const clear = (i: number, others: number[]) =>
    others.every((j) => {
      const [dx, dy] = [X[i] - X[j], Y[i] - Y[j]];
      const d = Math.hypot(dx, dy) || 1e-3;
      return d >= across(rooms[i], dx / d, dy / d) + across(rooms[j], dx / d, dy / d);
    });
  let least = 0;
  rings.forEach(({ of, out }, ring) => {
    // each next to the one it has most in common with
    const row = [of[0]];
    const left = of.slice(1);
    while (left.length) {
      const last = row[row.length - 1];
      let best = 0;
      left.forEach((j, k) => (between[last]?.[j] ?? 0) > (between[last]?.[left[best]] ?? 0) + 1e-9 && (best = k));
      row.push(...left.splice(best, 1));
    }
    const sum = row.reduce((t, i) => t + wideOf(i), 0);
    const from = row.length === 1 ? 0 : row.length === 2 ? Math.PI : Math.PI / 2 + (ring % 2 ? Math.PI / row.length : 0);
    // (out as far as it takes for none to touch another, or the core and its name)
    for (let o = Math.max(out, least) * 0.8, tries = 0; tries < 200; tries++, o *= 1.03) {
      let gone = 0;
      row.forEach((i, k) => {
        if (k) gone += (wideOf(row[k - 1]) + wideOf(i)) / (2 * sum);
        // (evenly along the ring, not evenly by angle: it isn't round)
        const a = along(from, gone, s);
        X[i] = Math.cos(a) * o * s;
        Y[i] = (Math.sin(a) * o) / s;
      });
      least = o;
      const free = (i: number) => {
        const d = Math.hypot(X[i], Y[i]);
        return d - across(rooms[i], X[i] / d, Y[i] / d) >= core + (Y[i] < 0 && Math.abs(X[i]) < rooms[i].a + 0.6 ? NAME : 0.12);
      };
      if (row.every((i, k) => free(i) && clear(i, [...put, ...row.slice(0, k)]))) break;
    }
    put.push(...row);
  });

  // (looked at in its middle; moved along the line it's seen along)
  const mid = (v: Float64Array, of: (d: Room) => number) => (Math.max(core, ...rooms.map((d, i) => v[i] + of(d))) + Math.min(-core, ...rooms.map((d, i) => v[i] - of(d)))) / 2;
  const [cx, cy] = [mid(X, (d) => d.a), mid(Y, (d) => d.b)];
  const eye = 1.12 * FOCAL * Math.max(...rooms.map((d, i) => Math.max((Math.abs(X[i] - cx) + d.a) / Math.max(0.5, wide), Math.abs(Y[i] - cy) + d.b)));
  const [sin, cos] = [Math.sin(ABOVE), Math.cos(ABOVE)];
  return list.map((d, i) => {
    const k = (eye + back[i]) / eye;
    const [x, y, z] = [cx + (X[i] - cx) * k, cy + (Y[i] - cy) * k - rooms[i].lift, back[i]];
    return { at: [x, y * cos - z * sin, y * sin + z * cos], flat: [X[i], Y[i] - rooms[i].lift], r: d.r, box: null };
  });
}
// The angle a share of the way round an ellipse (s² times as wide as high) from another, measured along it.
function along(from: number, share: number, s: number): number {
  const N = 240;
  const step = (Math.PI * 2) / N;
  const speed = (a: number) => Math.hypot(Math.sin(a) * s, Math.cos(a) / s);
  let whole = 0;
  for (let i = 0; i < N; i++) whole += speed(from - (i + 0.5) * step);
  let gone = 0;
  for (let i = 0; i < N; i++) {
    const d = speed(from - (i + 0.5) * step);
    if (gone + d >= share * whole) return from - (i + (share * whole - gone) / d) * step; // (clockwise)
    gone += d;
  }
  return from;
}

export type Tick = { x: number; text: string }; // a year (or a month) on the timeline
export type Timeline = { spots: Spot[]; axis: { y: number; from: number; to: number }; ticks: Tick[]; when: (date: number) => number };
const DAY = 86_400_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// dates: when each subject's papers were written, in order. It may stand over any of the time it was written in, and is
// put as near the middle of that as there's room: so subjects kept up for years side by side don't pile up on one spot.
export function timeline(bodies: Body[], dates: number[][], wide: number, seed: number): Timeline {
  const rooms = bodies.map(roomOf);
  const r = rng(seed ^ 0x7e11);
  const list = dates.flat();
  const [oldest, newest] = list.length ? [Math.min(...list), Math.max(...list)] : [0, 0];
  const pad = Math.max(1.5 * DAY, (newest - oldest) * 0.04);
  const [first, last] = [oldest - pad, newest + pad];
  const at = (of: number[], q: number) => of[Math.round((of.length - 1) * q)] ?? oldest;
  // long enough that what stands along it isn't piled high; more so on a wide frame
  const area = rooms.reduce((s, d) => s + d.a * d.b * 4, 0);
  let W = Math.max(2.6, Math.sqrt(area * Math.max(0.6, wide)) * (wide < 1 ? 0.75 : 1.15));
  let spots: Spot[] = [];
  let low = 0;
  for (let go = 0; go < 6; go++) {
    [spots, low] = [[], -1];
    const when = (d: number) => ((d - first) / (last - first) - 0.5) * W;
    let tall = 0;
    const placed: [number, number][] = [];
    rooms.forEach((d, i) => {
      const [x0, x1, middle] = [when(at(dates[i], 0.12)), when(at(dates[i], 0.88)), when(at(dates[i], 0.5))];
      let best: [number, number] = [middle, 0];
      let least = Infinity;
      for (let j = 0; j <= 10; j++) {
        const x = j === 10 ? middle : mix(x0, x1, j / 9);
        // (on the line, or as near above or below it as there's room)
        for (let k = 0; k < 1200; k++) {
          const y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.1;
          const cost = Math.abs(y) + 0.3 * Math.abs(x - middle);
          if (cost >= least) break;
          const hits = placed.some(([ox, oy], m) => {
            const far = Math.hypot(ox - x, oy - y) || 1e-3;
            return far < across(rooms[m], (ox - x) / far, (oy - y) / far) + across(d, (ox - x) / far, (oy - y) / far);
          });
          if (hits) continue;
          [best, least] = [[x, y], cost];
          break;
        }
      }
      tall = Math.max(tall, Math.abs(best[1]) + d.b);
      low = Math.min(low, best[1] - d.b);
      placed.push(best);
      const [bx, by] = [best[0], best[1] - d.lift];
      spots.push({ at: [bx, by, (r() - 0.5) * 0.9], flat: [bx, by], r: bodies[i].r, box: null });
    });
    if ((2 * tall + 1.4) * wide <= W * 1.15) break;
    W *= 1.22;
  }
  const when = (d: number) => ((d - first) / (last - first) - 0.5) * W;
  // the years; over a year or so, the months; over a few weeks, the days
  const ticks: Tick[] = [];
  const mark = (t: number, text: string) => t >= first && t <= newest + DAY && ticks.push({ x: when(t), text });
  const [from, to] = [new Date(first), new Date(newest)];
  const [y0, y1] = [from.getUTCFullYear(), to.getUTCFullYear()];
  const span = newest - oldest;
  if (span > 500 * DAY) {
    const every = Math.max(1, Math.ceil((y1 - y0) / 12));
    for (let y = y0; y <= y1; y++) if (y % every === 0) mark(Date.UTC(y, 0, 1), String(y));
  } else if (span > 75 * DAY) {
    const every = span > 240 * DAY ? 2 : 1;
    for (let m = y0 * 12 + from.getUTCMonth(); m <= y1 * 12 + to.getUTCMonth(); m++) if (m % every === 0) mark(Date.UTC(Math.floor(m / 12), m % 12, 1), `${MONTHS[m % 12]} ${Math.floor(m / 12)}`);
  } else if (list.length) {
    const every = Math.max(1, Math.ceil(span / DAY / 6));
    for (let t = Math.floor(oldest / DAY) * DAY; t <= newest; t += every * DAY) mark(t, `${MONTHS[new Date(t).getUTCMonth()]} ${new Date(t).getUTCDate()}`);
  }
  return { spots, axis: { y: low - 0.5, from: -W / 2, to: W / 2 }, ticks, when };
}

// Boxes as near square as they can be, in rows and columns, the biggest first (Bruls, Huizing and van Wijk's treemap).
export function shelves(weights: number[], wide: number, reach: number): Spot[] {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const H = reach;
  const W = H * wide;
  const order = weights.map((w, i) => ({ i, a: (w / total) * W * H })).sort((a, b) => b.a - a.a || a.i - b.i);
  const out: Spot[] = weights.map(() => ({ at: [0, 0, 0], flat: [0, 0], r: 0.1, box: [0.1, 0.1] }));
  let [x, y, w, h] = [-W / 2, H / 2, W, H]; // (what's left: its top left corner, and its size)
  const worst = (row: { a: number }[], side: number) => {
    const sum = row.reduce((s, o) => s + o.a, 0);
    const deep = sum / side;
    return Math.max(...row.map((o) => Math.max(deep / (o.a / deep), o.a / deep / deep)));
  };
  let row: typeof order = [];
  const lay = () => {
    if (!row.length) return;
    const sum = row.reduce((s, o) => s + o.a, 0);
    const tall = w >= h; // (a column down the left of what's left, or a row along its top)
    const deep = sum / (tall ? h : w);
    let run = 0;
    for (const o of row) {
      const long = o.a / deep;
      const [bw, bh] = tall ? [deep, long] : [long, deep];
      const [bx, by] = tall ? [x, y - run] : [x + run, y];
      const gap = 0.045 * Math.min(1, H / 6);
      const [mx, my] = [bx + bw / 2, by - bh / 2];
      out[o.i] = { at: [mx, my, 0], flat: [mx, my], r: Math.max(0.1, 0.42 * Math.min(bw, bh)), box: [Math.max(0.02, bw / 2 - gap), Math.max(0.02, bh / 2 - gap)] };
      run += long;
    }
    if (tall) [x, w] = [x + deep, w - deep];
    else [y, h] = [y - deep, h - deep];
    row = [];
  };
  for (const o of order) {
    const side = Math.min(w, h);
    if (row.length && worst([...row, o], side) > worst(row, side)) lay();
    row.push(o);
  }
  lay();
  return out;
}
