// /about's rose: a locus drawn the way the word means it, every point that fits a rule, as a dense cloud of light (as
// the old \locus plant's flower was, and as Discover's cloud is drawn). 240 bright points, each a core, a soft glow
// and a little fuzz, in the eight field colors; thousands of fine points of dust along the curve; a faint haze. The
// same points under three rules: r = cos 5θ (the site's mark: the model's own arrangement), r = 1 and r = |cos 4θ|
// (eight petals, one a field). Every point keeps its place along the curve, so changing the rule moves each one to
// where the new rule puts it (components/LocusMap.tsx, mode "field": it leans toward the pointer, the dust drifts).
import { FIELDS, fieldHex } from "@/lib/fields";
import { FORM, type LocusLabel, type LocusModel, type V3 } from "@/lib/locus/model";
import type { FormShape } from "@/lib/locus/shape";

export const ROSE_DIST = 6; // how far back it's seen from (as Discover's cloud: ±2.5 high in view)
export const ROSE_STARS = 240;
const R = 2.05; // the curve's reach
const TAU = Math.PI * 2;

export type RoseForm = "rose" | "circle" | "petals";

// The curve under each rule, at s in [0, 1): a point and the way out from it (for spreading dust off the curve).
function curve(form: RoseForm, s: number): { p: [number, number]; n: [number, number] } {
  const at = (u: number): [number, number] => {
    if (form === "circle") {
      const t = TAU * u;
      return [R * Math.cos(t), R * Math.sin(t)];
    }
    if (form === "rose") {
      const t = Math.PI * u; // (an odd rose is traced once as θ goes from 0 to π: lib/locusMark.ts)
      const r = R * Math.cos(5 * t);
      return [r * Math.cos(t), r * Math.sin(t)];
    }
    const t = TAU * u;
    const r = R * Math.abs(Math.cos(4 * t));
    return [r * Math.cos(t), r * Math.sin(t)];
  };
  const p = at(s);
  const q = at(s + 1e-4);
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const len = Math.hypot(dx, dy) || 1;
  return { p, n: [-dy / len, dx / len] };
}

// Where the k-th of n points along a curve sits (the petals' rule: each field in its own petal, as /about's legend).
const along = (form: RoseForm, i: number, n: number) => (form === "petals" ? petalPlace(i, n) : (i + 0.5) / n);
// (in the petals form, the curve from s to s + 1/8 is one petal, centred on a multiple of 45°; petal 0 points up)
function petalPlace(i: number, n: number) {
  const f = fieldOfIndex(i, n);
  const inPetal = ((i * 8) % n) / n; // 0…1 through its petal
  const centre = Math.PI / 2 - (f * Math.PI) / 4; // petal f's middle (clockwise from the top)
  const t = centre + (inPetal - 0.5) * (Math.PI / 4) * 0.98;
  return (((t / TAU) % 1) + 1) % 1;
}
// Each point's field: eight runs, each one field (in the petals form, a petal).
const fieldOfIndex = (i: number, n: number) => Math.min(7, Math.floor((i * 8) / n));

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildRose({ phone = false, day = false }: { phone?: boolean; day?: boolean } = {}): { model: LocusModel; shapes: Record<"circle" | "petals", FormShape> } {
  const r = mulberry(5);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
  const rgb = FIELDS.map((f) => {
    const h = fieldHex(f);
    return [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
  });
  const fuzzOf = phone ? 3 : 6; // (a phone draws half the points)
  const dust = phone ? 8000 : 16000;
  const haze = phone ? 350 : 700;
  const count = ROSE_STARS * (4 + fuzzOf) + dust + haze;
  const forms: RoseForm[] = ["rose", "circle", "petals"];
  const pos = forms.map(() => new Float32Array(count * 3));
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const base = new Float32Array(count * 3);
  const move = new Float32Array(count * 4);
  const kindOf = new Uint8Array(count);
  let n = 0;
  const put = (where: (form: RoseForm) => V3, s: number, a: number, color: number[], moves: boolean, kind: number) => {
    forms.forEach((form, k) => pos[k].set(where(form), n * 3));
    size[n] = s;
    alpha[n] = a;
    base.set(color, n * 3);
    kindOf[n] = kind;
    if (moves) move.set([gauss() * 0.06, gauss() * 0.045, 0, 9 + r() * 0.999], n * 4); // (a slow sway, its own way: the renderer's move 9)
    n++;
  };

  // ---- the 240: a core, three soft glows, a little fuzz ----
  for (let i = 0; i < ROSE_STARS; i++) {
    const f = fieldOfIndex(i, ROSE_STARS);
    const z = gauss() * 0.08;
    const at = (form: RoseForm): V3 => {
      const { p } = curve(form, along(form, i, ROSE_STARS));
      return [p[0], p[1], z];
    };
    // (as Discover draws a paper; on white a wide glow reads as a smudge: there it's a tight ring round a larger core)
    put(at, day ? 10.5 : 8, 1, day ? rgb[f] : rgb[f].map((v) => v + (1 - v) * 0.25), false, 0);
    for (let k = 1; k <= 3; k++) put(at, day ? 12 + 4 * k : 11 + 6 * k, day ? 0.085 : 0.12, rgb[f], false, 0);
    for (let k = 0; k < fuzzOf; k++) {
      const o: V3 = [gauss() * 0.045, gauss() * 0.045, gauss() * 0.045];
      put((form) => {
        const a = at(form);
        return [a[0] + o[0], a[1] + o[1], a[2] + o[2]];
      }, 2.2 + 1.4 * r(), 0.34 + 0.3 * r(), rgb[f], true, 0);
    }
  }
  // ---- the dust: the petals filled, thick at the curve and thinning toward the middle, each speck in the field of
  // the stretch of curve it's under (as the old plant's flower was a body of points, not a line) ----
  for (let d = 0; d < dust; d++) {
    const i = r() * ROSE_STARS;
    const f = fieldOfIndex(Math.floor(i), ROSE_STARS);
    const edge = r() < 0.5;
    const u = edge ? Math.min(1.05, 1 - Math.abs(gauss()) * 0.07) : Math.sqrt(r()) * 0.96; // (how far out toward the curve)
    const off = gauss() * 0.025;
    const z = gauss() * (edge ? 0.1 : 0.22) * (0.4 + u);
    put(
      (form) => {
        const { p, n: nv } = curve(form, along(form, i, ROSE_STARS));
        return [p[0] * u + nv[0] * off, p[1] * u + nv[1] * off, z];
      },
      edge ? 1.7 + 2.8 * r() * r() : 1.5 + 2 * r() * r(),
      (edge ? 0.25 + 0.45 * r() : 0.16 + 0.36 * r()) * (day ? 0.62 : 1), // (on white the dust is fainter, so the 240 stand out of it)
      rgb[f].map((v) => v + (1 - v) * 0.12 * r()),
      true,
      FORM,
    );
  }
  // ---- a faint haze through all of it ----
  for (let h = 0; h < haze; h++) {
    const a = TAU * r();
    const rr = Math.sqrt(r()) * R * 1.25;
    const p: V3 = [rr * Math.cos(a), rr * Math.sin(a), gauss() * 0.6];
    put(() => p, 1.5 + 1.3 * r(), (0.13 + 0.17 * r()) * (day ? 0.62 : 1), [0.74, 0.76, 0.82], true, FORM);
  }

  const none: LocusLabel[] = [];
  const model: LocusModel = {
    entities: [],
    count,
    pos: { home: pos[0] },
    size,
    alpha,
    born: new Float32Array(count),
    spin: new Float32Array(count),
    only: new Float32Array(count),
    owner: new Int32Array(count).fill(-1),
    owner2: new Int32Array(count).fill(-1),
    kindOf,
    base,
    span: [0, 1],
    months: [],
    labels: { home: none },
    counts: {} as LocusModel["counts"],
    move,
  };
  const look = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) look.set([size[i], alpha[i], 0], i * 3);
  const shapeOf = (k: number): FormShape => ({ pos: pos[k], at: new Float32Array(0), look, move, tint: null, labels: none, camera: { target: [0, 0, 0], dist: ROSE_DIST, pitch: 0 }, wide: R * 1.1 });
  return { model, shapes: { circle: shapeOf(1), petals: shapeOf(2) } };
}
