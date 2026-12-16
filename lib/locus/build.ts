// A locus, built: what someone has made turned into points of light and arranged as one plant (built for one
// person by lib/locus/grove.ts). Papers are clusters on the petal of their field; the statements inside them are the stamens at
// the heart; time runs up the stem (rings are sittings in the scriptorium, thorns are referee reports, leaves
// are journals); ideas are roots, and an open problem is the bulb at a root's tip; people circle it all.
// Threads join what's joined: an idea to the paper it builds on, a journal to what it accepted, a paper to
// the papers it cites; a reading list is a vine from paper to paper. A settled problem's bulb opens into a small
// flower. The plant has seasons: it's in bloom in a busy week, and droops and greys when nothing has been made
// for a long while.
// Everything here is worked out from ids and dates, so the map is the same on every visit until something new
// is made. The faint dust is the plant's form; every brighter point belongs to something someone made.
import { FIELDS, fieldHex } from "@/lib/fields";
import { crestOf, seedOf } from "@/lib/profile/crest";
import { isNamed, resultName } from "@/lib/publications/book";
import { postKey } from "@/lib/social/endorse";
import { PROBLEM_COLORS } from "@/lib/social/problems";
import { VERDICTS } from "@/lib/social/referee";
import type { Credence } from "@/lib/social/credence";
import type { LocusData } from "./data";
import type { Growth } from "./levels";

export type V3 = [number, number, number];
// How a point moves (a person's plant): [dx, dy, dz, kind + phase] (components/LocusMap.tsx: aMove).
export type V4 = [number, number, number, number];
const STILL: V4 = [0, 0, 0, 0];
export type Layout = "plant"; // (the one arrangement: the plant. The dot kit's Field adds its own, lib/locus/shape.ts)
export type Kind = "paper" | "theorem" | "idea" | "problem" | "journal" | "person" | "report" | "note" | "sitting" | "list";
// Kinds are told apart by where they sit on the plant (petals, roots, thorns…) and by a step of gold or gray.
// The eight Solarized hues are kept for fields only (DESIGN.md, the Field Hue Rule), so "color by kind" never
// paints an idea the teal of computer science.
export const KINDS: { key: Kind; label: string; part: string; color: string }[] = [
  { key: "paper", label: "papers", part: "petals", color: "#ffc53d" },
  { key: "theorem", label: "theorems", part: "the heart", color: "#fdf6e3" },
  { key: "idea", label: "ideas", part: "roots", color: "#93a1a1" },
  { key: "problem", label: "problems", part: "root tips", color: "#f4d58d" },
  { key: "journal", label: "journals", part: "leaves", color: "#c9a227" },
  { key: "person", label: "people", part: "circling", color: "#7f9ca3" },
  { key: "report", label: "referee reports", part: "thorns", color: "#b9c4c4" },
  { key: "note", label: "margin notes", part: "dew", color: "#5f767d" },
  { key: "sitting", label: "sittings", part: "rings", color: "#9c7f3c" },
  { key: "list", label: "reading lists", part: "vines", color: "#9fd3a0" },
];
const K = Object.fromEntries(KINDS.map((k, i) => [k.key, i])) as Record<Kind, number>;
export const THREAD = KINDS.length; // a thread between two things
export const FORM = KINDS.length + 1; // the plant's own shape (nobody's)

export type Entity = {
  i: number;
  id: string; // "paper:<id>"
  kind: Kind;
  title: string; // text with $math$
  sub: string;
  field: string | null;
  authorId: string | null;
  authorName: string;
  date: number;
  href: string | null;
  links: number[]; // what it's joined to
  at: Record<Layout, V3>; // where it is on the plant
  spin: number; // people circle the plant: radians a second
};
export type LocusLabel = { text: string; at: V3; color?: string; small?: boolean; aside?: number }; // aside: pixels to the right of its place
export type LocusModel = {
  entities: Entity[];
  count: number; // points
  pos: Record<Layout, Float32Array>;
  size: Float32Array;
  alpha: Float32Array;
  born: Float32Array; // 0 (the first thing ever made here) … 1 (now)
  spin: Float32Array;
  only: Float32Array; // 1: part of the plant's own shape (another arrangement, as the dot kit's Field has, fades it out)
  owner: Int32Array; // whose point it is (-1: the form)
  owner2: Int32Array; // a thread's other end
  kindOf: Uint8Array;
  base: Float32Array; // colors, by field
  span: [number, number];
  months: { t: number; label: string; count: number }[];
  labels: Record<Layout, LocusLabel[]>;
  counts: Record<Kind, number>;
  season: Season;
  move?: Float32Array; // a person's plant (buildLocus's `grow`): 4 per point, how it moves (components/LocusMap.tsx, aMove)
};

// The plant's season, from how much has been made lately.
export type Season = { key: "bloom" | "growing" | "resting" | "dormant"; label: string; week: number; quiet: number }; // week: things made in the last seven days; quiet: days since the last one
const DAY = 86_400_000;
export function seasonOf(dates: number[], now: number): Season {
  const made = dates.filter((d) => Number.isFinite(d) && d <= now);
  const week = made.filter((d) => d > now - 7 * DAY).length;
  const quiet = made.length ? Math.floor((now - made.reduce((a, b) => Math.max(a, b), -Infinity)) / DAY) : 0; // (no spread: a big site has tens of thousands of dates)
  const key: Season["key"] = "growing"; // (the plant used to bloom, rest and go dormant with the week. cut: it only counts now)
  return { key, label: { bloom: "in bloom", growing: "growing", resting: "resting", dormant: "dormant" }[key], week, quiet };
}

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const Y0 = -0.72; // the soil
const TOP = 1.38; // the top of the stem (a person's plant, grown: its own, Growth.stemTop)
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
const hex = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// Evenly spread directions on a sphere.
const fib = (i: number, n: number): V3 => {
  const y = 1 - (2 * (i + 0.5)) / Math.max(1, n);
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return [r * Math.cos(GOLDEN * i), y, r * Math.sin(GOLDEN * i)];
};
const bezier = (a: V3, b: V3, c: V3, d: V3, t: number): V3 => {
  const u = 1 - t;
  const [w0, w1, w2, w3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [a[0] * w0 + b[0] * w1 + c[0] * w2 + d[0] * w3, a[1] * w0 + b[1] * w1 + c[1] * w2 + d[1] * w3, a[2] * w0 + b[2] * w1 + c[2] * w2 + d[2] * w3];
};
// The stem leans a little as it climbs.
const axis = (y: number): V3 => [0.09 * Math.sin(1.9 * (y - Y0)), y, 0.06 * Math.sin(1.3 * (y - Y0) + 1)];
const HEART0: V3 = add(axis(TOP), [0, 0.17, 0]); // where the petals meet
const CUPPED = 0.42; // how far a petal with no papers yet stands open
const CROWD = 400; // things on the map before each is drawn with fewer points (buildLocus: crowding)
const CROWN: V3 = axis(Y0); // where the roots start
// A point on a petal: u along it (0 at the heart, 1 at the tip), v across it (-1…1). `open`: 0 a shut bud, 1 fully open.
// `droop`: how far its tip hangs (a plant nobody has tended for a while). A person's plant (Growth) also says where
// its heart is, how long and wide its petals are (×), and whether their tips are sharp.
function petalAt(phi: number, u: number, v: number, open: number, droop: number, heart: V3 = HEART0, long = 1, wide = 1, sharp = false): V3 {
  const HEART = heart;
  const b0 = lerp(1.45, 1.0, open);
  const b1 = lerp(1.2, -0.12, open) - droop;
  const length = lerp(0.95, 1.78, open) * long;
  const g = b0 - b1;
  const beta = b0 - g * u;
  const r = 0.12 + (length * (Math.sin(b0) - Math.sin(beta))) / g;
  const y = (length * (Math.cos(beta) - Math.cos(b0))) / g;
  const w = lerp(0.22, 0.66, open) * Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.72)) * (1 - 0.18 * u) * wide * (sharp ? Math.pow(1 - clamp(u, 0, 1), 0.3) * 1.25 : 1);
  return [HEART[0] + Math.cos(phi) * r - Math.sin(phi) * v * w, HEART[1] + y + lerp(0.3, 0.14, open) * v * v * w, HEART[2] + Math.sin(phi) * r + Math.cos(phi) * v * w];
}

// Places on the plant, for whoever draws on it (a spark climbing the stem, the "you are here" ring).
export const PLACES = { heart: HEART0, crown: CROWN, soil: Y0, top: TOP, stem: axis };
// The way sap goes: up the stem, then out to a place.
export function sapRoute(to: V3): (t: number) => V3 {
  return (t) => (t < 0.5 ? axis(lerp(Y0, TOP, t / 0.5)) : bezier(axis(TOP), HEART0, mix3(HEART0, to, 0.5), to, (t - 0.5) / 0.5));
}

// `detail`: how finely the plant's own shape is drawn (1 on a big screen, less on a small one).
// `grow`: a person's own plant, at their level (lib/locus/levels.ts): the same plant with more of it. (Without it,
// the plant the old map of everything drew; nothing draws that now, and its branches below are what's left of it.) `seed`: what a person's plant's own randomness starts from.
export type BuildOptions = { detail?: number; grow?: Growth | null; seed?: number };
export function buildLocus(data: LocusData, now: number, options: BuildOptions = {}): LocusModel {
  const detail = options.detail ?? 1;
  const grow = options.grow ?? null;
  const Y1 = grow ? grow.stemTop : TOP;
  const HEART: V3 = grow ? add(axis(Y1), [0, 0.17 * grow.heart, 0]) : HEART0;
  const W0 = grow?.whorls[0];
  const P: number[] = [];
  const size: number[] = [];
  const alpha: number[] = [];
  const born: number[] = [];
  const spin: number[] = [];
  const only: number[] = [];
  const owner: number[] = [];
  const owner2: number[] = [];
  const kindOf: number[] = [];
  const base: number[] = [];
  const move: number[] = []; // (a person's plant only)
  const entities: Entity[] = [];
  const byId = new Map<string, Entity>();

  // ---- time -------------------------------------------------------------------------------------
  const lists = data.lists ?? [];
  const dates = [...data.papers.map((p) => p.publishedAt), ...data.ideas.map((i) => i.createdAt), ...data.journals.map((j) => j.createdAt), ...data.sittings.map((s) => s.endedAt), ...lists.map((l) => l.createdAt)].filter((d) => Number.isFinite(d));
  // The season: in bloom, growing, resting or dormant. A plant left alone droops, greys, and drops some of its petals.
  const season = seasonOf([...dates, ...data.problems.map((p) => p.posedAt), ...data.reports.map((r) => r.createdAt), ...data.notes.map((n) => n.createdAt)], now);
  const droop = grow ? (grow.moods.dormant ? 0.3 : 0) : season.key === "dormant" ? 0.75 : season.key === "resting" ? 0.22 : 0;
  const petal = (phi: number, u: number, v: number, o: number) => (grow ? petalAt(phi, u, v, o, droop, HEART, W0?.length, grow.petalWidth, grow.sharp) : petalAt(phi, u, v, o, droop));
  const fade = grow ? (grow.moods.dormant ? 0.7 : 0) : season.key === "dormant" ? 0.8 : season.key === "resting" ? 0.3 : 0; // how far its colors have gone grey (the plant's own shape most, what's on it less)
  const sleepy = grow?.moods.dormant ? 0.5 : 1; // a dormant person's plant: everything at half brightness
  const grey = (c: V3, by: number): V3 => {
    const light = 0.3 * c[0] + 0.5 * c[1] + 0.2 * c[2];
    return mix3(c, [light * 0.92, light * 0.88, light * 0.8], by);
  };
  const first = dates.length ? dates.reduce((a, b) => Math.min(a, b), Infinity) : now - 30 * 86400000;
  const last = Math.max(now, first + 86400000);
  const when = (date: number) => clamp((date - first) / (last - first), 0, 1);
  const stemY = (date: number) => lerp(Y0 + 0.06, Y1 - 0.05, when(date));

  // ---- people -----------------------------------------------------------------------------------
  const people = new Map<string, { name: string; seen: number; works: number }>();
  const meet = (id: string | null | undefined, name: string, date: number) => {
    if (!id) return;
    const known = people.get(id);
    if (!known) people.set(id, { name: name || "someone", seen: date, works: 1 });
    else {
      known.works++;
      known.seen = Math.min(known.seen, date);
      if (name && known.name === "someone") known.name = name;
    }
  };
  for (const p of data.papers) meet(p.authorId, p.authorName, p.publishedAt);
  for (const i of data.ideas) meet(i.authorId, i.authorName, i.createdAt);
  for (const j of data.journals) meet(j.editorId, j.editorName, j.createdAt);
  for (const r of data.reports) meet(r.refereeId, r.refereeName, r.createdAt);
  for (const n of data.notes) meet(n.authorId, "", n.createdAt);
  for (const s of data.sittings) meet(s.userId, "", s.endedAt);
  for (const l of lists) meet(l.ownerId, l.ownerName, l.createdAt);
  const personIds = [...people.keys()].sort((a, b) => (people.get(a)?.seen ?? 0) - (people.get(b)?.seen ?? 0));

  // ---- crowding -----------------------------------------------------------------------------------
  // The more there is, the fewer points each thing is drawn with, so a site with tens of thousands of things is
  // still one plant (and still quick to build and draw). Up to about CROWD things nothing changes; past it the
  // points per thing shrink a little faster than the square root of how many there are (power 0.75), so the
  // whole still grows, but slowly: about 140k points with 200 papers, 200k with 2,000 and 620k with 20,000 (lib/locus/demo.ts).
  const theorems = data.papers.reduce((n, p) => n + p.fragments.filter((f) => f.kind === "theorem").length, 0);
  const things = data.papers.length + theorems + data.ideas.length + data.problems.length + data.journals.length + lists.length + personIds.length + data.reports.length + data.notes.length + data.sittings.length;
  const crowd = clamp((CROWD / Math.max(1, things)) ** 0.75, 0.02, 1);
  const thin = (n: number, least = 1) => (n <= 0 ? 0 : Math.max(Math.min(n, least), Math.round(n * crowd)));
  // …and past about 2,000 papers each thing's light is turned down too (its points fainter, its core smaller), or
  // where thousands overlap the light adds up to a white blot at night (a dark smudge by day).
  const dim = clamp((crowd / 0.12) ** 0.9, 0.2, 1);

  // ---- the pieces ---------------------------------------------------------------------------------
  const make = (kind: Kind, key: string, e: Omit<Entity, "i" | "id" | "kind" | "links" | "spin"> & { spin?: number }): Entity => {
    const entity: Entity = { i: entities.length, id: `${kind}:${key}`, kind, links: [], spin: 0, ...e };
    entities.push(entity);
    byId.set(entity.id, entity);
    return entity;
  };
  const link = (a: Entity | undefined, b: Entity | undefined) => {
    if (!a || !b || a === b) return;
    if (!a.links.includes(b.i)) a.links.push(b.i);
    if (!b.links.includes(a.i)) b.links.push(a.i);
  };
  const put = (plant: V3, o: { size: number; alpha: number; born: number; owner: number; owner2?: number; kind: number; color: V3; spin?: number; only?: boolean; move?: V4 }) => {
    P.push(plant[0], plant[1], plant[2]);
    size.push(o.size);
    alpha.push((o.kind === FORM ? o.alpha : o.alpha * dim) * sleepy);
    if (grow) move.push(...(o.move ?? STILL));
    born.push(o.born);
    spin.push(o.spin ?? 0);
    only.push(o.only ? 1 : 0);
    owner.push(o.owner);
    owner2.push(o.owner2 ?? -1);
    kindOf.push(o.kind);
    const color = fade ? grey(o.color, grow ? fade : o.kind === FORM ? fade : fade * 0.55) : o.color;
    base.push(color[0], color[1], color[2]);
  };
  // One of a thing's points. (Six draws of its randomness once scattered it round the thing in the other
  // arrangements, which are gone: they're still drawn, so every plant stays dot for dot as people have seen it.)
  const dot = (e: Entity, plant: V3, r: () => number, o: { size: number; alpha: number; color: V3 }) => {
    for (let k = 0; k < 6; k++) r();
    put(plant, { size: o.size, alpha: o.alpha, born: when(e.date), owner: e.i, kind: K[e.kind], color: o.color, spin: e.spin });
  };
  const cores = new Set<number>(); // (a person's plant: the points that stand for things, never thinned)
  const core = (e: Entity, color: V3, big: number) => (cores.add(size.length), put(e.at.plant, { size: big * lerp(0.45, 1, dim), alpha: 1, born: when(e.date), owner: e.i, kind: K[e.kind], color, spin: e.spin }));

  // ---- papers: clusters on the petal of their field ----------------------------------------------------
  const papers = [...data.papers].sort((a, b) => a.publishedAt - b.publishedAt);
  const few = lerp(2.6, 1, clamp(papers.length / 40, 0, 1)); // while there are few papers, each one is drawn with more light
  const inField = FIELDS.map((f) => papers.filter((p) => (FIELDS as readonly string[]).includes(p.field) ? p.field === f : f === "Other"));
  // A field with nothing in it yet is a cupped, dim petal; its first paper opens it, and more open it further.
  const open = inField.map((list) => (W0 ? W0.open : list.length ? clamp(0.55 + 0.15 * Math.sqrt(list.length), 0, 1) : CUPPED));
  const phiOf = (k: number) => (k / FIELDS.length) * TAU - Math.PI / 2;
  const paperSpot = new Map<string, { k: number; u: number; v: number }>();
  const paperOf = new Map<string, Entity>();
  const bySlug = new Map<string, Entity>();
  const builds: Record<string, number> = {};
  for (const idea of data.ideas) if (idea.buildsOn) builds[idea.buildsOn] = (builds[idea.buildsOn] ?? 0) + 1;
  let stamen = 0;
  inField.forEach((list, k) =>
    list.forEach((p, n) => {
      const r = rng(seedOf(p.id));
      const u = list.length === 1 ? 0.56 : 0.24 + 0.66 * ((n + 0.5) / list.length);
      const v = (r() - 0.5) * 1.2;
      const votes = data.votes[postKey("paper", p.id)] ?? 0;
      const talk = data.talk[postKey("paper", p.id)] ?? 0;
      const color = hex(fieldHex(p.field));
      const e = make("paper", p.id, {
        title: p.title || "Untitled",
        sub: `${p.authorName}, ${p.field.toLowerCase()}`,
        field: p.field,
        authorId: p.authorId,
        authorName: p.authorName,
        date: p.publishedAt,
        href: `/p/${p.slug}`,
        at: { plant: petal(phiOf(k), u, v, open[k]) },
      });
      paperSpot.set(p.id, { k, u, v });
      paperOf.set(p.id, e);
      bySlug.set(p.slug, e);
      const points = thin(Math.round(clamp(70 + 22 * p.sections.length + 45 * p.fragments.length + 14 * votes + 8 * talk, 70, 520) * few), 4);
      const su = 0.03 + 0.0035 * Math.sqrt(points);
      for (let i = 0; i < points; i++) {
        const at = petal(phiOf(k), clamp(u + gauss(r) * su, 0.04, 1), clamp(v + gauss(r) * su * 2.4, -0.96, 0.96), open[k]);
        dot(e, [at[0], at[1] + gauss(r) * 0.012, at[2]], r, { size: r() < 0.1 ? 2.5 : 1.45, alpha: grow?.moods.fresh === p.id ? 1 : 0.72, color: grow?.moods.fresh === p.id ? mix3(color, [1, 1, 1], 0.25) : color });
      }
      // upvotes float above it like pollen; comments hang about it
      for (let i = 0; i < thin(Math.min(30, votes)); i++) dot(e, add(petal(phiOf(k), clamp(u + gauss(r) * su, 0.05, 1), v + gauss(r) * 0.25, open[k]), [0, 0.05 + 0.13 * r(), 0]), r, { size: 2, alpha: 0.95, color: [1, 0.82, 0.3] });
      for (let i = 0; i < thin(Math.min(20, talk)); i++) dot(e, add(petal(phiOf(k), clamp(u + gauss(r) * su * 1.6, 0.05, 1), v + gauss(r) * 0.3, open[k]), [0, 0.03 * r(), 0]), r, { size: 1.6, alpha: 0.8, color: [0.62, 0.78, 0.86] });
      core(e, mix3(color, [1, 1, 1], 0.35), 6.5 + Math.min(4, votes * 0.5) + (few - 1) + (grow?.moods.fresh === p.id ? 3 : 0));

      // the statements inside it: stamens at the heart
      p.fragments.forEach((f, n2) => {
        if (f.kind !== "theorem") return;
        const j = stamen++;
        const named = isNamed(builds[p.id] ?? 0);
        const [a, tilt, len] = [GOLDEN * j + r() * 0.5, 0.25 + 0.6 * r(), 0.42 + 0.32 * r()];
        const along = (s: number): V3 => [HEART[0] + Math.cos(a) * len * s * Math.sin(tilt * s), HEART[1] + 0.04 + len * s * Math.cos(tilt * s), HEART[2] + Math.sin(a) * len * s * Math.sin(tilt * s)];
        const tone: V3 = named ? [1, 0.77, 0.24] : mix3(color, [1, 1, 1], 0.6);
        const t = make("theorem", `${p.id}:${n2}`, {
          title: `${named ? resultName(p.authorName, f.env) : f.env}${f.title ? ` (${f.title})` : ""}. ${f.tex}`,
          sub: `${p.authorName}, in ${p.title || "Untitled"}`,
          field: p.field,
          authorId: p.authorId,
          authorName: p.authorName,
          date: p.publishedAt,
          href: `/p/${p.slug}/card/${n2 + 1}`,
          at: { plant: along(1) },
        });
        link(t, e);
        for (let i = 0, n3 = thin(26, 3); i < n3; i++) dot(t, add(along(i / n3), [gauss(r) * 0.004, 0, gauss(r) * 0.004]), r, { size: 1.3, alpha: 0.6, color: tone });
        for (let i = 0; i < thin(10, 1); i++) dot(t, add(along(1), [gauss(r) * 0.02, gauss(r) * 0.02, gauss(r) * 0.02]), r, { size: 1.8, alpha: 0.9, color: tone });
        core(t, tone, named ? 7 : 5);
      });
    }),
  );

  // ---- ideas: roots. an open problem is the bulb at a root's tip ------------------------------------------
  const ideas = [...data.ideas].sort((a, b) => a.createdAt - b.createdAt);
  const ideaOf = new Map<string, Entity>();
  const tipOf = new Map<string, V3>();
  ideas.forEach((idea, j) => {
    const r = rng(seedOf(idea.id));
    const [a0, reach, depth, wig, phase] = [GOLDEN * j + r() * 0.6, 0.6 + 1.5 * r(), 0.7 + 1.0 * r(), 0.5 + r(), r() * TAU];
    const asks = idea.body.trim().endsWith("?");
    const root = (s: number): V3 => {
      const az = a0 + 0.35 * Math.sin(s * wig * 4 + phase) * s;
      const hook = asks && s > 0.84 ? Math.sin(((s - 0.84) / 0.16) * Math.PI) : 0; // a question's root turns up at the tip
      const rho = reach * (1 - Math.pow(1 - s, 1.7)) * (1 - 0.06 * hook);
      return [CROWN[0] + rho * Math.cos(az), Y0 - 0.03 - depth * Math.pow(s, 1.25) + 0.1 * hook, CROWN[2] + rho * Math.sin(az)];
    };
    const color = hex(fieldHex(idea.field));
    const e = make("idea", idea.id, {
      title: idea.body,
      sub: `${idea.authorName}, ${asks ? "a question" : "an idea"}, ${idea.field.toLowerCase()}`,
      field: idea.field,
      authorId: idea.authorId,
      authorName: idea.authorName,
      date: idea.createdAt,
      href: `/#post-${idea.id}`,
      at: { plant: root(0.62) },
    });
    ideaOf.set(idea.id, e);
    tipOf.set(idea.id, root(1));
    const points = thin(46 + Math.min(60, Math.round(idea.body.length / 8)), 3);
    for (let i = 0; i < points; i++) {
      const s = i / (points - 1);
      dot(e, add(root(s), [gauss(r) * 0.008, gauss(r) * 0.008, gauss(r) * 0.008]), r, { size: lerp(1.9, 1.1, s), alpha: 0.7, color });
    }
    core(e, mix3(color, [1, 1, 1], 0.3), 4.5 + Math.min(3, (data.votes[postKey("idea", idea.id)] ?? 0) * 0.5));
    link(e, idea.buildsOn ? paperOf.get(idea.buildsOn) : undefined);
  });
  const problems = data.problems.filter((p) => ideaOf.has(p.ideaId));
  const voicesOf = new Map<number, Credence[]>();
  for (const c of data.credences) {
    const list = voicesOf.get(c.problemNo);
    if (list) list.push(c);
    else voicesOf.set(c.problemNo, [c]);
  }
  problems.forEach((problem) => {
    const idea = ideaOf.get(problem.ideaId) as Entity;
    const tip = tipOf.get(problem.ideaId) as V3;
    const r = rng(seedOf(`problem:${problem.no}`));
    const color = hex(PROBLEM_COLORS[problem.status]);
    const voices = voicesOf.get(problem.no) ?? [];
    const e = make("problem", String(problem.no), {
      title: idea.title,
      sub: `problem ${problem.no}, ${problem.status}${voices.length ? `, ${voices.length} ${voices.length === 1 ? "voice" : "voices"}` : ""}`,
      field: idea.field,
      authorId: idea.authorId,
      authorName: idea.authorName,
      date: problem.posedAt,
      href: `/problems#problem-${problem.no}`,
      at: { plant: tip },
    });
    link(e, idea);
    const bulb = thin(26 + voices.length * 2, 8);
    for (let i = 0; i < bulb; i++) dot(e, add(tip, mul(fib(i, bulb), 0.045 + 0.01 * r())), r, { size: 1.7, alpha: 0.85, color });
    if (problem.status !== "open") {
      // settled: the bulb has opened into a small flower of its own
      const turned = r() * TAU;
      for (let leaf = 0; leaf < 5; leaf++) {
        const a = turned + (leaf / 5) * TAU;
        const petalPoints = thin(14, 4);
        for (let i = 0; i < petalPoints; i++) {
          const t = (i / (petalPoints - 1)) * Math.PI;
          const [out, side] = [0.11 * Math.sin(t), 0.028 * Math.sin(2 * t)];
          dot(e, add(tip, [Math.cos(a) * out - Math.sin(a) * side, 0.02 + 0.075 * (i / (petalPoints - 1)), Math.sin(a) * out + Math.cos(a) * side]), r, { size: 1.8, alpha: 0.92, color: mix3(color, [1, 1, 1], 0.2) });
        }
      }
    }
    core(e, mix3(color, [1, 1, 1], 0.25), problem.status === "open" ? 6.5 : 8.5);
    link(e, problem.solvedBy ? paperOf.get(problem.solvedBy) : undefined);
  });

  // ---- journals: leaves on the stem ---------------------------------------------------------------------
  const journalOf = new Map<string, Entity>();
  const ribOf = new Map<string, (s: number) => V3>();
  data.journals
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((journal, m) => {
      const r = rng(seedOf(journal.id));
      const y = clamp(stemY(journal.createdAt), Y0 + 0.3, Y1 - 0.3);
      const a = GOLDEN * m * 1.7 + 0.8;
      const rib = (s: number): V3 => add(axis(y), [Math.cos(a) * (0.06 + 0.95 * s), 0.34 * Math.sin(Math.PI * s * 0.9) - 0.3 * s * s, Math.sin(a) * (0.06 + 0.95 * s)]);
      const color = hex(fieldHex(journal.field));
      const e = make("journal", journal.id, {
        title: journal.name,
        sub: `a journal, edited by ${journal.editorName}, no. ${journal.currentIssue}`,
        field: journal.field,
        authorId: journal.editorId,
        authorName: journal.editorName,
        date: journal.createdAt,
        href: `/j/${journal.slug}`,
        at: { plant: rib(0.55) },
      });
      journalOf.set(journal.id, e);
      ribOf.set(journal.id, rib);
      for (let i = 0, n4 = thin(340, 60); i < n4; i++) {
        const [s, t] = [r(), r() * 2 - 1];
        const mid = rib(s);
        const w = 0.2 * Math.sin(Math.PI * Math.pow(s, 0.8));
        dot(e, [mid[0] - Math.sin(a) * t * w, mid[1] + 0.03 * t * t, mid[2] + Math.cos(a) * t * w], r, { size: 1.3, alpha: 0.55, color });
      }
      for (let i = 0, n4 = thin(38, 12); i < n4; i++) dot(e, rib(i / (n4 - 1)), r, { size: 1.6, alpha: 0.75, color: mix3(color, [1, 1, 1], 0.25) });
      core(e, mix3(color, [1, 1, 1], 0.3), 6);
    });

  // ---- reading lists: vines, from each paper to the next in the order they're to be read ------------------------
  lists.forEach((list) => {
    const stops = list.paperIds.map((id) => paperOf.get(id)).filter((e): e is Entity => !!e);
    if (stops.length === 0) return;
    const r = rng(seedOf(`list:${list.id}`));
    const color: V3 = [0.62, 0.83, 0.63];
    const head = stops[0];
    const e = make("list", list.id, {
      title: list.title,
      sub: `a reading list, ${list.ownerName}, ${stops.length} ${stops.length === 1 ? "paper" : "papers"}`,
      field: null,
      authorId: list.ownerId,
      authorName: list.ownerName,
      date: list.createdAt,
      href: `/l/${list.slug}`,
      at: { plant: add(head.at.plant, [0, 0.22, 0]) },
    });
    for (const stop of stops) link(e, stop);
    for (let i = 0; i + 1 < stops.length; i++) {
      const [a, b] = [stops[i], stops[i + 1]];
      const up = 0.3 + 0.14 * r(); // it arches over the flower
      const vine = thin(70, 5);
      for (let n = 0; n <= vine; n++) {
        const t = n / vine;
        const leaf = n % Math.max(3, Math.round(12 * crowd)) === Math.round(6 * crowd); // a leaf now and then
        put(
          add(bezier(a.at.plant, add(mix3(a.at.plant, b.at.plant, 0.3), [0, up, 0]), add(mix3(a.at.plant, b.at.plant, 0.7), [0, up, 0]), b.at.plant, t), [gauss(r) * 0.008, gauss(r) * 0.008 + (leaf ? 0.02 : 0), gauss(r) * 0.008]),
          { size: leaf ? 2.4 : 1.3, alpha: leaf ? 0.9 : 0.6, born: when(list.createdAt), owner: e.i, kind: K.list, color: leaf ? mix3(color, [1, 1, 1], 0.3) : color },
        );
      }
    }
    for (let n = 0, n5 = thin(12, 3); n < n5; n++) dot(e, mix3(e.at.plant, head.at.plant, n / n5), r, { size: 1.3, alpha: 0.7, color });
    core(e, mix3(color, [1, 1, 1], 0.3), 5.5);
  });

  // ---- people: they circle the plant ----------------------------------------------------------------------
  const personOf = new Map<string, Entity>();
  personIds.forEach((id) => {
    const who = people.get(id) as { name: string; seen: number; works: number };
    const r = rng(seedOf(`person:${id}`));
    const [far, high, a] = [2.0 + 0.4 * r(), HEART[1] + 0.25 + (r() - 0.5) * 1.1, r() * TAU];
    const crest = crestOf(id);
    const color = hex(crest.outer);
    const e = make("person", id, {
      title: who.name,
      sub: `${who.works} ${who.works === 1 ? "thing" : "things"} here`,
      field: null,
      authorId: id,
      authorName: who.name,
      date: who.seen,
      href: `/u/${id}`,
      spin: (0.05 + 0.06 * r()) * (r() > 0.5 ? 1 : -1),
      at: { plant: [far * Math.cos(a), high, far * Math.sin(a)] },
    });
    personOf.set(id, e);
    // a lantern: as many ribs as their crest has petals, a band round the middle, and more light inside the more they've made
    const wide = 0.08 + 0.004 * Math.min(8, who.works);
    for (let rib = 0; rib < crest.petals; rib++) {
      const az = (rib / crest.petals) * Math.PI;
      for (let n = 0, n6 = thin(18, 3); n < n6; n++) {
        const t = (n / n6) * TAU;
        dot(e, add(e.at.plant, [wide * Math.sin(t) * Math.cos(az), wide * 1.15 * Math.cos(t), wide * Math.sin(t) * Math.sin(az)]), r, { size: 1.25, alpha: 0.7, color });
      }
    }
    for (let n = 0, n7 = thin(16, 4); n < n7; n++) dot(e, add(e.at.plant, [wide * Math.cos((n / n7) * TAU), 0, wide * Math.sin((n / n7) * TAU)]), r, { size: 1.4, alpha: 0.8, color: hex(crest.core) });
    for (let n = 0; n < thin(8 + Math.min(20, who.works * 2), 1); n++) dot(e, add(e.at.plant, [gauss(r) * 0.018, gauss(r) * 0.018, gauss(r) * 0.018]), r, { size: 1.6, alpha: 0.8, color: mix3(hex(crest.core), [1, 1, 1], 0.4) });
    core(e, mix3(color, [1, 1, 1], 0.35), 5 + Math.min(3, who.works * 0.3));
  });
  for (const e of entities) if (e.kind !== "person" && e.kind !== "theorem") link(e, e.authorId ? personOf.get(e.authorId) : undefined);

  // ---- referee reports: thorns. margin notes: dew. sittings: rings round the stem --------------------------------
  data.reports.forEach((report) => {
    const paper = paperOf.get(report.paperId);
    if (!paper) return;
    const r = rng(seedOf(`report:${report.paperId}:${report.refereeId}`));
    const [y, a] = [stemY(report.createdAt), r() * TAU];
    const from = add(axis(y), [Math.cos(a) * 0.045, 0, Math.sin(a) * 0.045]);
    const to = add(from, [Math.cos(a) * 0.17, 0.05, Math.sin(a) * 0.17]);
    const color = hex(VERDICTS[report.verdict].color);
    const e = make("report", `${report.paperId}:${report.refereeId}`, {
      title: `A referee's report on ${paper.title}`,
      sub: `${report.refereeName}, ${VERDICTS[report.verdict].label}`,
      field: paper.field,
      authorId: report.refereeId,
      authorName: report.refereeName,
      date: report.createdAt,
      href: `${paper.href}#referee`,
      at: { plant: to },
    });
    link(e, paper);
    link(e, personOf.get(report.refereeId));
    for (let i = 0, n8 = thin(9, 3); i < n8; i++) dot(e, mix3(from, to, i / (n8 - 1)), r, { size: lerp(1.9, 1.1, i / (n8 - 1)), alpha: 0.85, color });
    core(e, color, 3.8);
  });
  data.notes.forEach((note, n) => {
    const paper = paperOf.get(note.paperId);
    const spot = paperSpot.get(note.paperId);
    if (!paper || !spot) return;
    const r = rng(seedOf(`note:${note.paperId}:${n}`));
    const at = add(petal(phiOf(spot.k), clamp(spot.u + gauss(r) * 0.05, 0.05, 1), clamp(spot.v + gauss(r) * 0.14, -0.95, 0.95), open[spot.k]), [0, 0.018, 0]);
    const e = make("note", `${note.paperId}:${n}`, {
      title: `A note in the margin of ${paper.title}`,
      sub: people.get(note.authorId)?.name ?? "someone",
      field: paper.field,
      authorId: note.authorId,
      authorName: people.get(note.authorId)?.name ?? "someone",
      date: note.createdAt,
      href: paper.href,
      at: { plant: at },
    });
    link(e, paper);
    for (let i = 0; i < thin(4, 1); i++) dot(e, add(at, [gauss(r) * 0.012, gauss(r) * 0.006, gauss(r) * 0.012]), r, { size: 1.3, alpha: 0.8, color: [0.9, 0.95, 1] });
    core(e, [0.92, 0.97, 1], 3.6);
  });
  data.sittings.forEach((sitting, n) => {
    const r = rng(seedOf(`sitting:${sitting.userId}:${sitting.endedAt}`));
    const [y, wide] = [stemY(sitting.endedAt), 0.09 + 0.014 * (n % 5)];
    const color: V3 = [0.86, 0.66, 0.16];
    const e = make("sitting", `${sitting.userId}:${sitting.endedAt}`, {
      title: `A sitting by candlelight: ${sitting.minutes} min, +${sitting.words} words`,
      sub: people.get(sitting.userId)?.name ?? "someone",
      field: null,
      authorId: sitting.userId,
      authorName: people.get(sitting.userId)?.name ?? "someone",
      date: sitting.endedAt,
      href: `/u/${sitting.userId}`,
      at: { plant: add(axis(y), [wide, 0, 0]) },
    });
    const points = thin(clamp(Math.round(sitting.minutes / 1.2), 8, 50), 3);
    for (let i = 0; i < points; i++) {
      const t = (i / points) * TAU + r() * 0.05;
      dot(e, add(axis(y + 0.012 * Math.sin(t)), [wide * Math.cos(t), 0, wide * Math.sin(t)]), r, { size: 1.25, alpha: 0.6, color });
    }
    core(e, color, 2.4);
  });

  // ---- threads: what's joined to what -----------------------------------------------------------------------
  const thread = (a: Entity, b: Entity, plant: [V3, V3, V3, V3], color: V3, date: number, drawn = 44) => {
    const points = thin(drawn, 3);
    const r = rng(seedOf(`${a.id}>${b.id}`));
    for (let i = 0; i <= points; i++) {
      const t = i / points;
      put(
        add(bezier(plant[0], plant[1], plant[2], plant[3], t), [gauss(r) * 0.006, gauss(r) * 0.006, gauss(r) * 0.006]),
        { size: 1.15, alpha: 0.34, born: when(date), owner: a.i, owner2: b.i, kind: THREAD, color },
      );
    }
  };
  const sap = (from: V3, y: number, to: Entity): [V3, V3, V3, V3] => [from, axis(clamp(y, Y0 + 0.1, Y1 - 0.4)), axis(Y1), to.at.plant]; // up through the stem, out to the petal
  for (const idea of ideas) {
    const [e, paper] = [ideaOf.get(idea.id) as Entity, idea.buildsOn ? paperOf.get(idea.buildsOn) : undefined];
    if (paper) thread(e, paper, sap(CROWN, Y0 + 0.5, paper), mix3(hex(fieldHex(idea.field)), [1, 1, 1], 0.2), idea.createdAt);
  }
  for (const problem of problems) {
    const [e, paper] = [byId.get(`problem:${problem.no}`) as Entity, problem.solvedBy ? paperOf.get(problem.solvedBy) : undefined];
    if (paper) thread(e, paper, sap(e.at.plant, Y0 + 0.3, paper), hex(PROBLEM_COLORS[problem.status]), problem.settledAt ?? problem.posedAt, 60);
  }
  const placed = new Map<string, number>();
  for (const entry of data.accepted) {
    const [journal, paper, rib] = [journalOf.get(entry.journalId), paperOf.get(entry.paperId), ribOf.get(entry.journalId)];
    if (!journal || !paper || !rib) continue;
    const n = placed.get(entry.journalId) ?? 0;
    placed.set(entry.journalId, n + 1);
    const node = rib(clamp(0.2 + 0.14 * n, 0.2, 0.92));
    link(journal, paper);
    thread(journal, paper, sap(node, node[1], paper), mix3(hex(fieldHex(journal.field ?? "Other")), [1, 1, 1], 0.3), entry.decidedAt ?? entry.submittedAt);
  }
  for (const [slug, cited] of Object.entries(data.cites)) {
    const from = bySlug.get(slug);
    for (const other of cited) {
      const to = bySlug.get(other);
      if (!from || !to || from === to) continue;
      link(from, to);
      const lift = (p: V3): V3 => add(mix3(p, HEART, 0.4), [0, 0.75, 0]);
      thread(from, to, [from.at.plant, lift(from.at.plant), lift(to.at.plant), to.at.plant], [0.93, 0.91, 0.84], from.date);
    }
  }

  // ---- the months along the bottom (and round the dial) ----------------------------------------------------------
  const short = (date: number) => new Date(date).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toLowerCase();
  const months: LocusModel["months"] = [];
  const cursor = new Date(first);
  cursor.setDate(1);
  cursor.setHours(0, 0, 0, 0);
  for (let guard = 0; cursor.getTime() <= last && guard < 240; guard++) {
    const start = cursor.getTime();
    cursor.setMonth(cursor.getMonth() + 1);
    months.push({ t: when(Math.max(first, start)), label: short(start), count: entities.filter((e) => e.kind !== "person" && e.date >= start && e.date < cursor.getTime()).length });
  }

  // ---- the form: the plant itself, as faint dust (in the other arrangements it becomes shells and far dust) ----------
  const form = rng(20261207);
  // The emptier the plant, the more its own shape has to carry: the form glows while little has been made, and
  // steps back as the plant fills with what people make.
  const gain = lerp(1.75, 1, clamp(entities.length / 150, 0, 1)) * (season.key === "bloom" ? 1.15 : season.key === "resting" ? 0.9 : season.key === "dormant" ? 0.75 : 1);

  const some = (n: number) => Math.max(1, Math.round(n * detail));
  const haze = (spread: number): V3 => [gauss(form) * spread, gauss(form) * spread, gauss(form) * spread];
  // `stay`: it once kept a place in the other arrangements (a shell, a ring, far dust); the rest was the plant's alone.
  // `spent`: the draws its place there took (two for every point, more for a ring): still drawn, so the dust falls
  // exactly where it always has.
  const dust = (plant: V3, o: { color: V3; alpha: number; size?: number; born?: number; stay?: boolean; spent?: number; move?: V4 }) => {
    for (let k = 0, n = 2 + (o.spent ?? 0); k < n; k++) form();
    put(plant, { size: o.size ?? 1, alpha: Math.min(1, o.alpha * gain), born: o.born ?? 0, owner: -1, kind: FORM, color: o.color, only: !o.stay, move: o.move });
  };
  FIELDS.forEach((field, k) => {
    const color = hex(fieldHex(field));
    const pale = mix3(color, [1, 1, 1], 0.28);
    const alive = inField[k].length > 0;
    const since = alive ? Math.max(0, when(inField[k][0].publishedAt) - 0.015) : 0;
    for (let i = 0, n = some(alive ? 2800 : 1900); i < n; i++) {
      const [u, v] = [Math.pow(form(), 0.7), form() * 2 - 1];
      const [fa, fr] = [phiOf(k) + (form() - 0.5) * 1.1, 0.5 + 1.8 * form()];
      const fallen = season.key === "dormant" && i % 5 < 2; // a dormant plant has dropped some of each petal
      dust(fallen ? [fr * Math.cos(fa), Y0 + 0.004 + 0.01 * form(), fr * Math.sin(fa)] : petal(phiOf(k), u, v, open[k]), { color, alpha: alive ? 0.25 : 0.16, born: since, stay: true, spent: 3 });
    }
    // its veins, the rib down its middle, and its edge
    for (let vein = -3; vein <= 3; vein++) {
      if (vein === 0) continue;
      for (let i = 0, veins = some(alive ? 120 : 70); i < veins; i++) dust(petal(phiOf(k), form(), vein * 0.27 + gauss(form) * 0.014, open[k]), { color: pale, alpha: alive ? 0.34 : 0.19, born: since });
    }
    for (let i = 0, rib = some(alive ? 240 : 140); i < rib; i++) dust(petal(phiOf(k), form(), gauss(form) * 0.016, open[k]), { color: pale, alpha: alive ? 0.46 : 0.26, born: since });
    for (let i = 0, edge = some(alive ? 520 : 320); i < edge; i++) dust(petal(phiOf(k), Math.pow(form(), 0.6), (form() > 0.5 ? 1 : -1) * (0.985 + gauss(form) * 0.006), open[k]), { color: grow?.brightEdges ? mix3(pale, [1, 1, 1], 0.75) : pale, alpha: grow?.brightEdges ? 0.8 : alive ? 0.46 : 0.28, born: since });
    // a person's plant: the whorls inside the first, each turned and lifted, smaller, and made of fewer points
    for (const w of grow?.whorls.slice(1) ?? []) {
      const lifted = add(HEART, [0, w.lift, 0]);
      const inner = (u: number, v: number) => petalAt(phiOf(k) + w.turn, u, v, w.open, droop, lifted, w.length, grow?.petalWidth, grow?.sharp);
      for (let i = 0, n = some(1300 * w.length); i < n; i++) dust(inner(Math.pow(form(), 0.7), form() * 2 - 1), { color: mix3(color, [1, 1, 1], 0.12), alpha: alive ? 0.27 : 0.2 });
      for (let i = 0, rib = some(140); i < rib; i++) dust(inner(form(), gauss(form) * 0.016), { color: pale, alpha: 0.42 });
      for (let i = 0, edge = some(320); i < edge; i++) dust(inner(Math.pow(form(), 0.6), (form() > 0.5 ? 1 : -1) * (0.985 + gauss(form) * 0.006)), { color: grow?.brightEdges ? mix3(pale, [1, 1, 1], 0.75) : pale, alpha: grow?.brightEdges ? 0.75 : 0.42 });
    }
  });
  for (let i = 0, dome = some(1400); i < dome; i++) dust(add(HEART, mul(fib(i, dome * 2), (0.13 + 0.09 * form()) * (grow?.heart ?? 1))), { color: [1, 0.78, 0.25], alpha: 0.32, ...(i % 3 === 0 ? { stay: true, spent: 3 } : {}) });
  for (let i = 0, sepals = some(600); i < sepals; i++) {
    const [a, s] = [form() * TAU, form()];
    dust([HEART[0] + Math.cos(a) * (0.05 + 0.16 * s), HEART[1] - 0.16 + 0.2 * s * s, HEART[2] + Math.sin(a) * (0.05 + 0.16 * s)], { color: [0.45, 0.58, 0.2], alpha: 0.24 });
  }
  // (a person's plant: as many more points as its stem is longer and wider, and none of them thinned away)
  for (let i = 0, stem = some(grow ? 5000 * Math.sqrt(grow.stemWidth * ((Y1 - Y0) / (TOP - Y0))) : 5000); i < stem; i++) {
    if (grow) cores.add(size.length);
    const [y, a] = [lerp(Y0, Y1 + 0.02, form()), form() * TAU];
    const wide = 0.05 * (1 + 0.35 * (1 - (y - Y0) / (Y1 - Y0))) * (grow?.stemWidth ?? 1);
    const vessel = i % 5 === 0; // a few bright lines run the length of it
    const pith = i % 5 === 1; // and a brighter thread runs down the middle
    const at = vessel ? ((i % 4) / 4) * TAU + 0.6 * Math.sin(3 * y) : a;
    const out = pith ? wide * 0.22 * form() : wide;
    dust(add(axis(y), [out * Math.cos(at), 0, out * Math.sin(at)]), { color: vessel && grow?.goldVessels ? [1, 0.78, 0.28] : vessel || pith ? [0.62, 0.76, 0.36] : [0.42, 0.56, 0.24], alpha: vessel ? 0.6 : pith ? 0.5 : 0.3, size: 1.25, ...(i % 4 === 0 ? { stay: true, spent: 3 } : {}) });
  }
  const ROOT: V3 = [0.6, 0.53, 0.42];
  // one taproot straight down from the crown, with short side roots
  const tap = (s: number): V3 => [CROWN[0] + 0.07 * Math.sin(4.2 * s + 1) * s, Y0 - 0.02 - 2.0 * s * (grow?.depth ?? 1), CROWN[2] + 0.07 * Math.cos(3.1 * s) * s];
  for (let i = 0, n = some(1000); i < n; i++) {
    const s = Math.pow(form(), 0.85);
    dust(add(tap(s), haze(0.016 * (1 - 0.8 * s))), { color: mix3([0.55, 0.66, 0.34], ROOT, clamp(s * 3, 0, 1)), alpha: 0.42 * (1 - 0.55 * s), ...(i % 3 === 0 ? { stay: true, spent: 4 } : {}) });
  }
  for (let b = 0; b < 10; b++) {
    const [from, a, reach] = [0.12 + 0.07 * b + 0.04 * form(), GOLDEN * b + form(), 0.25 + 0.3 * form()];
    const start = tap(from);
    for (let i = 0, n = some(80); i < n; i++) {
      const s = form();
      dust(add([start[0] + Math.cos(a) * reach * s, start[1] - reach * (0.35 * s + 0.75 * s * s), start[2] + Math.sin(a) * reach * s], haze(0.004)), { color: ROOT, alpha: 0.24 * (1 - 0.5 * s) });
    }
  }
  // nine more spread from the crown, each with side roots, each side root with hairs (a person's plant: as many as
  // its level and their ideas give it, reaching further; \circuit's step down in right-angled stairs)
  const ROOTS = grow ? grow.roots : 9;
  const SIDES = grow ? grow.sideRoots : 6;
  const stairs = grow?.evolution === "circuit";
  for (let m = 0; m < ROOTS; m++) {
    const [a0, reach0, depth0, phase] = [(m / ROOTS) * TAU + form() * 0.5, 0.95 + 1.0 * form(), 1.1 + 0.8 * form(), form() * TAU];
    const [reach, depth] = [reach0 * (grow?.reach ?? 1), depth0 * (grow?.depth ?? 1)];
    const root = (s: number, turnBy = 0, shrink = 1): V3 => {
      if (stairs) {
        const steps = 4;
        const [k, f] = [Math.min(steps - 1, Math.floor(s * steps)), s * steps - Math.min(steps - 1, Math.floor(s * steps))];
        const rho = reach * shrink * ((k + Math.min(1, f * 2)) / steps);
        const az = a0 + turnBy;
        return [CROWN[0] + rho * Math.cos(az), Y0 - 0.02 - depth * shrink * ((k + Math.max(0, f * 2 - 1)) / steps), CROWN[2] + rho * Math.sin(az)];
      }
      const az = a0 + turnBy + 0.3 * Math.sin(s * 5 + phase) * s;
      const rho = reach * shrink * (1 - Math.pow(1 - s, 1.6));
      return [CROWN[0] + rho * Math.cos(az), Y0 - 0.02 - depth * shrink * Math.pow(s, 1.2), CROWN[2] + rho * Math.sin(az)];
    };
    for (let i = 0, n = some(800); i < n; i++) {
      const s = form();
      dust(add(root(s), haze(0.014 * (1 - 0.7 * s))), { color: ROOT, alpha: 0.34 * (1 - 0.35 * s), ...(i % 5 === 0 ? { stay: true, spent: 3 } : {}) });
    }
    for (let b = 0; b < SIDES; b++) {
      const [from, turnBy, shrink] = [0.2 + 0.55 * form(), (form() - 0.5) * 1.7, 0.45 + 0.35 * form()];
      const start = root(from);
      const end = root(1, turnBy, shrink + 0.5);
      const [wander, swing] = [form() * TAU, 0.03 + 0.05 * form()];
      const side = (s: number): V3 => {
        const at = mix3(start, [end[0], end[1] - 0.25, end[2]], s);
        const off = swing * Math.sin(s * 7 + wander) * s; // it wanders, and it sags
        return [at[0] + off * Math.cos(wander), at[1] - 0.1 * Math.sin(Math.PI * s), at[2] + off * Math.sin(wander)];
      };
      for (let i = 0, n = some(200); i < n; i++) {
        const s = form();
        dust(add(side(s), haze(0.006)), { color: ROOT, alpha: 0.25 * (1 - 0.4 * s) });
      }
      for (let h = 0; h < 3; h++) {
        const at = side(0.25 + 0.7 * form());
        const [a, long] = [form() * TAU, 0.1 + 0.2 * form()];
        for (let i = 0, n = some(45); i < n; i++) {
          const s = form();
          dust(add([at[0] + Math.cos(a) * long * 0.7 * s, at[1] - long * s * (0.55 + 0.45 * s), at[2] + Math.sin(a) * long * 0.7 * s], haze(0.003)), { color: ROOT, alpha: 0.17 * (1 - 0.5 * s) });
        }
      }
    }
  }
  for (let i = 0, soil = some(1300); i < soil; i++) {
    const [a, rho] = [form() * TAU, 0.12 + 2.3 * Math.sqrt(form())];
    dust([rho * Math.cos(a), Y0 + gauss(form) * 0.006, rho * Math.sin(a)], { color: [0.36, 0.44, 0.46], alpha: 0.085 * (1.25 - rho / 2.6), ...(i % 2 === 0 ? { stay: true, spent: 3 } : {}) });
  }

  if (grow) {
    const from = size.length;
    grown(grow);
    for (let i = from; i < size.length; i++) cores.add(i); // (what a level adds is never thinned away)
  }
  // A person's plant, grown to their level (lib/locus/levels.ts, Growth): leaves, branches with their flowers, thorns,
  // the aura, the power circle and the rings, the evolutions, the moods. All of it dots, like the rest; what moves
  // is moved by the shader (components/LocusMap.tsx: aMove), never by JavaScript each frame.
  function grown(g: Growth) {
    const r = rng(options.seed ?? 20261212);
    const go = (kind: number, phase: number, d: V3): V4 => [d[0], d[1], d[2], kind + (((phase % 1) + 1) % 1) * 0.999];
    const stemWide = (y: number) => 0.05 * (1 + 0.35 * (1 - (y - Y0) / (Y1 - Y0))) * g.stemWidth;
    const LEAF: V3 = [0.45, 0.62, 0.25];
    // leaves near the base
    for (let m = 0; m < g.leaves; m++) {
      const y = Y0 + 0.16 + ((Y1 - Y0) * 0.32 * (m + 0.5)) / Math.max(1, g.leaves);
      const a = GOLDEN * m * 2.1 + 0.4;
      const long = 0.42 + 0.14 * r();
      const rib = (t: number): V3 => add(axis(y), [Math.cos(a) * (stemWide(y) + long * t), 0.2 * Math.sin(Math.PI * t * 0.9) - 0.18 * t * t, Math.sin(a) * (stemWide(y) + long * t)]);
      for (let i = 0, n = some(300); i < n; i++) {
        const [t, v] = [r(), r() * 2 - 1];
        const mid = rib(t);
        const w = 0.12 * Math.sin(Math.PI * Math.pow(t, 0.8));
        dust([mid[0] - Math.sin(a) * v * w, mid[1] + 0.02 * v * v, mid[2] + Math.cos(a) * v * w], { color: LEAF, alpha: 0.3 });
      }
      for (let i = 0, n = some(50); i < n; i++) dust(rib(i / n), { color: mix3(LEAF, [1, 1, 1], 0.25), alpha: 0.5 });
    }
    // branches: one for each build of their work, ending in a small five-petalled rose (r = cos 5θ, the logo's) in
    // that work's field; before any, bare branches with closed buds. \circuit's go straight out, then straight up.
    g.branches.forEach((field, b) => {
      const y = Y0 + (Y1 - Y0) * (0.38 + (0.42 * (b + 0.5)) / g.branches.length);
      const a = GOLDEN * b * 2.6 + 1.1;
      const out = 0.55 + 0.25 * r();
      const start = add(axis(y), [Math.cos(a) * stemWide(y), 0, Math.sin(a) * stemWide(y)]);
      const elbow: V3 = add(start, [Math.cos(a) * out, 0, Math.sin(a) * out]);
      const end: V3 = g.evolution === "circuit" ? add(elbow, [0, 0.38, 0]) : add(start, [Math.cos(a) * out, 0.36, Math.sin(a) * out]);
      const path = (t: number): V3 => (g.evolution === "circuit" ? (t < 0.6 ? mix3(start, elbow, t / 0.6) : mix3(elbow, end, (t - 0.6) / 0.4)) : bezier(start, add(start, [Math.cos(a) * out * 0.45, 0.02, Math.sin(a) * out * 0.45]), add(end, [-Math.cos(a) * 0.12, -0.16, -Math.sin(a) * 0.12]), end, t));
      for (let i = 0, n = some(150); i < n; i++) {
        const t = i / n;
        dust(add(path(t), haze(0.006 * (1 - t))), { color: [0.5, 0.62, 0.3], alpha: 0.5 });
      }
      if (field) {
        const color = hex(fieldHex(field));
        for (let i = 0, n = some(220); i < n; i++) {
          const th = (i / n) * Math.PI;
          const rr = 0.14 * Math.cos(5 * th);
          dust(add(end, [rr * Math.cos(th + a), 0.035 * Math.abs(rr) / 0.14, rr * Math.sin(th + a)]), { color: mix3(color, [1, 1, 1], 0.15), alpha: 0.75, size: 1.3 });
        }
        for (let i = 0; i < 18; i++) dust(add(end, haze(0.012)), { color: [1, 0.86, 0.4], alpha: 0.85, size: 1.4 });
      } else for (let i = 0, n = some(60); i < n; i++) dust(add(end, [gauss(r) * 0.025, 0.02 + Math.abs(gauss(r)) * 0.04, gauss(r) * 0.025]), { color: [0.62, 0.74, 0.4], alpha: 0.6 });
    });
    // thorns: one for each referee report they wrote (at most 12), orange-red
    for (let n = 0; n < g.thorns; n++) {
      const y = Y0 + 0.25 + ((Y1 - Y0 - 0.5) * (n + 0.5)) / g.thorns;
      const a = GOLDEN * n * 3 + 0.3;
      const from = add(axis(y), [Math.cos(a) * stemWide(y), 0, Math.sin(a) * stemWide(y)]);
      const to = add(from, [Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15]);
      for (let i = 0; i < 14; i++) dust(mix3(from, to, i / 13), { color: [1, 0.42, 0.16], alpha: 0.9, size: lerp(1.7, 1, i / 13) });
    }
    // the aura (from \branch on): streaks of dots rising off the petal edges and the stem, fading as they go
    const AURA: Record<NonNullable<Growth["aura"]>, () => V3> = {
      white: () => [0.95, 0.96, 1],
      gold: () => [1, 0.78, 0.3],
      blue: () => [0.36, 0.62, 1],
      fields: () => hex(fieldHex(FIELDS[Math.floor(r() * FIELDS.length)])),
    };
    if (g.aura) {
      const picks = some({ 4: 110, 5: 150, 6: 190 }[g.level] ?? 110);
      for (let n = 0; n < picks; n++) {
        const k = Math.floor(r() * FIELDS.length);
        const from = r() < 0.65 ? petal(phiOf(k), 0.3 + 0.7 * r(), r() > 0.5 ? 0.98 : -0.98, open[k]) : add(axis(lerp(Y0 + 0.1, Y1, r())), [gauss(r) * 0.06, 0, gauss(r) * 0.06]);
        const flat = Math.hypot(from[0], from[2]) || 1;
        const [rise, drift, phase] = [0.45 + 0.5 * r(), 0.1 + 0.12 * r(), r()];
        const out: V3 = [(from[0] / flat) * drift, rise, (from[2] / flat) * drift];
        const color = g.aura === "fields" ? hex(fieldHex(FIELDS[k])) : AURA[g.aura]();
        for (let j = 0, m = 40 + Math.floor(r() * 50); j < m; j++) dust(from, { color, alpha: 0.5, size: 1.2, move: go(1, phase + j / m, out) });
      }
    }
    // the power circle (from \crown on): two rings of dots on the soil, which widen when the level goes up
    if (g.powerCircle) {
      const foot: V3 = [CROWN[0], Y0, CROWN[2]];
      for (const radius of [g.powerCircle, g.powerCircle + 0.14])
        for (let i = 0, n = some(560); i < n; i++) {
          const a = (i / n) * TAU;
          dust([CROWN[0] + radius * Math.cos(a), Y0 + 0.012, CROWN[2] + radius * Math.sin(a)], { color: [1, 0.8, 0.36], alpha: 0.55, size: 1.2, move: go(4, 0, foot) });
        }
    }
    // rings in orbit (\ascended): two tilted rings round the flower, each with a few bright dots
    const ring = (center: V3, radius: number, tilt: number, turn: number, n: number, color: V3, alpha: number, bright: number) => {
      const at = (t: number): V3 => {
        const [x, z] = [radius * Math.cos(t), radius * Math.sin(t)];
        const [y2, z2] = [-z * Math.sin(tilt), z * Math.cos(tilt)];
        return add(center, [x * Math.cos(turn) - z2 * Math.sin(turn), y2, x * Math.sin(turn) + z2 * Math.cos(turn)]);
      };
      for (let i = 0; i < n; i++) dust(at((i / n) * TAU + gauss(r) * 0.002), { color, alpha, size: 1.1 });
      for (let i = 0; i < bright; i++) {
        const t = r() * TAU;
        for (let j = 0; j < 8; j++) dust(add(at(t), haze(0.012)), { color: [1, 1, 1], alpha: 0.95, size: 2.6 });
      }
    };
    if (g.orbitRings) {
      ring(HEART, 2.1, 0.35, 0.3, some(900), [0.9, 0.92, 1], 0.4, 4);
      ring(HEART, 2.35, -0.35, -0.5, some(1000), [0.9, 0.92, 1], 0.35, 4);
    }
    // evolutions
    if (g.evolution === "proof") {
      // a gold rose, r = 0.6 cos 5θ, floating flat above the heart
      for (let i = 0, n = some(1100); i < n; i++) {
        const th = (i / n) * Math.PI;
        const rr = 0.6 * Math.cos(5 * th);
        dust(add(HEART, [rr * Math.cos(th), 0.34 + gauss(r) * 0.004, rr * Math.sin(th)]), { color: [1, 0.78, 0.26], alpha: 0.7, size: 1.2 });
      }
    }
    if (g.evolution === "canopy")
      for (let vine = 0; vine < 2; vine++) {
        const at = (t: number): V3 => {
          const y = Y0 + 0.08 + t * (Y1 - Y0 - 0.25);
          const a = t * 6 * Math.PI + vine * Math.PI;
          return add(axis(y), [Math.cos(a) * (stemWide(y) + 0.035), 0, Math.sin(a) * (stemWide(y) + 0.035)]);
        };
        for (let i = 0, n = some(520); i < n; i++) dust(at(i / n), { color: [0.5, 0.78, 0.36], alpha: 0.6, size: 1.1 });
        for (let l = 1; l < 9; l++) {
          const c = at(l / 9);
          const a = r() * TAU;
          for (let i = 0; i < 30; i++) {
            const t = r();
            dust(add(c, [Math.cos(a) * 0.09 * t, 0.03 * Math.sin(Math.PI * t), Math.sin(a) * 0.09 * t + gauss(r) * 0.01]), { color: [0.55, 0.8, 0.38], alpha: 0.55 });
          }
        }
      }
    if (g.evolution === "orbit")
      [0.48, 0.64, 0.8].forEach((radius, n) => ring(HEART, radius, 0.5 + 0.6 * n, n * 1.1, some(520), [0.55, 0.75, 1], 0.45, 2));
    // moods
    if (g.moods.dormant)
      // a few petal dots slowly fall
      for (let i = 0, n = some(180); i < n; i++) {
        const k = Math.floor(r() * FIELDS.length);
        const from = petal(phiOf(k), 0.4 + 0.6 * r(), r() * 2 - 1, open[k]);
        dust(from, { color: mix3(hex(fieldHex(FIELDS[k])), [0.6, 0.6, 0.6], 0.6), alpha: 0.5, size: 1.3, move: go(6, r(), [gauss(r) * 0.2, Y0 - from[1] + 0.02, gauss(r) * 0.2]) });
      }
    if (g.moods.fresh) {
      // the new paper: three rings ripple out across its petal
      const spot = paperSpot.get(g.moods.fresh);
      const k = spot?.k ?? 0;
      const centre = petal(phiOf(k), spot?.u ?? 0.56, spot?.v ?? 0, open[k]);
      const color = mix3(hex(fieldHex(FIELDS[k])), [1, 1, 1], 0.4);
      for (let ringNo = 0; ringNo < 3; ringNo++)
        for (let i = 0, n = 110; i < n; i++) {
          const a = (i / n) * TAU;
          dust(centre, { color, alpha: 0.9, size: 1.9, move: go(5, ringNo / 3, [Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42]) });
        }
    }
    if (g.moods.streak)
      // fireflies drift and blink round the plant
      for (let i = 0; i < 45; i++) {
        const a = r() * TAU;
        const at: V3 = add(HEART, [Math.cos(a) * (0.9 + 1.4 * r()), (r() - 0.6) * 1.8, Math.sin(a) * (0.9 + 1.4 * r())]);
        dust(at, { color: [0.86, 1, 0.48], alpha: 1, size: 6, move: go(2, r(), [0.16, 0.1, 0.16]) });
      }
    if (g.moods.trending)
      // a plume of sparks rising above the flower
      for (let i = 0, n = some(700); i < n; i++)
        dust(add(HEART, [gauss(r) * 0.12, 0.2, gauss(r) * 0.12]), { color: r() < 0.3 ? [1, 1, 1] : [1, 0.8, 0.34], alpha: 0.95, size: 2.4, move: go(1, r(), [gauss(r) * 0.3, 1 + 2.5 * r(), gauss(r) * 0.3]) });
    // a full plant with no next one yet: its seed falls, and rests on the soil beside it
    if (g.seed) {
      const from = add(HEART, [0.5, -0.1, 0.35]);
      const rest: V3 = [1.05, Y0 + 0.03, 0.7];
      for (let i = 0; i < 70; i++) dust(add(from, haze(0.025)), { color: [0.86, 0.66, 0.3], alpha: 0.9, size: 1.5, move: go(6, i / 70 / 8, [rest[0] - from[0], rest[1] - from[1], rest[2] - from[2]]) });
      for (let i = 0; i < 60; i++) dust(add(rest, haze(0.03)), { color: [0.86, 0.66, 0.3], alpha: 0.85, size: 1.5 });
    }
    // the level-up burst: sparks that only show while the flare is on
    if (g.burst)
      for (let i = 0, n = some(600); i < n; i++) dust(HEART, { color: r() < 0.5 ? [1, 1, 1] : [1, 0.8, 0.34], alpha: 1, size: 1.8, move: go(3, r(), mul(fib(i, n), 1.4 + 1.6 * r())) });
  }


  // ---- words on the map ----------------------------------------------------------------------------------------
  const counts = Object.fromEntries(KINDS.map((k) => [k.key, entities.filter((e) => e.kind === k.key).length])) as Record<Kind, number>;
  const labels: Record<Layout, LocusLabel[]> = {
    plant: [
      ...FIELDS.map((field, k): LocusLabel => ({ text: inField[k].length ? `${field.toLowerCase()} ${inField[k].length}` : field.toLowerCase(), at: add(petal(phiOf(k), 1.2, 0, open[k]), [0, 0.1, 0]), color: fieldHex(field), small: inField[k].length === 0 })),
      ...(counts.theorem ? [{ text: `the heart: ${counts.theorem} ${counts.theorem === 1 ? "theorem" : "theorems"}`, at: add(HEART, [0, 1.25, 0]) as V3, small: true }] : []),
      { text: "now", at: axis(Y1 - 0.14), small: true, aside: 32 },
      { text: short(first), at: axis(Y0 + 0.12), small: true, aside: 46 },
      { text: counts.idea ? `roots: ${counts.idea} ${counts.idea === 1 ? "idea" : "ideas"}` : "roots: ideas", at: [1.55, Y0 - 0.75, 0.4], small: true },
      ...problems.slice(0, 8).map((p): LocusLabel => ({ text: `problem ${p.no}${p.status === "open" ? "" : " ∎"}`, at: add(tipOf.get(p.ideaId) as V3, [0, -0.1, 0]), color: PROBLEM_COLORS[p.status], small: true })),
      ...entities
        .filter((e) => e.kind === "list")
        .slice(0, 4)
        .map((e): LocusLabel => ({ text: e.title.slice(0, 32), at: add(e.at.plant, [0, 0.09, 0]), color: "#9fd3a0", small: true })),
      ...data.journals.slice(0, 6).flatMap((j): LocusLabel[] => (ribOf.has(j.id) ? [{ text: j.name, at: (ribOf.get(j.id) as (s: number) => V3)(1.05), color: fieldHex(j.field), small: true }] : [])),
    ],
  };
  // A person's plant has a ceiling on its points (Growth.cap: about 60,000, half on a phone). Past it, points are
  // thinned evenly: the plant's still dust first, then the extra dots round each thing; what moves, and the bright
  // point each thing has, are all kept.
  if (grow && size.length > grow.cap) {
    const thinRng = rng((options.seed ?? 1) ^ 0x5eed);
    const classOf = (i: number) => (move[i * 4 + 3] >= 1 || cores.has(i) ? 0 : kindOf[i] === FORM ? 1 : 2);
    const tally = [0, 0, 0];
    for (let i = 0; i < size.length; i++) tally[classOf(i)]++;
    const room = Math.max(0, grow.cap - tally[0]);
    const things = Math.min(tally[2], Math.max(room * 0.45, room - tally[1]));
    const chance = [1, tally[1] ? Math.max(0, room - things) / tally[1] : 1, tally[2] ? things / tally[2] : 1];
    const keep: number[] = [];
    for (let i = 0; i < size.length; i++) if (thinRng() < chance[classOf(i)]) keep.push(i);
    const pick = (arr: number[], width: number) => {
      const out: number[] = new Array(keep.length * width);
      keep.forEach((i, j) => {
        for (let w = 0; w < width; w++) out[j * width + w] = arr[i * width + w];
      });
      arr.length = 0;
      for (const v of out) arr.push(v);
    };
    pick(P, 3);
    [size, alpha, born, spin, only, owner, owner2, kindOf].forEach((arr) => pick(arr, 1));
    pick(base, 3);
    pick(move, 4);
  }
  return {
    entities,
    count: size.length,
    ...(grow ? { move: new Float32Array(move) } : {}),
    pos: { plant: new Float32Array(P) },
    size: new Float32Array(size),
    alpha: new Float32Array(alpha),
    born: new Float32Array(born),
    spin: new Float32Array(spin),
    only: new Float32Array(only),
    owner: new Int32Array(owner),
    owner2: new Int32Array(owner2),
    kindOf: new Uint8Array(kindOf),
    base: new Float32Array(base),
    span: [first, last],
    months,
    labels,
    counts,
    season,
  };
}
