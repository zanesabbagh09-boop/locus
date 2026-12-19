// Where everything round the plant stands (view coordinates: x right, z away, as it's first seen; the plant at 0, 0).
// Set out in depth all round it, not in a row across the screen, so turning round the plant shows new things
// behind others: the pond in front on the right, a hive and the bench in front on the left, the cottage behind on
// the left with its well, the orchard in an arc behind on the right, the meadow out to the front left, great trees
// in a ring far behind, the windmill on its own hill behind on the right. The flower stays the biggest thing.
import type { P3 } from "../solid";

export const PLACE = {
  cottage: { x: -4.6, z: 2.4, yaw: -0.65 }, // (turned so its door faces the flower)
  well: { x: -6.6, z: 0.6 },
  bench: { x: -2.1, z: -1.9, yaw: 0.85 },
  hive: { x: -3.1, z: -0.7 },
  pond: { x: 3.3, z: -2.9, rx: 1.45, rz: 1.0 },
  meadow: { x: -7.5, z: -4.6 },
  mill: { x: 9.5, z: 12.5 },
};

// the orchard: an arc behind on the right, three deep, the trees not quite in line
export function orchardSlot(k: number): [number, number] {
  const a = 0.12 + 0.135 * k + 0.05 * Math.sin(k * 7.3);
  const rad = 4.6 + 1.35 * (k % 3) + 0.35 * Math.sin(k * 3.1);
  return [Math.cos(a) * rad, Math.sin(a) * rad];
}

// great trees: a ring far behind, alternately left and right of straight back
export function greatSlot(j: number): [number, number] {
  const side = j % 2 === 0 ? -1 : 1;
  const a = Math.PI / 2 + side * (0.32 + 0.3 * Math.floor(j / 2));
  const rad = 13 + 1.4 * (j % 3);
  return [Math.cos(a) * rad, Math.sin(a) * rad];
}

// the stream: from the pond's far edge, winding out to the front right
const STREAM: P3[] = Array.from({ length: 48 }, (_, i) => {
  const t = i / 47;
  const [dx, dz] = [0.62, -0.78];
  const wind = 0.9 * Math.sin(t * 9) * (0.4 + t);
  return [PLACE.pond.x + PLACE.pond.rx * 0.85 * dx + dx * t * 16 - dz * wind, 0, PLACE.pond.z + PLACE.pond.rz * 0.85 * dz + dz * t * 16 + dx * wind];
});
export const streamPath = STREAM;
// how far (x, z) is from the stream's middle, and how far along it (0…1) that nearest place is
export function streamNear(x: number, z: number): { d: number; t: number } {
  let best = Infinity;
  let at = 0;
  for (let i = 0; i < STREAM.length - 1; i++) {
    const [a, b] = [STREAM[i], STREAM[i + 1]];
    const [ux, uz] = [b[0] - a[0], b[2] - a[2]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz)));
    const d = Math.hypot(x - a[0] - ux * t, z - a[2] - uz * t);
    if (d < best) [best, at] = [d, (i + t) / (STREAM.length - 1)];
  }
  return { d: best, t: at };
}
