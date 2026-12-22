// The names in a world: tiny mono capitals in a 1px white box, at the end of a 1px line from what they name. They never
// lie on each other: each frame the most important is set down first, on whichever side of its thing has room, and one
// with no room anywhere isn't shown. A tag keeps the side it's on while it can, and slides when it can't.
//
// namer: which names a view of the world has (far off, only the sculptures'; close to, their papers' too). tagger: where
// each goes, drawn. The live world and a still of it use the same two.
import { dayOf } from "@/lib/locus/map/dates";
import { clamp, mix } from "@/lib/locus/map/sculpt";
import type { Arrangement } from "@/lib/locus/map/world";
import type { Scene } from "@/lib/locus/scene";
import { texToPlain } from "@/lib/tex/plain";

export type Tag = {
  id: string;
  text: string;
  note?: string; // after the name, quieter: how many papers, a date
  x: number; // what it names (px)
  y: number;
  r: Reach; // and how far that reaches: each way the same, or sideways, up and down
  rank: number; // the lowest is placed first
  look: "box" | "solid" | "bare"; // white on black in a box; black on white; grey on black, no line round it
  must?: boolean; // shown even where there's no room (what's pointed at)
  under?: boolean; // it hangs below (you, a year)
  alpha?: number;
};
export type Box = [x0: number, y0: number, x1: number, y1: number];
type Reach = number | [side: number, up: number, down: number];
export type Round = { id: string; x: number; y: number; r: Reach; never?: boolean }; // something a name would rather not lie on (or never does)
const reachOf = (r: Reach): [number, number, number] => (typeof r === "number" ? [r, r, r] : r);

// which way it may stand from its thing: across and down (the first of them, all else being equal)
const WAYS: [number, number][] = [[0.62, -0.78], [-0.62, -0.78], [0.95, -0.3], [-0.95, -0.3], [0.9, 0.44], [-0.9, 0.44], [0.5, 0.86], [-0.5, 0.86]];
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1)).trimEnd()}…` : s);
const overlap = (a: Box, b: Box, by = 3) => a[0] < b[2] + by && a[2] > b[0] - by && a[1] < b[3] + by && a[3] > b[1] - by;

export function tagger(face: string) {
  const was = new Map<string, { way: number; dx: number; dy: number; alpha: number; tag: Tag; text: string; note: string; wide: number }>();
  const widths = new Map<string, number>();
  let shown = new Map<string, Box>();
  return {
    boxOf: (id: string) => shown.get(id) ?? null,
    // pen: drawn in px. px: how tall the letters are. dt: seconds since the last time (Infinity: no easing).
    draw(pen: CanvasRenderingContext2D, tags: Tag[], { w, h, px, dt, out = [], rounds = [] }: { w: number; h: number; px: number; dt: number; out?: Box[]; rounds?: Round[] }) {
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
      const taken: Box[] = [...out];
      const now = new Set<string>();
      shown = new Map();
      const near = (dt === Infinity ? 1 : 1 - Math.exp(-dt * 11)) || 0;
      for (const tag of [...tags].sort((a, b) => a.rank - b.rank)) {
        let text = tag.look === "bare" ? tag.text : tag.text.toUpperCase();
        let note = tag.note ? tag.note.toUpperCase() : "";
        const wideAs = () => wideOf(text) + (note ? wideOf(note) + px * 0.75 : 0) + padX * 2;
        // (wider than the frame: it goes without its note, and then without its end)
        if (wideAs() > w - 8) note = "";
        if (wideAs() > w - 8) text = cut(text, Math.floor((w - 8 - padX * 2) / wideOf("M")));
        const wide = wideAs();
        const had = was.get(tag.id);
        const [side, above, below] = reachOf(tag.r);
        const off = (way: number): [number, number] => {
          if (tag.under) return [-wide / 2, below + px * 0.9];
          const [a, b] = WAYS[way];
          // from its edge, out along the way, then level to the box
          const [ex, ey] = [a * (side * 0.92 + px * 1.5), b * ((b < 0 ? above : below) * 0.92 + px * 1.5)];
          return [a > 0 ? ex + px * 0.9 : ex - px * 0.9 - wide, ey - tall / 2];
        };
        const boxAt = ([dx, dy]: [number, number]): Box => [tag.x + dx, tag.y + dy, tag.x + dx + wide, tag.y + dy + tall];
        const free = (b: Box) => b[0] > 4 && b[1] > 4 && b[2] < w - 4 && b[3] < h - 4 && !taken.some((t) => overlap(b, t));
        // of the sides with room, the one where it covers least of anything; the one it's on, unless another is clearly better
        let way = -1;
        let least = Infinity;
        for (let k = 0; k < (tag.under ? 1 : WAYS.length); k++) {
          const b = boxAt(off(k));
          if (!free(b)) continue;
          let cost = k * 0.06 - (had && had.alpha > 0.05 && had.way === k ? 0.5 : 0);
          for (const o of rounds) {
            const [rx, up, down] = reachOf(o.r);
            if (o.never && o.id !== tag.id && b[0] < o.x + rx && b[2] > o.x - rx && b[1] < o.y + down && b[3] > o.y - up) cost = Infinity;
            for (let j = 0; j <= 4; j++) {
              const [px_, py_] = [mix(b[0], b[2], j / 4), (b[1] + b[3]) / 2];
              if (((px_ - o.x) / rx) ** 2 + ((py_ - o.y) / (py_ < o.y ? up : down)) ** 2 < 1) cost += o.id === tag.id ? 0.12 : 0.24;
            }
          }
          if (cost < least) [way, least] = [k, cost];
        }
        // (one that must show has no side with room: the side it runs out of the frame on least, moved back into it)
        if (way < 0 && tag.must)
          for (let k = 0; k < WAYS.length; k++) {
            const b = boxAt(off(k));
            const by = Math.max(0, 4 - b[0], b[2] - w + 4) + Math.max(0, 4 - b[1], b[3] - h + 4) + (had?.way === k ? -8 : 0);
            if (by < least) [way, least] = [k, by];
          }
        const seen = way >= 0;
        let [dx, dy] = seen ? off(way) : had ? [had.dx, had.dy] : [0, 0];
        if (tag.must) [dx, dy] = [clamp(dx, 4 - tag.x, w - 4 - wide - tag.x), clamp(dy, 4 - tag.y, h - 4 - tall - tag.y)];
        if (!seen && !had) continue;
        const it = had ?? { way, dx, dy, alpha: 0, tag, text, note, wide };
        const jump = !had || had.alpha < 0.05;
        it.way = seen ? way : it.way;
        it.dx = jump ? dx : it.dx + (dx - it.dx) * near;
        it.dy = jump ? dy : it.dy + (dy - it.dy) * near;
        it.alpha += ((seen ? (tag.alpha ?? 1) : 0) - it.alpha) * near;
        Object.assign(it, { tag, text, note, wide });
        was.set(tag.id, it);
        now.add(tag.id);
        if (seen) taken.push(boxAt([dx, dy]));
      }
      for (const [id, it] of was) {
        if (!now.has(id)) it.alpha -= it.alpha * near;
        if (it.alpha < 0.02) {
          if (!now.has(id)) was.delete(id);
          continue;
        }
        const { tag, text, note, wide } = it;
        const [x, y] = [Math.round(tag.x + it.dx) + 0.5, Math.round(tag.y + it.dy) + 0.5];
        const [bw, bh] = [Math.round(wide), Math.round(tall)];
        if (it.alpha > 0.5) shown.set(id, [x, y, x + bw, y + bh]);
        pen.globalAlpha = it.alpha;
        if (!tag.under) {
          // its line: from its thing's edge, out, and level into the box
          const right = it.dx + wide / 2 > 0;
          const over = tag.x > x && tag.x < x + bw; // (moved back into the frame, it may lie right above or below its thing: straight down to it)
          const [ex, ey] = over ? [tag.x, it.dy < 0 ? y + bh : y] : [right ? x : x + bw, y + bh / 2];
          const kx = over ? ex : ex + (right ? -px * 0.9 : px * 0.9);
          const l = Math.hypot(kx - tag.x, ey - tag.y) || 1;
          const [side, above, below] = reachOf(tag.r);
          // (it stops well inside a small thing, whose edge isn't where its reach is; a big one's it only just crosses)
          const into = mix(0.6, 0.9, clamp((side - 60) / 160));
          const from = Math.min(l, into / Math.max(1e-3, Math.hypot((kx - tag.x) / l / Math.max(1, side), (ey - tag.y) / l / Math.max(1, ey < tag.y ? above : below))));
          pen.strokeStyle = tag.look === "bare" ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.75)";
          pen.lineWidth = Math.max(1, px / 11);
          pen.beginPath();
          pen.moveTo(tag.x + ((kx - tag.x) / l) * from, tag.y + ((ey - tag.y) / l) * from);
          pen.lineTo(kx, ey);
          pen.lineTo(ex, ey);
          pen.stroke();
        }
        pen.fillStyle = tag.look === "solid" ? "#fff" : "rgba(0,0,0,0.82)";
        pen.fillRect(x, y, bw, bh);
        if (tag.look !== "bare") {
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
  fresh?: Set<number>; // subjects that weren't there last time: said to be new
};
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function namer(scene: Scene, name: string, face: string) {
  const { world } = scene;
  const { subjects, things } = world;
  const counted = subjects.map((s) => (s.papers ? String(s.papers) : s.drafts ? plural(s.drafts, "draft") : plural(s.ideas, "idea")));
  const titles = things.map((t) => cut(texToPlain(t.title || "untitled").replace(/\s+/g, " "), 46));
  const days = things.map((t) => (t.kind === "draft" ? "draft" : dayOf(t.date)));
  const inView = (s: { z: number }) => s.z > 0.3;

  const reading = subjects.map(() => false); // the ones whose papers are named
  // how far a sculpture reaches in the picture, each way
  const reach = (i: number, r: number): Reach => subjects[i].reach.map((k) => k * r) as [number, number, number];
  return {
    // what the names keep off, where they can: you, and the sculptures
    rounds({ dpr, to }: Naming): Round[] {
      if (to === "shelves") return [];
      const you = scene.core();
      return [{ id: "you", x: you.x / dpr, y: you.y / dpr, r: you.px / dpr, never: true }, ...subjects.map((_, i) => ({ s: scene.subject(i), i })).filter(({ s }) => inView(s)).map(({ s, i }) => ({ id: `s${i}`, x: s.x / dpr, y: s.y / dpr, r: reach(i, s.px / dpr) }))];
    },
    tags({ w, h, dpr, px, to, go, shown = 1, few = false, lit = -1, thing = -1, open = -1, fresh }: Naming): Tag[] {
      const tags: Tag[] = [];
      const you = scene.core();
      if (inView(you) && you.px / dpr > 3 && shown > 0.02) tags.push({ id: "you", text: name, x: you.x / dpr, y: you.y / dpr, r: (you.px / dpr) * 1.15, rank: 0.5, look: "solid", under: true, alpha: shown });
      subjects.forEach((of, i) => {
        const s = scene.subject(i);
        if (!inView(s) || !scene.made(i) || (to === "shelves" && go > 0.7)) return;
        const [x, y, r] = [s.x / dpr, s.y / dpr, s.px / dpr];
        const [isLit, isNew] = [lit === i, !!fresh?.has(i)];
        if (r < (few && i > 9 ? 40 : 7) && !isLit && !isNew) return;
        const near = r / Math.min(h, w * 1.2); // (how much of the frame it fills)
        tags.push({ id: `s${i}`, text: isNew ? `% new: ${of.name}` : of.name, note: isNew ? undefined : counted[i], x, y, r: reach(i, Math.min(r, Math.max(w, h) * 0.4)), rank: isLit ? 0 : 1 + i * 0.01 + (r < 40 ? 1 : 0), look: isNew || isLit ? "solid" : "box", must: isLit || isNew, alpha: shown });
        // close to: its papers' names (below), and what's in it, at the ends of its nerves
        reading[i] = go === 1 && (near > (reading[i] ? 0.37 : 0.4) || (r * 1.77) / Math.sqrt(Math.max(1, of.papers + of.drafts)) > (reading[i] ? 300 : 340));
        if (near > 0.46 && go === 1) scene.tips(i).forEach((tip, k) => inView(tip) && tags.push({ id: `p${i}.${k}`, text: of.parts[k], x: tip.x / dpr, y: tip.y / dpr, r: 2, rank: 6 + k * 0.01, look: "bare" }));
      });
      // the years, along the line
      if (to === "timeline" && go > 0.6)
        world.ticks.forEach((tick, k) => {
          const p = scene.place([tick.x, world.axis.y, 0]);
          if (inView(p)) tags.push({ id: `y${k}`, text: tick.text, x: p.x / dpr, y: p.y / dpr, r: 0, rank: 0.8, look: "solid", under: true, alpha: shown });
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
        if (must) tags.push({ id: `t${i}`, text: titles[i], note: days[i], x, y, r: Math.max(4, p.px / dpr), rank: 0.1, look: "solid", must: true });
        else if (shelved) {
          // (in its box, under its own light, as much of it as its place there is wide)
          const letters = Math.floor((p.room / dpr - 6) / (px * 0.66));
          if (letters >= 12) tags.push({ id: `t${i}`, text: cut(titles[i], letters), x, y, r: p.px / dpr, rank: 3, look: "bare", under: true, alpha: shown });
        }
        else read.push({ i, x, y, r: p.px / dpr, z: p.z });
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
