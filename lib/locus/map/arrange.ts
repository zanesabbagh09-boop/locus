// Where things stand in the world at \locus, three ways. Pure and seeded. All in the world's own units (a big sculpture
// reaches about 2), x to the right, y up, z away from whoever is looking.
//
// constellation: the core in the middle and the sculptures round it, the ones that share papers near each other; seen
// from the front none covers another. timeline: along one line, each over the time its papers were written. shelves: a
// wall of boxes, one a subject, as big as what's in it.
import { FOCAL } from "../gl.ts";
import { mix, type V3 } from "./sculpt.ts";
import { rng } from "./text.ts";

export type Body = { r: number; side: number; up: number; down: number }; // how big a sculpture is, and how far it reaches each way
export type Spot = {
  at: V3;
  flat: [number, number]; // and where, when it's all on one plane
  r: number;
  box: [number, number] | null; // half its width and height, on the shelves
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// What each takes up, seen from the front: an ellipse half as wide as a, half as high as b, with room for its name; and
// how far its middle is above the sculpture's own.
type Room = { a: number; b: number; lift: number };
const roomOf = (d: Body): Room => ({ a: d.side + 0.15, b: (d.up + d.down) / 2 + 0.22, lift: (d.up - d.down) / 2 + 0.08 });
const across = (o: Room, ux: number, uy: number) => Math.hypot(o.a * ux, o.b * uy); // how far it reaches that way

export const ABOVE = 0.2; // how far from above the constellation is first seen (radians)

// It's set out flat, as it will be seen, where nothing may cover anything; then each is moved nearer or farther along the
// line it's seen along. So from where you first see it all of it shows, and it's deep as soon as you move.
export function constellation(list: Body[], between: number[][], core: number, wide: number, seed: number): Spot[] {
  const n = list.length;
  const r = rng(seed ^ 0x51a7);
  const start = r() * Math.PI * 2;
  // (what's packed round a middle takes the shape of the pull to it: an ellipse as wide for its height as the frame)
  const shape = Math.pow(Math.max(0.45, Math.min(2.2, wide)), 1.35);
  const s = Math.sqrt(shape);
  const rooms = list.map(roomOf);
  const out = Math.sqrt(rooms.reduce((sum, d) => sum + 1.9 * d.a * d.b, (core + 0.42) ** 2)); // (about how far out it goes)
  const eye = 1.12 * FOCAL * Math.max(out / s, (out * s) / Math.max(0.5, wide)); // (and how far off it's seen from)
  // how far back each stands: the big ones about level with the core
  const back = list.map((d, i) => (((i * 0.618 + r() * 0.3) % 1) * 2 - 1) * Math.min(eye * 0.17, 0.5 * Math.max(1, out / 3.2) * (2.3 - Math.min(1.8, d.r))));
  rooms.forEach((d, i) => {
    const k = Math.max(1, eye / (eye + back[i])); // (nearer: it looks bigger)
    d.a *= k;
    d.b *= k;
  });
  const X = new Float64Array(n);
  const Y = new Float64Array(n);
  let filled = (core + 0.42) ** 2;
  rooms.forEach((d, i) => {
    // the biggest first, close in; each after it a golden angle on, and as far out as those before it need
    const a = (n === 1 ? -0.35 : n === 2 ? 0.2 : start) + (n <= 3 ? (i * Math.PI * 2) / Math.max(2, n) : i * GOLDEN);
    const room = 1.9 * d.a * d.b;
    const away = Math.sqrt(filled + room / 2);
    filled += room;
    X[i] = Math.cos(a) * away * s;
    Y[i] = (Math.sin(a) * away) / s;
  });
  const steps = 460;
  for (let k = 0; k < steps; k++) {
    const cool = 1 - k / steps;
    for (let i = 0; i < n; i++) {
      // drawn to the middle, more so up and down on a wide frame
      X[i] -= (X[i] * 0.02 * cool) / shape;
      Y[i] -= Y[i] * 0.02 * cool * shape;
      for (let j = 0; j < i; j++) {
        const [dx, dy] = [X[i] - X[j], Y[i] - Y[j]];
        const d = Math.hypot(dx, dy) || 1e-3;
        const [ux, uy] = [dx / d, dy / d];
        const min = across(rooms[i], ux, uy) + across(rooms[j], ux, uy);
        const near = between[i]?.[j] ?? 0;
        // linked ones pull together; any two that would cover each other are pushed apart
        const pull = near > 0.04 && d > min ? -0.02 * Math.sqrt(near) * (d - min) * cool : 0;
        const push = d < min ? (min - d) * 0.5 : 0;
        const big = list[i].r / (list[i].r + list[j].r); // (the smaller one gives way)
        X[i] += ux * (push + pull) * (1 - big);
        Y[i] += uy * (push + pull) * (1 - big);
        X[j] -= ux * (push + pull) * big;
        Y[j] -= uy * (push + pull) * big;
      }
      const d = Math.hypot(X[i], Y[i]) || 1e-3;
      const min = core + 0.45 + across(rooms[i], X[i] / d, Y[i] / d);
      if (d < min) {
        X[i] *= min / d;
        Y[i] *= min / d;
      }
    }
  }
  const mid = (v: Float64Array, of: (d: Room) => number) => (Math.max(core, ...rooms.map((d, i) => v[i] + of(d))) + Math.min(-core, ...rooms.map((d, i) => v[i] - of(d)))) / 2;
  const [cx, cy] = [mid(X, (d) => d.a), mid(Y, (d) => d.b)]; // (it's looked at in its middle)
  const [sin, cos] = [Math.sin(ABOVE), Math.cos(ABOVE)];
  return list.map((d, i) => {
    const k = (eye + back[i]) / eye;
    const [x, y, z] = [cx + (X[i] - cx) * k, cy + (Y[i] - cy) * k, back[i]];
    return { at: [x, y * cos - z * sin - rooms[i].lift, y * sin + z * cos], flat: [X[i], Y[i] - rooms[i].lift], r: d.r, box: null };
  });
}

export type Tick = { x: number; text: string }; // a year (or a month) on the timeline
export type Timeline = { spots: Spot[]; axis: { y: number; from: number; to: number }; ticks: Tick[]; when: (date: number) => number };
const DAY = 86_400_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// dates: when each sculpture's papers were written, in order. It may stand over any of the time it was written in, and is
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
