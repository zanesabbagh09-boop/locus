// How a trunk is seen: turned about its middle, tilted toward you (its near edge is the lower one), through a lens. From a
// point of it to a point on the screen, and back.
import type { Trunk } from "./rings.ts";

export type Seen = {
  x: number; // where its middle is, px from the top left
  y: number;
  zoom: number;
  turn: number; // radians, counterclockwise
  tilt: number; // radians: 0 is from straight above
  far: number; // how far off the eye is, in the trunk's own px
};
export const TILT = (20 * Math.PI) / 180;
export const STEEPEST = (74 * Math.PI) / 180;
const LENS = 3.2; // the eye is this many of its radiuses off: near enough that the near edge is a little bigger
export const farOf = (trunk: Trunk) => LENS * trunk.radius;

export function place({ x, y, zoom, turn, tilt, far }: Seen, px: number, py: number): [x: number, y: number, near: number] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [across, up] = [px * c - py * s, px * s + py * c];
  const near = far / (far + up * Math.sin(tilt)); // over 1: nearer than its middle
  return [x + zoom * near * across, y - zoom * near * up * Math.cos(tilt), near];
}

// (null: over the edge of the world, above where a very tilted one ends)
export function unplace({ x, y, zoom, turn, tilt, far }: Seen, sx: number, sy: number): [px: number, py: number] | null {
  const [u, v] = [(sx - x) / zoom, (y - sy) / zoom];
  const under = far * Math.cos(tilt) - v * Math.sin(tilt);
  if (under <= 1e-6) return null;
  const up = (v * far) / under;
  const across = (u * (far + up * Math.sin(tilt))) / far;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return [across * c + up * s, up * c - across * s];
}

// How far above and below its middle a trunk of this radius is drawn.
export function reaches(radius: number, { tilt, far, zoom }: Pick<Seen, "tilt" | "far" | "zoom">): [above: number, below: number] {
  const [flat, deep] = [radius * Math.cos(tilt) * zoom, radius * Math.sin(tilt)];
  return [(flat * far) / (far + deep), (flat * far) / (far - deep)];
}
