// Tree rings: a trunk seen from above. One ring for each month, the oldest at the pith; a busy month lays down a
// thicker ring. Each paper is a knot on its month's ring, at its field's angle (the fields keep the places their
// petals have on the plant); an idea is a pin knot beside them, a journal a burl. People stand round the bark, and
// their sittings line up along the ray that runs in from them. The dust is the wood: the bright line that ends each
// ring, the grain inside it, the rays, the bark.
import { FIELDS, fieldHex } from "@/lib/fields";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, byField, clamp, fieldAngle, fieldIndex, fieldRgb, hash, kit, lerp, TAU } from "./kit";

const R = 2.7; // the last ring's outer edge
const PITH = 0.1;
const LATE: V3 = [0.98, 0.83, 0.56]; // the line that ends a ring
const GRAIN: V3 = [0.8, 0.62, 0.4];
const BARK: V3 = [0.55, 0.42, 0.3];

const rings: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x72696e67);
  const months = model.months.length ? model.months : [{ t: 0, label: "", count: 0 }];
  const M = months.length;
  // how wide each ring is: a share of the trunk, more for a busy month
  const weight = months.map((m) => 1 + 0.85 * Math.sqrt(m.count));
  const total = weight.reduce((a, b) => a + b, 0);
  const edge = [PITH]; // edge[m] … edge[m + 1]: ring m
  for (let m = 0; m < M; m++) edge.push(edge[m] + ((R - PITH) * weight[m]) / total);
  const monthOf = (t: number) => {
    let m = 0;
    while (m + 1 < M && months[m + 1].t <= t) m++;
    return m;
  };
  const radius = (t: number) => {
    const m = monthOf(t);
    const until = m + 1 < M ? months[m + 1].t : 1;
    return lerp(edge[m], edge[m + 1], clamp((t - months[m].t) / Math.max(1e-6, until - months[m].t), 0, 1) * 0.86 + 0.07);
  };
  // a trunk isn't round: every ring has the same slow wobble
  const wobble = (a: number) => 1 + 0.034 * Math.sin(3 * a + 0.7) + 0.017 * Math.sin(5 * a + 2.1) + 0.008 * Math.sin(11 * a + 4);
  const P = (r: number, a: number, y = 0): V3 => [r * wobble(a) * Math.cos(a), y, r * wobble(a) * Math.sin(a)];
  const r = K.random;

  // ---- the wood ---------------------------------------------------------------------------------------------
  const around = edge.slice(1).reduce((a, b) => a + b, 0);
  const lines = K.share(0.4);
  for (let m = 0; m < M; m++)
    for (let i = 0, n = Math.round((lines * edge[m + 1]) / around); i < n; i++) {
      const p = P(edge[m + 1] + bell(i + m * 977) * 0.0035, r() * TAU);
      K.speck(p[0], 0, p[2], 1.1, 0.62, months[m].t, LATE);
    }
  const grain = K.share(0.3);
  for (let m = 0; m < M; m++) {
    const [a, b] = [edge[m], edge[m + 1]];
    const fine = Math.max(1, Math.round((b - a) / 0.045)); // the faint lines inside a ring: more in a wide one
    for (let i = 0, n = Math.round((grain * (b * b - a * a)) / (R * R - PITH * PITH)); i < n; i++) {
      const p = P(a + ((b - a) * (Math.floor(r() * fine) + 0.5)) / fine + bell(i * 3 + m) * 0.003, r() * TAU);
      K.speck(p[0], 0, p[2], 1, 0.2, months[m].t, GRAIN);
    }
  }
  // rays from the pith to the bark, each as old as the ring it crosses
  for (let ray = 0, n = K.share(0.05), rays = 28; ray < rays; ray++) {
    const a = (ray / rays) * TAU + 0.3 * r();
    for (let i = 0; i < n / rays; i++) {
      const t = Math.pow(r(), 0.8);
      const p = P(lerp(PITH, R, t), a + bell(i + ray * 131) * 0.002);
      K.speck(p[0], 0, p[2], 1, 0.16, months[Math.min(M - 1, edge.findIndex((x) => x > lerp(PITH, R, t)) - 1)]?.t ?? 0, GRAIN);
    }
  }
  for (let i = 0, n = K.share(0.015); i < n; i++) {
    const p = P(PITH * Math.sqrt(r()) * 0.9, r() * TAU);
    K.speck(p[0], 0, p[2], 1.2, 0.5, 0, LATE);
  }
  // the bark: a bright line where the wood stops, then rough plates
  for (let i = 0, n = K.share(0.05); i < n; i++) {
    const p = P(R + 0.035 + bell(i) * 0.004, r() * TAU);
    K.speck(p[0], 0, p[2], 1.15, 0.55, 0, BARK);
  }
  for (let i = 0, n = K.share(0.15); i < n; i++) {
    const a = r() * TAU;
    const plate = 0.5 + 0.5 * Math.sin(a * 46 + 3 * Math.sin(a * 7)); // (ridges and furrows)
    const p = P(R + 0.07 + (0.06 + 0.13 * plate) * Math.pow(r(), 1.3), a);
    K.speck(p[0], 0.01 * plate, p[2], 1.1, 0.16 + 0.3 * plate, 0, BARK);
  }
  // a tick outside the bark for each field
  const fields = byField(K);
  FIELDS.forEach((_, k) => {
    const color = fieldRgb(k);
    for (let i = 0, n = Math.floor(K.share(0.02) / FIELDS.length); i < n; i++) {
      const p = P(R + 0.34 + 0.12 * r(), fieldAngle(k) + bell(i + k * 53) * 0.004);
      K.speck(p[0], 0, p[2], 1.2, fields[k].length ? 0.7 : 0.3, 0, color);
    }
  });

  // ---- what people made -------------------------------------------------------------------------------------
  for (const e of K.kinds.paper) {
    const a = fieldAngle(fieldIndex(K.things[e].field)) + (hash(e * 17 + 3) - 0.5) * 0.42;
    const c = P(radius(K.when(e)), a, 0.02);
    K.stand(e, c[0], c[1], c[2]);
    // a knot: a few small ovals inside each other, longer along the ring
    const wide = clamp(0.045 + 0.005 * Math.sqrt(K.points(e)), 0.05, 0.15);
    K.each(e, (j, _, i) => {
      const [turn, out] = [hash(i * 5 + 1) * TAU, (wide * (1 + Math.floor(hash(i * 5 + 2) * 3))) / 3 + bell(i) * 0.004];
      const [along, across] = [out * 1.4 * Math.cos(turn), out * Math.sin(turn)];
      K.put(i, c[0] - Math.sin(a) * along + Math.cos(a) * across, 0.02 + 0.012 * hash(i), c[2] + Math.cos(a) * along + Math.sin(a) * across);
    });
  }
  for (const e of K.kinds.idea) {
    const side = hash(e * 29 + 1) < 0.5 ? -1 : 1;
    const c = P(radius(K.when(e)), fieldAngle(fieldIndex(K.things[e].field)) + side * (0.24 + 0.13 * hash(e * 29 + 2)), 0.02);
    K.stand(e, c[0], c[1], c[2]);
    K.blob(e, 0.026, 0.25);
  }
  for (const e of K.kinds.journal) {
    const c = P(radius(K.when(e)), fieldAngle(fieldIndex(K.things[e].field)) + (hash(e * 7) - 0.5) * 0.1, 0.03);
    K.stand(e, c[0], c[1], c[2]);
    K.blob(e, 0.06, 0.2);
  }
  const people = K.kinds.person;
  people.forEach((e, n) => {
    const a = (n / Math.max(1, people.length)) * TAU + 0.2;
    const c = P(R + 0.62 + 0.16 * (n % 2), a, 0.03);
    K.stand(e, c[0], c[1], c[2]);
    K.blob(e, 0.045);
    for (const s of K.things[e].links) {
      if (K.things[s].kind !== "sitting") continue;
      const at = P(radius(K.when(s)), a, 0.02);
      K.stand(s, at[0], at[1], at[2]);
      K.blob(s, 0.018, 0.3);
    }
  });
  K.arcs(0.16, 0.1);

  // ---- words ------------------------------------------------------------------------------------------------
  const ray = fieldAngle(0) - Math.PI / FIELDS.length; // between two fields
  const step = Math.ceil(M / 12);
  const labels: LocusLabel[] = [
    ...months.flatMap((m, k): LocusLabel[] => (m.label && (M - 1 - k) % step === 0 ? [{ text: m.label, at: P((edge[k] + edge[k + 1]) / 2, ray, 0.02), small: true }] : [])),
    ...FIELDS.map((field, k): LocusLabel => ({ text: fields[k].length ? `${field.toLowerCase()} ${fields[k].length}` : field.toLowerCase(), at: P(R + 0.68, fieldAngle(k), 0.02), color: fieldHex(field), small: fields[k].length === 0 })),
  ];
  return K.done(labels, { target: [0, 0, 0], dist: 10.4, pitch: 1.3 }, 3.5);
};
export default rings;
