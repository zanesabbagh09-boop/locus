// The whole map: each topic an island (its field's diagram) in one 3D space, set out by a seeded force layout so
// topics that are strongly linked sit closer, the bigger ones bigger and brighter. Each paper one bright point in the
// topic it's most about, with faint 1px threads to the other topics it touches; each idea a smaller point by the paper
// it builds on; each draft (own map only) a small ring. Colors are field colors only: a point keeps its field and a
// tone toward white, and the page colors it (someone's own field colors win).
import { FORM, THREAD, type Entity, type Kind, type LocusModel, type V3 } from "../model.ts";
import { diagramOf, fieldOf, FIELD_NAMES, type Diagram, type FieldName } from "./classify.ts";
import { draw, type P3, type Pt } from "./diagrams.ts";
import { plotOf, type Plot } from "./equation.ts";
import type { Source } from "./sources.ts";
import { hashOf, rng } from "./text.ts";
import type { TopicGraph } from "./topics.ts";
import type { Doc } from "./topics.ts";

export type MapTopic = {
  index: number;
  name: string;
  field: FieldName;
  diagram: Diagram;
  concepts: string[]; // its strongest, first
  papers: number; // papers mostly in it
  ideas: number;
  drafts: number;
  weight: number;
  at: V3; // its middle
  r: number; // how far it reaches
  tex: string | null; // a math topic: the equation it plots
};
export type MapThing = { id: string; source: number; kind: "paper" | "idea" | "draft"; topic: number; at: V3; group: number; title: string; date: number; href: string | null };
export type MapSpot = { group: number; at: V3; r: number; text: string; href?: string | null };
export type MapResult = {
  model: LocusModel;
  fieldOf: Int8Array; // per point: its field (index into FIELD_NAMES)
  tone: Float32Array; // per point: 0 its field's color … 1 white
  topics: MapTopic[];
  things: MapThing[];
  spots: MapSpot[];
  home: { target: V3; dist: number; pitch: number; yaw: number; wide: number };
  bounds: { r: number; y: [number, number]; dist: [number, number] };
  counts: { topics: number; papers: number; ideas: number; drafts: number };
};

const TOPIC_GROUP = 0; // a topic's points: group = its index
export const THING_GROUP = 1000; // a paper's, idea's or draft's: 1000 + its index among things
const MOST_NODES = 18; // concepts drawn as nodes in a diagram (the rest are in its mass)

const short = (s: string, most: number) => (s.length > most ? `${s.slice(0, most - 1)}…` : s);
export const dayOf = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).toLowerCase();

export function buildMapModel(graph: TopicGraph, docs: Doc[], sources: Source[], { phone = false, seed = 1 }: { phone?: boolean; seed?: number } = {}): MapResult {
  const random = rng(seed ^ 0x51ed27);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, random()))) * Math.cos(2 * Math.PI * random());
  const T = graph.topics.length;
  const tags = sources.map((s) => s.field);
  const most = Math.max(1e-9, ...graph.topics.map((t) => t.weight));

  // ---- each topic: its field, its diagram, its plot ----
  const equationsOf = (ti: number) => {
    // its equations: from the sections of its documents where its concepts are, in reading order
    const out: string[] = [];
    for (const d of graph.topics[ti].docs) for (const e of docs[d.doc].read.equations) out.push(e.tex);
    return out;
  };
  const topics: MapTopic[] = graph.topics.map((t) => {
    const list = t.concepts.map((i) => graph.concepts[i]);
    const field = fieldOf(t, graph.concepts, tags);
    let plot: Plot | null = null;
    if (field === "Mathematics") for (const tex of equationsOf(t.index)) if ((plot = plotOf(tex))) break;
    const diagram = diagramOf(field, list, !!plot);
    // what's written in it: each paper, idea or draft that's mostly in it, or a fair part (a fifth or more)
    const inIt = (kind: string) => sources.filter((s, di) => s.kind === kind && graph.docTopics[di].some((d, k) => d.topic === t.index && (k === 0 || d.share >= 0.2))).length;
    const [papers, ideas, drafts] = [inIt("paper"), inIt("idea"), inIt("draft")];
    const r = 0.75 + 0.95 * Math.sqrt(t.weight / most);
    return { index: t.index, name: t.name, field, diagram: diagram === "plot" && !plot ? "lattice" : diagram, concepts: list.slice(0, 8).map((c) => c.term), papers, ideas, drafts, weight: t.weight, at: [0, 0, 0], r, tex: diagram === "plot" && plot ? plot.tex : null, plot } as MapTopic & { plot: Plot | null };
  });

  // ---- where the islands go: a seeded force layout, linked topics closer ----
  const pos: P3[] = topics.map((t, i) => {
    const y = T === 1 ? 0 : 1 - (2 * (i + 0.5)) / T;
    const rr = Math.sqrt(1 - y * y);
    const th = i * 2.39996 + random() * 0.3;
    const R = 1.4 + T * 0.55;
    return [Math.cos(th) * rr * R, Math.sin(th) * rr * R * 0.7, y * R * 0.3];
  });
  const linkMax = Math.max(1e-9, ...graph.between.flat());
  for (let it = 0; it < 400 && T > 1; it++) {
    const f: P3[] = pos.map(() => [0, 0, 0]);
    for (let i = 0; i < T; i++)
      for (let j = i + 1; j < T; j++) {
        const d: P3 = [pos[i][0] - pos[j][0], pos[i][1] - pos[j][1], pos[i][2] - pos[j][2]];
        const dist = Math.max(0.05, Math.hypot(d[0], d[1], d[2]));
        const room = 1.45 * (topics[i].r + topics[j].r) + 0.7; // (a diagram reaches about 1.4 of its r, with its dust)
        const push = dist < room ? (room - dist) * 0.5 : 0.2 / (dist * dist);
        const pull = (graph.between[i]?.[j] ?? 0) / linkMax;
        const k = push / dist - (pull * 0.05 * Math.max(0, dist - room)) / dist;
        for (let c = 0; c < 3; c++) {
          f[i][c] += d[c] * k;
          f[j][c] -= d[c] * k;
        }
      }
    for (let i = 0; i < T; i++) {
      // a gentle pull to the middle, and shallow in depth (it's seen from the front, and read across, like a map)
      f[i][0] -= pos[i][0] * 0.012;
      f[i][1] -= pos[i][1] * 0.02;
      f[i][2] -= pos[i][2] * 0.06;
      for (let c = 0; c < 3; c++) pos[i][c] += Math.max(-0.4, Math.min(0.4, f[i][c]));
    }
  }
  const mid: P3 = [0, 1, 2].map((c) => pos.reduce((s, p) => s + p[c], 0) / Math.max(1, T)) as P3;
  topics.forEach((t, i) => (t.at = [pos[i][0] - mid[0], pos[i][1] - mid[1], pos[i][2] - mid[2]]));

  // ---- the points ----
  type Out = { at: P3; size: number; alpha: number; tone: number; field: number; group: number; drift: number; kind: number };
  const pts: Out[] = [];
  const fieldIndex = (f: string | null) => Math.max(0, FIELD_NAMES.indexOf((FIELD_NAMES as readonly string[]).includes(f ?? "") ? (f as FieldName) : "Other"));
  const anchorsOf: P3[][] = [];
  const budgetAll = (phone ? 9000 : 18000) * Math.min(1, 0.45 + T * 0.08);
  const sumW = topics.reduce((s, t) => s + Math.sqrt(t.weight / most), 0) || 1;
  topics.forEach((t, ti) => {
    const gt = graph.topics[ti];
    const members = gt.concepts.slice(0, MOST_NODES);
    const top = Math.max(1e-9, graph.concepts[members[0]]?.score ?? 1);
    const local = new Map(members.map((ci, k) => [ci, k]));
    const links = graph.edges.filter((e) => local.has(e.a) && local.has(e.b)).map((e) => ({ a: local.get(e.a)!, b: local.get(e.b)!, w: e.w }));
    const budget = Math.round(Math.max(phone ? 200 : 350, Math.min(phone ? 1500 : 3000, (budgetAll * Math.sqrt(t.weight / most)) / sumW)));
    const drawing = draw(t.diagram, {
      weights: members.map((ci) => Math.min(1, graph.concepts[ci].score / top)),
      links,
      budget,
      random: rng(seed ^ hashOf(t.name) ^ ti),
      plot: (t as MapTopic & { plot: Plot | null }).plot,
    });
    // turn it a little (each island faces its own way), scale it, set it in place
    const yaw = (random() - 0.5) * 0.9;
    const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
    const place = (p: P3): P3 => [t.at[0] + (cy * p[0] + sy * p[2]) * t.r, t.at[1] + p[1] * t.r, t.at[2] + (cy * p[2] - sy * p[0]) * t.r];
    const bright = 0.75 + 0.25 * Math.sqrt(t.weight / most);
    const f = fieldIndex(t.field);
    for (const p of drawing.pts as Pt[]) pts.push({ at: place(p.at), size: p.size, alpha: p.alpha * bright, tone: p.tone, field: f, group: TOPIC_GROUP + ti, drift: p.drift * t.r, kind: 0 });
    anchorsOf.push(drawing.anchors.map(place));
  });

  // ---- papers, ideas, drafts ----
  const things: MapThing[] = [];
  const spots: MapSpot[] = [];
  const byId = new Map<string, number>();
  const order = sources.map((_, i) => i).sort((a, b) => (sources[a].kind === "idea" ? 1 : 0) - (sources[b].kind === "idea" ? 1 : 0) || a - b); // (papers and drafts first: ideas sit by them)
  for (const di of order) {
    const s = sources[di];
    const mine = graph.docTopics[di];
    const main = mine[0]?.topic ?? 0;
    if (!topics[main]) continue;
    const t = topics[main];
    // where in its topic: among the concepts it uses most
    const used = [...(graph.docConcepts[di]?.entries() ?? [])].filter(([ci]) => graph.concepts[ci].topic === main).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 5);
    const members = graph.topics[main].concepts.slice(0, MOST_NODES);
    let at: P3 = [t.at[0], t.at[1], t.at[2]];
    let w = 0;
    const acc: P3 = [0, 0, 0];
    for (const [ci, n] of used) {
      const k = members.indexOf(ci);
      if (k < 0) continue;
      const a = anchorsOf[main][k];
      for (let c = 0; c < 3; c++) acc[c] += a[c] * n;
      w += n;
    }
    if (w > 0) at = [acc[0] / w, acc[1] / w, acc[2] / w];
    // it stands a little out of the diagram, toward the viewer's side, never on top of another
    at = [at[0] + gauss() * 0.12 * t.r, at[1] + gauss() * 0.1 * t.r, at[2] + 0.2 * t.r + gauss() * 0.08];
    if (s.kind === "idea" && s.buildsOn && byId.has(s.buildsOn)) {
      const p = things[byId.get(s.buildsOn)!].at;
      const a = random() * Math.PI * 2;
      at = [p[0] + Math.cos(a) * 0.22, p[1] + Math.sin(a) * 0.16, p[2] + 0.06];
    }
    const group = THING_GROUP + things.length;
    const f = fieldIndex(s.field ?? t.field);
    const fT = fieldIndex(t.field);
    const big = s.kind === "paper" ? 1 : s.kind === "draft" ? 0.75 : 0.55;
    if (s.kind === "draft") {
      // a draft: a small ring (as the library draws drafts), not a filled point
      for (let k = 0; k < 28; k++) {
        const a = (Math.PI * 2 * k) / 28;
        pts.push({ at: [at[0] + Math.cos(a) * 0.14, at[1] + Math.sin(a) * 0.14, at[2]], size: 1.3, alpha: 0.85, tone: 0.3, field: fT, group, drift: 0, kind: 2 });
      }
    } else {
      pts.push({ at, size: 9 * big, alpha: 1, tone: 0.35, field: s.kind === "paper" ? fT : f, group, drift: 0, kind: 1 });
      for (let k = 1; k <= 3; k++) pts.push({ at, size: (11 + 7 * k) * big, alpha: 0.11, tone: 0.2, field: fT, group, drift: 0, kind: 1 });
      for (let k = 0; k < 10; k++) pts.push({ at: [at[0] + gauss() * 0.035, at[1] + gauss() * 0.035, at[2] + gauss() * 0.035], size: 1 + 0.8 * random(), alpha: 0.35 + 0.3 * random(), tone: 0.15, field: fT, group, drift: 0.004, kind: 1 });
    }
    // threads: to the other topics it touches (a paper), to the paper it builds on (an idea)
    const thread = (to: P3, alpha: number) => {
      const len = Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]);
      const n = Math.max(6, Math.min(260, Math.round(len / 0.03)));
      const lift = Math.min(0.8, len * 0.15);
      for (let i = 1; i < n; i++) {
        const u = i / n;
        const arc = Math.sin(Math.PI * u) * lift;
        pts.push({ at: [at[0] + (to[0] - at[0]) * u, at[1] + (to[1] - at[1]) * u + arc, at[2] + (to[2] - at[2]) * u], size: 0.6, alpha: alpha * (0.6 + 0.4 * Math.sin(Math.PI * u)), tone: 0.1, field: fT, group, drift: 0, kind: 3 });
      }
    };
    if (s.kind !== "idea") for (const o of mine.slice(1)) if (o.share >= 0.12 && topics[o.topic]) thread(topics[o.topic].at, 0.22);
    if (s.kind === "idea" && s.buildsOn && byId.has(s.buildsOn)) thread(things[byId.get(s.buildsOn)!].at, 0.4);
    byId.set(s.id, things.length);
    things.push({ id: s.id, source: di, kind: s.kind, topic: main, at, group, title: s.title, date: s.date, href: s.href });
    const label =
      s.kind === "paper" ? `${short(s.title || "untitled", 56)} · ${dayOf(s.date)}` : s.kind === "draft" ? `draft · ${short(s.title || "untitled", 48)}` : `idea · ${short((s.text ?? "").replace(/\$+[^$]*\$+/g, "…").replace(/\s+/g, " ").trim(), 48)} · ${dayOf(s.date)}`;
    spots.push({ group, at, r: s.kind === "idea" ? 0.08 : 0.12, text: label, href: s.href });
  }
  for (const t of topics) spots.push({ group: TOPIC_GROUP + t.index, at: t.at, r: t.r, text: t.name });

  // ---- where it's seen from ----
  const extent = Math.max(2.2, ...topics.map((t) => Math.hypot(t.at[0], t.at[1], t.at[2]) + t.r));
  const ys = topics.map((t) => t.at[1]);
  const home = { target: [0, 0, 0] as V3, dist: extent * 2.0 + 1.5, pitch: -0.22, yaw: 0.35, wide: extent * 1.05 };
  const bounds = { r: extent * 1.25, y: [Math.min(0, ...ys) - extent * 0.6, Math.max(0, ...ys) + extent * 0.6] as [number, number], dist: [0.9, extent * 4.5 + 4] as [number, number] };
  // points are sized so that, seen from home, they're the size Discover's cloud draws its own (seen from 6 away):
  // a paper's core about 10px, a diagram's fine points 1–2px, its lines 1px
  const grow = home.dist / 6;

  // ---- the model ----
  const count = pts.length;
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const move = new Float32Array(count * 4);
  const group = new Float32Array(count);
  const fieldOfPt = new Int8Array(count);
  const tone = new Float32Array(count);
  const kindOf = new Uint8Array(count);
  pts.forEach((p, i) => {
    position.set(p.at, i * 3);
    size[i] = p.size * grow * (p.kind === 1 ? 1 : 1.5);
    alpha[i] = p.alpha;
    group[i] = p.group;
    fieldOfPt[i] = p.field;
    tone[i] = p.tone;
    kindOf[i] = p.kind === 0 ? FORM : p.kind === 3 ? THREAD : 0; // (a diagram is form, a thread a thread, a thing a thing)
    // it sways a little, each point its own way (the renderer's move 9), as Discover's dust does
    if (p.drift > 0) move.set([gauss() * p.drift, gauss() * p.drift * 0.75, gauss() * p.drift * 0.5, 9 + random() * 0.999], i * 4);
  });
  const entities: Entity[] = [];
  const kinds = ["paper", "theorem", "idea", "problem", "journal", "person", "report", "note", "sitting", "list", "topic"] as Kind[];
  const counts = Object.fromEntries(kinds.map((k) => [k, 0])) as Record<Kind, number>;
  const model: LocusModel = {
    entities,
    count,
    pos: { home: position },
    size,
    alpha,
    born: new Float32Array(count),
    spin: new Float32Array(count),
    only: new Float32Array(count),
    owner: new Int32Array(count).fill(-1),
    owner2: new Int32Array(count).fill(-1),
    kindOf,
    base: new Float32Array(count * 3).fill(1),
    span: [0, 1],
    months: [],
    labels: { home: [] },
    counts,
    move,
    group,
  };

  const out = topics.map((t) => {
    const { plot: _plot, ...rest } = t as MapTopic & { plot?: Plot | null };
    void _plot;
    return rest;
  });
  return {
    model,
    fieldOf: fieldOfPt,
    tone,
    topics: out,
    things,
    spots,
    home,
    bounds,
    counts: { topics: T, papers: sources.filter((s) => s.kind === "paper").length, ideas: sources.filter((s) => s.kind === "idea").length, drafts: sources.filter((s) => s.kind === "draft").length },
  };
}
