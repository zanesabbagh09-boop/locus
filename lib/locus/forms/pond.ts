// The pond: seen from above. Each paper is a lily pad, bigger the more it's been read; an idea is a small leaf
// floating beside the pad it builds on, or loose in its field's part of the water. The newest things send rings of
// dots rippling out across the water. People are fireflies over the pads they've written, their sittings are the
// rings a firefly leaves where it touched the water; journals are stones at the bank. The dust is the water (a
// faint shimmer), the ripples, and the reeds round the edge.
//
// "read": the map's data has no count of reads (lib/locus/data.ts reads none), so `read` below stands in for it with
// what it does have of people coming to a paper: upvotes, comments, margin notes, and what cites or builds on it.
// When reads are in LocusData, that one function is all that changes.
import { FIELDS, fieldHex } from "@/lib/fields";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, clamp, fieldAngle, fieldIndex, hash, kit, GOLDEN, MOVES, TAU } from "./kit";

const R = 2.95; // the bank
const WATER: V3 = [0.5, 0.68, 0.78];
const REED: V3 = [0.5, 0.64, 0.34];

const pond: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x706f6e64);
  const r = K.random;
  const notes = new Map<number, number>();
  for (const e of K.kinds.note) if (K.parent[e] >= 0) notes.set(K.parent[e], (notes.get(K.parent[e]) ?? 0) + 1);
  const joined = new Int32Array(K.E);
  for (const th of K.threads) joined[th.b]++;
  const read = (e: number) => K.ups(e) + K.talk(e) + (notes.get(e) ?? 0) + joined[e];

  // ---- the pads: the most read first, each as near its field's part of the water as there's room ----------------
  const papers = [...K.kinds.paper].sort((a, b) => read(b) - read(a) || K.things[a].date - K.things[b].date);
  const most = Math.max(1, ...papers.map(read));
  const room = Math.min(1, 5.2 / Math.sqrt(Math.max(1, papers.length))); // more pads, smaller pads
  const sizeOf = (e: number) => (0.1 + 0.3 * Math.sqrt(read(e) / most)) * clamp(room, 0.42, 1);
  const pads: { e: number; x: number; z: number; w: number }[] = [];
  const free = (x: number, z: number, w: number, gap: number) => Math.hypot(x, z) + w < R - 0.12 && pads.every((p) => Math.hypot(p.x - x, p.z - z) > p.w + w + gap);
  const settle = (e: number, w: number, a0: number, out0: number, gap = 0.035) => {
    for (let n = 0; n < 900; n++) {
      const [out, a] = [0.09 * Math.sqrt(n), n * GOLDEN];
      const [x, z] = [out0 * Math.cos(a0) + out * Math.cos(a), out0 * Math.sin(a0) + out * Math.sin(a)];
      if (free(x, z, w, gap)) return pads.push({ e, x, z, w }), pads[pads.length - 1];
    }
    const a = hash(e) * TAU; // (no room left: among the others)
    pads.push({ e, x: R * 0.5 * Math.cos(a), z: R * 0.5 * Math.sin(a), w });
    return pads[pads.length - 1];
  };
  const padOf = new Map<number, (typeof pads)[number]>();
  for (const e of papers) padOf.set(e, settle(e, sizeOf(e), fieldAngle(fieldIndex(K.things[e].field)), R * 0.56));
  for (const e of papers) {
    const p = padOf.get(e) as (typeof pads)[number];
    const notch = hash(e * 7) * TAU; // a lily pad has a slit to its middle
    const open = 0.3;
    const round = (u: number) => notch + open / 2 + u * (TAU - open);
    K.stand(e, p.x, 0.012, p.z);
    K.each(e, (j, m, i) => {
      const part = j / m;
      let [out, a] = [0, 0];
      if (part < 0.34) [out, a] = [p.w * (1 + 0.012 * bell(i)), round(hash(i * 3))]; // its rim
      else if (part < 0.42) [out, a] = [p.w * hash(i * 3), hash(i) < 0.5 ? notch + open / 2 : notch - open / 2]; // the slit's two edges
      else if (part < 0.66) [out, a] = [p.w * Math.pow(hash(i * 3), 0.8), round(((j % 9) + 0.5) / 9)]; // its veins
      else [out, a] = [p.w * Math.sqrt(hash(i * 3)), round(hash(i * 3 + 1))];
      K.put(i, p.x + out * Math.cos(a), 0.012 + 0.02 * (out / p.w) ** 2, p.z + out * Math.sin(a));
    });
  }
  for (const e of K.kinds.idea) {
    const by = K.parent[e] >= 0 ? padOf.get(K.parent[e]) : undefined;
    const w = 0.045 * clamp(room, 0.6, 1);
    const p = by ? settle(e, w, Math.atan2(by.z, by.x) + (hash(e * 3) - 0.5) * 0.5, Math.hypot(by.x, by.z) + (by.w + w + 0.02) * (hash(e) < 0.5 ? 1 : -1), 0.012) : settle(e, w, fieldAngle(fieldIndex(K.things[e].field)) + (hash(e * 5) - 0.5) * 0.7, R * (0.3 + 0.55 * hash(e * 11)), 0.012);
    K.stand(e, p.x, 0.012, p.z);
    K.each(e, (j, m, i) => {
      const [out, a] = [p.w * (j < m * 0.5 ? 1 : Math.sqrt(hash(i * 3))), hash(i * 3 + 1) * TAU];
      K.put(i, p.x + out * Math.cos(a), 0.012, p.z + out * Math.sin(a));
    });
  }

  // ---- the water, the bank ---------------------------------------------------------------------------------------
  for (let i = 0, n = K.share(0.24); i < n; i++) {
    // a shimmer: short broken lines, all running the same way, as light lies on water
    const [a, out] = [r() * TAU, R * Math.sqrt(r())];
    const [x, z] = [out * Math.cos(a), out * Math.sin(a)];
    const line = Math.round(z * 26) / 26 + 0.004 * bell(i);
    const lit = 0.5 + 0.5 * Math.sin(x * 2.1 + line * 9) * Math.sin(line * 3.3 + 1);
    if (Math.hypot(x, line) > R) continue;
    K.speck(x, 0, line, 1, 0.07 + 0.3 * lit * lit, 0, WATER);
  }
  for (let i = 0, n = K.share(0.1); i < n; i++) {
    const a = r() * TAU;
    const out = R * (1 + 0.014 * bell(i) + 0.03 * Math.sin(5 * a) + 0.015 * Math.sin(11 * a + 1));
    K.speck(out * Math.cos(a), 0, out * Math.sin(a), 1.1, 0.36, 0, [0.7, 0.72, 0.62]);
  }
  const perReed = 7;
  for (let reed = 0, n = Math.floor(K.share(0.22) / perReed); reed < n; reed++) {
    const a = r() * TAU;
    const clump = 0.5 + 0.5 * Math.sin(a * 7 + 1) * Math.sin(a * 3);
    if (r() > 0.25 + 0.75 * clump) continue;
    const out = R * (1.0 + 0.03 * Math.sin(5 * a)) + 0.02 + 0.3 * r() * r();
    const [tall, lean] = [0.14 + 0.36 * r() * clump, r() * TAU];
    for (let j = 0; j < perReed; j++) {
      const u = j / (perReed - 1);
      const i = K.speck(out * Math.cos(a) + 0.07 * u * u * Math.cos(lean), tall * u, out * Math.sin(a) + 0.07 * u * u * Math.sin(lean), 1, 0.2 + 0.2 * u, 0, REED);
      if (i >= 0 && j > 1) K.moving(i, MOVES.sway, a / TAU, 0.02 * u * u, 0, 0.012 * u * u);
    }
  }

  // ---- ripples: from the newest things ---------------------------------------------------------------------------
  const afloat = [...papers, ...K.kinds.idea].sort((a, b) => K.things[b].date - K.things[a].date);
  const newest = afloat.slice(0, clamp(Math.round(afloat.length / 7), 1, 7));
  const rings = 3;
  const perRing = newest.length ? Math.floor(K.share(0.3) / (newest.length * rings)) : 0;
  newest.forEach((e, n) => {
    const c = K.where(e);
    const reach = 0.75 - 0.06 * n; // the newest of all goes furthest
    const start = (padOf.get(e)?.w ?? 0.05) + 0.02;
    for (let ring = 0; ring < rings; ring++)
      for (let i = 0; i < perRing; i++) {
        const a = (i / perRing) * TAU + ring;
        const j = K.speck(c[0] + start * Math.cos(a), 0.004, c[2] + start * Math.sin(a), 1.1, 0.62, K.when(e), [0.86, 0.93, 0.96]);
        if (j >= 0) K.moving(j, MOVES.ripple, hash(e * 13) + ring / rings, reach * Math.cos(a), 0, reach * Math.sin(a));
      }
  });

  // ---- fireflies, the rings they leave, the stones ---------------------------------------------------------------
  const above = new Map<number, V3>();
  K.kinds.person.forEach((e, n) => {
    const theirs = pads.filter((p) => K.things[p.e].authorId === K.things[e].authorId && K.things[p.e].kind === "paper");
    const a = n * GOLDEN;
    let [x, z] = [R * 0.8 * Math.cos(a), R * 0.8 * Math.sin(a)];
    if (theirs.length) {
      [x, z] = [0, 0];
      for (const p of theirs) [x, z] = [x + p.x / theirs.length, z + p.z / theirs.length];
      [x, z] = [x + 0.1 * Math.cos(a), z + 0.1 * Math.sin(a)];
    }
    const y = 0.5 + 0.5 * hash(e * 3);
    above.set(e, [x, y, z]);
    K.stand(e, x, y, z);
    K.blob(e, 0.035);
    K.all(e, (i) => K.moving(i, MOVES.firefly, hash(e * 17), 0.16, 0.07, 0.16));
  });
  const touched = new Map<number, number>();
  for (const e of K.kinds.sitting) {
    const who = K.parent[e];
    const c = (who >= 0 ? above.get(who) : undefined) ?? [0, 0, 0];
    const n = touched.get(who) ?? 0;
    touched.set(who, n + 1);
    const [a, out] = [n * GOLDEN + hash(who * 3) * TAU, 0.16 + 0.07 * Math.sqrt(n)];
    const [x, z, w] = [c[0] + out * Math.cos(a), c[2] + out * Math.sin(a), 0.035];
    K.stand(e, x + w, 0.006, z);
    K.each(e, (j, m, i) => K.put(i, x + w * Math.cos((j / m) * TAU), 0.006, z + w * Math.sin((j / m) * TAU)));
  }
  K.kinds.journal.forEach((e, n) => {
    const a = fieldAngle(fieldIndex(K.things[e].field)) + 0.2 + 0.13 * (n % 3);
    K.stand(e, R * 1.07 * Math.cos(a), 0.05, R * 1.07 * Math.sin(a));
    K.blob(e, 0.07, 0.5);
  });
  K.arcs(0.1, 0, { alpha: 0.8 });

  // ---- words: the fields round the bank, and where the water's moving --------------------------------------------
  const counts = FIELDS.map(() => 0);
  for (const e of papers) counts[fieldIndex(K.things[e].field)]++;
  const labels: LocusLabel[] = FIELDS.flatMap((f, k): LocusLabel[] => (counts[k] ? [{ text: `${f.toLowerCase()} ${counts[k]}`, at: [R * 1.17 * Math.cos(fieldAngle(k)), 0.1, R * 1.17 * Math.sin(fieldAngle(k))], color: fieldHex(f) }] : []));
  if (newest.length) labels.push({ text: newest.length === 1 ? "the newest" : `the ${newest.length} newest: ripples`, at: [K.where(newest[0])[0], 0.1, K.where(newest[0])[2] - 0.5], small: true });
  return K.done(labels, { target: [0, 0, 0], dist: 11.6, pitch: 1.12 }, 3.45);
};
export default pond;
