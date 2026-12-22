// The names in a world: tiny mono capitals in a 1px white box, at the end of a 1px line from what they name. They never
// lie on each other: each frame the most important is set down first, on whichever side of its thing has room, and one
// with no room anywhere isn't shown. A tag keeps the side it's on while it can, and slides to another when it can't, if
// nothing's in the way (else it's there at once).
//
// namer: which names a view of the world has (far off, only the curves'; close to, their papers' too). tagger: where
// each goes, drawn. The live world and a still of it use the same two.
import { dayOf } from "../../lib/locus/map/dates.ts"; // (by their paths: the tests read this file as it is)
import { clamp, mix, smooth } from "../../lib/locus/map/space.ts";
import type { Arrangement } from "../../lib/locus/map/world.ts";
import type { Scene } from "../../lib/locus/scene.ts";
import { texToPlain } from "../../lib/tex/plain.ts";

export type Tag = {
  id: string;
  text: string;
  note?: string; // after the name, quieter: how many papers, a date
  x: number; // what it names (px)
  y: number;
  r: Reach; // and how far that reaches: each way the same, or sideways, up and down
  dots?: ArrayLike<number> | null; // some of what it's made of (x, y, x, y …, px): its name stands just clear of them, and the line ends on one
  rank: number; // the lowest is placed first
  look: "box" | "solid" | "bare" | "plain"; // white on black in a box; black on white; no line round it: grey, or white
  must?: boolean; // shown even where there's no room (what's pointed at)
  hang?: [w: number, h: number]; // what's written under its box (an equation): room is kept for it too, or it goes without
  under?: "always" | "first"; // it hangs below (a year); first: or stands above, where there's no room below (you)
  alpha?: number;
};
export type Box = [x0: number, y0: number, x1: number, y1: number];
type Reach = number | [side: number, up: number, down: number];
export type Round = { id: string; x: number; y: number; r: Reach; never?: boolean }; // something a name would rather not lie on (or never does)
const reachOf = (r: Reach): [number, number, number] => (typeof r === "number" ? [r, r, r] : r);

// which way it may stand from its thing: across and down (the first of them, all else being equal)
const WAYS: [number, number][] = [[0.62, -0.78], [-0.62, -0.78], [0.95, -0.3], [-0.95, -0.3], [0.9, 0.44], [-0.9, 0.44], [0.5, 0.86], [-0.5, 0.86]];
// how far what it's made of goes from its middle, each of those ways
function edgesOf(tag: Tag, dots: ArrayLike<number>): number[] {
  const out = WAYS.map(() => 0);
  for (let o = 0; o < dots.length; o += 2) {
    const [x, y] = [dots[o] - tag.x, dots[o + 1] - tag.y];
    const far = Math.sqrt(x * x + y * y) || 1;
    for (let k = 0; k < WAYS.length; k++) {
      const along = (x * WAYS[k][0] + y * WAYS[k][1]) / far;
      if (along > 0.82) out[k] = Math.max(out[k], far * smooth(0.82, 0.96, along));
    }
  }
  const [side, above, below] = reachOf(tag.r);
  return out.map((far, k) => {
    const [a, b] = WAYS[k];
    const reach = 1 / Math.hypot(a / Math.max(1, side), b / Math.max(1, b < 0 ? above : below));
    return clamp(far, reach * 0.3, reach * 1.1);
  });
}
// the one of them its line ends on, from there: the nearest on the way to its middle, without going back past the box
// (out: which way it left the box, 1: right). The one it was on is kept, unless another's clearly nearer. And how far that is
function endOf(tag: Tag, dots: ArrayLike<number>, [x, y]: [number, number], out: number, least: number, was?: number): [dot: number, far: number] {
  const [mx, my] = [tag.x - x, tag.y - y];
  const m = Math.sqrt(mx * mx + my * my) || 1;
  let [end, best] = [-1, Infinity];
  for (let o = 0; o < dots.length; o += 2) {
    const [dx, dy] = [dots[o] - x, dots[o + 1] - y];
    const far = Math.sqrt(dx * dx + dy * dy) || 1;
    const along = (dx * mx + dy * my) / (far * m);
    const cost = (far * (1.8 - along) + 3 * Math.max(0, -dx * out)) * (o === was ? 0.75 : 1);
    if (along > 0.2 && far > least && cost < best) [end, best] = [o, cost];
  }
  return [end, best];
}
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1)).trimEnd()}…` : s);
const overlap = (a: Box, b: Box, by = 3) => a[0] < b[2] + by && a[2] > b[0] - by && a[1] < b[3] + by && a[3] > b[1] - by;

export function tagger(face: string) {
  type Kept = { way: number; dx: number; dy: number; alpha: number; tag: Tag; text: string; note: string; wide: number; hang?: [number, number]; end?: { dot: number; dx: number; dy: number } }; // (end: of its line)
  const was = new Map<string, Kept>();
  const widths = new Map<string, number>();
  let shown = new Map<string, Box>();
  let hung = new Map<string, [number, number]>();
  return {
    all: () => [...shown], // every name showing, and all the room it takes
    hangOf: (id: string) => hung.get(id) ?? null, // where what hangs under a name goes (its corner), if there's room for it
    // pen: drawn in px. px: how tall the letters are. dt: seconds since the last time (Infinity: no easing). shy: a name
    // that could only lie across something else isn't shown (a small picture).
    draw(pen: CanvasRenderingContext2D, tags: Tag[], { w, h, px, dt, out = [], rounds = [], shy = false }: { w: number; h: number; px: number; dt: number; out?: Box[]; rounds?: Round[]; shy?: boolean }) {
      pen.font = `500 ${px}px ${face}, ui-monospace, monospace`;
      pen.textBaseline = "middle";
      if ("letterSpacing" in pen) pen.letterSpacing = `${(px * 0.05).toFixed(2)}px`;
      const wideOf = (s: string) => {
        const key = `${px}|${s}`;
        if (!widths.has(key)) {
          if (widths.size > 800) widths.clear();
          widths.set(key, pen.measureText(s).width);
        }
        return widths.get(key)!;
      };
      const [padX, tall] = [px * 0.62, px * 1.75];
      const taken: Box[] = [...out]; // where they're going, and where they are on the way
      const now = new Set<string>();
      const placed = new Set<string>();
      shown = new Map();
      hung = new Map();
      // what hangs under a name starts where it starts, or ends where it ends if it's on its thing's left; and it keeps to
      // the frame
      const hangAt = (tag: Tag, way: number, x: number, wide: number, across: number) => clamp(!tag.under && WAYS[way][0] < 0 ? x + wide - across : x, 4, Math.max(4, w - 4 - across));
      // all the room a name takes, set down there: its box and what hangs under it
      const roomOf = (tag: Tag, way: number, dx: number, dy: number, wide: number, hang?: [number, number]): Box => {
        const [x, y] = [tag.x + dx, tag.y + dy];
        if (!hang) return [x, y, x + wide, y + tall];
        const from = hangAt(tag, way, x, wide, hang[0]);
        return [Math.min(x, from), y, Math.max(x + wide, from + hang[0]), y + tall + 3 + hang[1]];
      };
      const near = (dt === Infinity ? 1 : 1 - Math.exp(-dt * 11)) || 0;
      for (const tag of [...tags].sort((a, b) => a.rank - b.rank)) {
        const unboxed = tag.look === "bare" || tag.look === "plain";
        let text = unboxed ? tag.text : tag.text.toUpperCase();
        let note = tag.note ? tag.note.toUpperCase() : "";
        const wideAs = () => wideOf(text) + (note ? wideOf(note) + px * 0.75 : 0) + padX * 2;
        // (wider than the frame: it goes without its note, and then without its end)
        if (wideAs() > w - 8) note = "";
        if (wideAs() > w - 8) text = cut(text, Math.floor((w - 8 - padX * 2) / wideOf("M")));
        const wide = wideAs();
        const had = was.get(tag.id);
        const [side, above, below] = reachOf(tag.r);
        const edges = tag.dots ? edgesOf(tag, tag.dots) : null;
        const off = (way: number): [number, number] => {
          if (tag.under) return [-wide / 2, way ? -above - px * 0.9 - tall : below + px * 0.9];
          const [a, b] = WAYS[way];
          // from its edge, out along the way, then level to the box
          const [ex, ey] = edges ? [a * (edges[way] + px * 1.5), b * (edges[way] + px * 1.5)] : [a * (side * 0.92 + px * 1.5), b * ((b < 0 ? above : below) * 0.92 + px * 1.5)];
          return [a > 0 ? ex + px * 0.9 : ex - px * 0.9 - wide, ey - tall / 2];
        };
        // (one that runs out of the frame is moved back in: over its own curve, if it's not by much; as far as it takes,
        // if it must show)
        const held = (k: number, hang?: [number, number]): [number, number] => {
          const [dx, dy] = off(k);
          if (!tag.must && (!tag.dots || tag.under)) return [dx, dy];
          const b = roomOf(tag, k, dx, dy, wide, hang);
          const [across, down] = [clamp(b[0], 4, Math.max(4, w - 4 - (b[2] - b[0]))) - b[0], clamp(b[1], 4, Math.max(4, h - 4 - (b[3] - b[1]))) - b[1]];
          return tag.must || (!down && Math.abs(across) < wide * 0.7) ? [dx + across, dy + down] : [dx, dy];
        };
        const inside = (b: Box) => b[0] >= 4 && b[1] >= 4 && b[2] <= w - 4 && b[3] <= h - 4;
        // of the sides with room, the one where it covers least of anything; the one it's on, unless another is clearly
        // better (and one that must show takes the best there is, room or not)
        const best = (hang?: [number, number]) => {
          let [way, least, over, hidden] = [-1, Infinity, 0, 0]; // (over: how much of it lies on other things; hidden: how much of its own)
          for (let k = 0; k < (tag.under ? (tag.under === "first" ? 2 : 1) : WAYS.length); k++) {
            const [from, at] = [off(k), held(k, hang)];
            const b = roomOf(tag, k, at[0], at[1], wide, hang);
            const room = inside(b) && !taken.some((t) => overlap(b, t));
            if (!room && !tag.must) continue;
            let cost = k * 0.06 - (had && had.alpha > 0.05 && had.way === k ? 0.7 : 0) + (room ? 0 : 6) + (Math.abs(at[0] - from[0]) + Math.abs(at[1] - from[1])) / 60;
            let hides = 0;
            if (tag.dots && !tag.under) {
              // (the shorter its line, and the less of its own thing it hides, the better)
              const out = WAYS[k][0] > 0 ? -1 : 1;
              const [end, far] = endOf(tag, tag.dots, [tag.x + at[0] + (out > 0 ? wide : 0) + out * px * 0.9, tag.y + at[1] + tall / 2], out, px);
              for (let o = 0; o < tag.dots.length; o += 2) if (tag.dots[o] > b[0] && tag.dots[o] < b[2] && tag.dots[o + 1] > b[1] && tag.dots[o + 1] < b[3]) hides++;
              cost += (end < 0 ? 0.6 : Math.min(0.6, far / 240)) + Math.min(1, hides * 0.28);
            }
            let on = 0;
            for (const o of rounds) {
              if (o.id === tag.id && tag.dots) continue;
              const [rx, up, down] = reachOf(o.r);
              if (o.never && o.id !== tag.id && b[0] < o.x + rx && b[2] > o.x - rx && b[1] < o.y + down && b[3] > o.y - up) cost += tag.must ? 2 : Infinity;
              for (let j = 0; j <= 4; j++) {
                const [px_, py_] = [mix(b[0], b[2], j / 4), (b[1] + b[3]) / 2];
                if (((px_ - o.x) / rx) ** 2 + ((py_ - o.y) / (py_ < o.y ? up : down)) ** 2 >= 1) continue;
                cost += o.id === tag.id ? 0.12 : 0.24;
                if (o.id !== tag.id) on++;
              }
            }
            if (shy && !tag.under && !tag.must && on > (had && had.alpha > 0.5 ? 2 : 1)) continue; // (a little more is let pass once it's shown, so it doesn't come and go)
            if (cost < least) [way, least, over, hidden] = [k, cost, on, hides];
          }
          return { way, least, over, hidden, hang };
        };
        // (what hangs under it comes too where there's room for both, clear of everything else and of its own thing)
        const both = tag.hang ? best(tag.hang) : null;
        const { way, hang } = both && both.way >= 0 && both.least < 6 && both.over <= (had?.hang ? 2 : 0) && both.hidden <= (had?.hang ? 3 : 1) ? both : best();
        const seen = way >= 0;
        const [dx, dy] = seen ? held(way, hang) : had ? [had.dx, had.dy] : [0, 0];
        if (!seen && !had) continue;
        const it: Kept = had ?? { way, dx, dy, alpha: 0, tag, text, note, wide };
        const jump = !had || had.alpha < 0.05;
        it.way = seen ? way : it.way;
        it.dx = jump ? dx : it.dx + (dx - it.dx) * near;
        it.dy = jump ? dy : it.dy + (dy - it.dy) * near;
        it.alpha += ((seen ? (tag.alpha ?? 1) : 0) - it.alpha) * near;
        Object.assign(it, { tag, text, note, wide, hang: seen ? hang : undefined });
        was.set(tag.id, it);
        now.add(tag.id);
        if (!seen) continue;
        if (taken.some((t) => overlap(roomOf(tag, way, it.dx, it.dy, wide, hang), t, 2))) [it.dx, it.dy] = [dx, dy];
        taken.push(roomOf(tag, way, dx, dy, wide, hang), roomOf(tag, way, it.dx, it.dy, wide, hang));
        placed.add(tag.id);
      }
      for (const [id, it] of was) {
        if (!now.has(id)) it.alpha -= it.alpha * near;
        // (one on its way out makes room at once for one that's come where it was, or another going the same way)
        if (!placed.has(id)) {
          it.hang = undefined;
          const b = roomOf(it.tag, it.way, it.dx, it.dy, it.wide);
          if (taken.some((t) => overlap(b, t, 2))) it.alpha = 0;
          else taken.push(b);
        }
        if (it.alpha < 0.02) {
          if (!now.has(id)) was.delete(id);
          continue;
        }
        const { tag, text, note, wide } = it;
        const [x, y] = [Math.round(tag.x + it.dx) + 0.5, Math.round(tag.y + it.dy) + 0.5];
        const [bw, bh] = [Math.round(wide), Math.round(tall)];
        if (it.alpha > 0.5) {
          shown.set(id, roomOf(tag, it.way, x - tag.x, y - tag.y, bw, it.hang));
          if (it.hang) hung.set(id, [hangAt(tag, it.way, x, bw, it.hang[0]), y + bh + 3]);
        }
        pen.globalAlpha = it.alpha;
        if (!tag.under) {
          // its line: from its thing's edge, out, and level into the box
          const right = it.dx + wide / 2 > 0;
          const over = tag.x > x && tag.x < x + bw; // (moved back into the frame, it may lie right above or below its thing: straight down to it)
          const [ex, ey] = over ? [tag.x, it.dy < 0 ? y + bh : y] : [right ? x : x + bw, y + bh / 2];
          const kx = over ? ex : ex + (right ? -px * 0.9 : px * 0.9);
          const [dot] = tag.dots ? endOf(tag, tag.dots, [kx, ey], over ? 0 : right ? -1 : 1, px, it.end?.dot) : [-1];
          let to: [number, number];
          if (dot >= 0) {
            const [dx, dy] = [tag.dots![dot] - tag.x, tag.dots![dot + 1] - tag.y];
            const { end } = it;
            it.end = end ? { dot, dx: mix(end.dx, dx, near), dy: mix(end.dy, dy, near) } : { dot, dx, dy };
            to = [it.end.dx, it.end.dy];
          } else {
            // (it stops well inside a small thing: a paper)
            const l = Math.hypot(kx - tag.x, ey - tag.y) || 1;
            const [side, above, below] = reachOf(tag.r);
            const from = Math.min(l, 0.6 / Math.max(1e-3, Math.hypot((kx - tag.x) / l / Math.max(1, side), (ey - tag.y) / l / Math.max(1, ey < tag.y ? above : below))));
            to = [((kx - tag.x) / l) * from, ((ey - tag.y) / l) * from];
          }
          pen.strokeStyle = tag.look === "bare" ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.75)";
          pen.lineWidth = Math.max(1, px / 11);
          pen.beginPath();
          pen.moveTo(tag.x + to[0], tag.y + to[1]);
          pen.lineTo(kx, ey);
          pen.lineTo(ex, ey);
          pen.stroke();
        }
        pen.fillStyle = tag.look === "solid" ? "#fff" : "rgba(0,0,0,0.82)";
        pen.fillRect(x, y, bw, bh);
        if (tag.look === "box" || tag.look === "solid") {
          pen.strokeStyle = "#fff";
          pen.lineWidth = Math.max(1, px / 11);
          pen.strokeRect(x, y, bw, bh);
        }
        const ink = tag.look === "solid" ? "0,0,0" : "255,255,255";
        pen.fillStyle = `rgba(${ink},${tag.look === "bare" ? 0.72 : 1})`;
        pen.fillText(text, x + padX, y + bh / 2 + px * 0.06);
        if (note) {
          pen.fillStyle = `rgba(${ink},0.62)`;
          pen.fillText(note, x + padX + wideOf(text) + px * 0.75, y + bh / 2 + px * 0.06);
        }
      }
      pen.globalAlpha = 1;
    },
  };
}

export type Naming = {
  w: number; // the frame, in px, and the pixels to a pixel
  h: number;
  dpr: number;
  px: number; // how tall the letters are
  to: Arrangement;
  go: number; // how far along it is to it
  shown?: number; // how much the names show, 0 … 1
  few?: boolean; // a small frame: fewer papers named
  lit?: number; // the subject pointed at (−1: none)
  thing?: number; // the paper pointed at
  open?: number; // the paper whose card is open
  labels?: boolean; // every subject named, and close to, its papers; without it only what's pointed at is
  fresh?: Map<number, string>; // subjects that have grown since last time, and what's said of each
  hang?: Map<number, [w: number, h: number]>; // what's written under a subject's name (its equation), as big as that is
};
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function namer(scene: Scene, name: string, face: string) {
  const { world } = scene;
  const { subjects, things } = world;
  const counted = subjects.map((s) => (s.papers ? String(s.papers) : s.drafts ? plural(s.drafts, "draft") : plural(s.ideas, "idea")));
  const inFull = subjects.map((s) => (s.papers ? plural(s.papers, "paper") : s.drafts ? plural(s.drafts, "draft") : plural(s.ideas, "idea")));
  const titles = things.map((t) => cut(texToPlain(t.title || "untitled").replace(/\s+/g, " "), 46));
  const days = things.map((t) => (t.kind === "draft" ? "draft" : dayOf(t.date)));
  const inView = (s: { z: number }) => s.z > 0.3;

  const reading = subjects.map(() => false); // the ones whose papers are named
  // how far a curve reaches in the picture, each way
  const reach = (i: number, r: number): Reach => subjects[i].reach.map((k) => k * r) as [number, number, number];
  return {
    // what the names keep off, where they can: you, and the curves
    rounds({ dpr, to }: Naming): Round[] {
      if (to === "shelves") return [];
      const you = scene.core();
      return [{ id: "you", x: you.x / dpr, y: you.y / dpr, r: you.px / dpr, never: true }, ...subjects.map((_, i) => ({ s: scene.subject(i), i })).filter(({ s }) => inView(s)).map(({ s, i }) => ({ id: `s${i}`, x: s.x / dpr, y: s.y / dpr, r: reach(i, s.px / dpr) }))];
    },
    tags({ w, h, dpr, px, to, go, shown = 1, few = false, labels = false, lit = -1, thing = -1, open = -1, fresh, hang }: Naming): Tag[] {
      const tags: Tag[] = [];
      const you = scene.core();
      if (inView(you) && you.px / dpr > 3 && shown > 0.02) tags.push({ id: "you", text: name, x: you.x / dpr, y: you.y / dpr, r: (you.px / dpr) * 1.15, rank: 0.5, look: "plain", under: "first", alpha: shown });
      subjects.forEach((of, i) => {
        const s = scene.subject(i);
        if (!inView(s) || !scene.made(i) || (to === "shelves" && go > 0.7)) return;
        const [x, y, r] = [s.x / dpr, s.y / dpr, s.px / dpr];
        const [isLit, isNew] = [lit === i, !!fresh?.has(i)];
        reading[i] = false;
        if (!labels && !isLit && !isNew) return;
        if (r < (few && i > 9 ? 40 : 7) && !isLit && !isNew) return;
        const near = r / Math.min(h, w * 1.2); // (how much of the frame it fills)
        tags.push({ id: `s${i}`, text: isNew ? fresh!.get(i)! : of.name, note: isNew ? undefined : isLit ? inFull[i] : counted[i], x, y, r: reach(i, Math.min(r, Math.max(w, h) * 0.4)), dots: scene.marks(i, 1 / dpr), rank: isLit ? 0 : 1 + i * 0.01 + (r < 40 ? 1 : 0), look: isNew || isLit ? "solid" : "box", must: isLit || (isNew && fresh!.size < 4), hang: r > 84 || isLit ? hang?.get(i) : undefined, alpha: shown });
        // close to: its papers' names (below)
        reading[i] = labels && go === 1 && (near > (reading[i] ? 0.37 : 0.4) || (r * 1.77) / Math.sqrt(Math.max(1, of.papers + of.drafts)) > (reading[i] ? 300 : 340));
      });
      // the years, along the line
      if (to === "timeline" && go > 0.6)
        world.ticks.forEach((tick, k) => {
          const p = scene.place([tick.x, world.axis.y, 0]);
          if (inView(p)) tags.push({ id: `y${k}`, text: tick.text, x: p.x / dpr, y: p.y / dpr, r: 0, rank: 0.8, look: "solid", under: "always", alpha: shown });
        });
      // the papers: of whatever you're near enough to, and the one you point at
      const read: { i: number; x: number; y: number; r: number; z: number }[] = [];
      const shelved = to === "shelves";
      things.forEach((t, i) => {
        const must = i === thing || i === open;
        if (!must && (t.kind === "idea" || go < 1 || (!shelved && !reading[t.subject]))) return;
        const p = scene.thing(i);
        const [x, y] = [p.x / dpr, p.y / dpr];
        if (!inView(p) || x < 0 || y < 0 || x > w || y > h) return;
        // (in a small frame its card says the rest)
        if (must) tags.push({ id: `t${i}`, text: few ? cut(titles[i], 24) : titles[i], note: few ? undefined : days[i], x, y, r: Math.max(4, p.px / dpr), rank: 0.1, look: "solid", must: true });
        else if (shelved && labels) {
          // (in its box, under its own dot, as much of it as its place there is wide)
          const letters = Math.floor((p.room / dpr - 6) / (px * 0.66));
          if (letters >= 12) tags.push({ id: `t${i}`, text: cut(titles[i], letters), x, y, r: p.px / dpr, rank: 3, look: "bare", under: "always", alpha: shown });
        }
        else if (!shelved) read.push({ i, x, y, r: p.px / dpr, z: p.z });
      });
      read.sort((a, b) => a.z - b.z);
      for (const p of read.slice(0, few ? 5 : 14)) tags.push({ id: `t${p.i}`, text: titles[p.i], x: p.x, y: p.y, r: Math.max(3, p.r), rank: 3 + p.z * 0.1, look: "box", alpha: shown });
      return tags;
    },
    // the shelves: a 1px box round each subject's points, its name in the corner
    wall(pen: CanvasRenderingContext2D, { dpr, px, to, go, shown = 1, lit = -1 }: Naming) {
      if (to !== "shelves" || go <= 0.7) return;
      pen.save();
      pen.globalAlpha = ((go - 0.7) / 0.3) * shown;
      pen.font = `500 ${px}px ${face}, ui-monospace, monospace`;
      pen.textBaseline = "middle";
      subjects.forEach((of, i) => {
        const box = of.spots.shelves.box;
        const s = scene.subject(i);
        if (!box || !inView(s)) return;
        const unit = scene.place(s.at).px / dpr;
        const [x, y, w, h] = [s.x / dpr - box[0] * unit, s.y / dpr - box[1] * unit, box[0] * 2 * unit, box[1] * 2 * unit].map(Math.round);
        pen.strokeStyle = lit === i ? "#fff" : "rgba(255,255,255,0.42)";
        pen.lineWidth = Math.max(1, px / 11);
        pen.strokeRect(x + 0.5, y + 0.5, w, h);
        const room = Math.floor((w - 14) / (px * 0.62));
        if (room < 3 || h < px * 1.8) return;
        const text = of.name.length > room ? cut(of.name, room) : of.name.length + counted[i].length + 2 <= room ? `${of.name}  ${counted[i]}` : of.name;
        pen.fillStyle = lit === i ? "#fff" : "rgba(0,0,0,0.8)";
        pen.fillRect(x + 1, y + 1, pen.measureText(text).width + px, px * 1.8);
        pen.fillStyle = lit === i ? "#000" : "rgba(255,255,255,0.92)";
        pen.fillText(text, x + 1 + px * 0.5, y + 1 + px * 0.94);
      });
      pen.restore();
    },
  };
}
