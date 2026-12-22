// A cloud: points of light as components/dots/Cloud.tsx draws them, and the things some of them belong to. Discover's
// (fieldModel.ts) and /about's rose (roseModel.ts) are made of these. The same points can be set out in more than one
// way (its shapes): the first is the one it opens in, and every point travels from one to the next.
import { FOCAL } from "@/lib/locus/gl";
import type { V3 } from "@/lib/locus/map/sculpt";

export const CLOUD_DIST = 6; // how far back a cloud is seen from…
export const CLOUD_HALF = CLOUD_DIST / FOCAL; // …so what's in view is ±CLOUD_HALF high, and ±CLOUD_HALF × aspect wide

export type CloudLabel = { text: string; at: V3; color: string };
export type CloudShape = {
  pos: Float32Array; // 3 a point: where it is
  look: Float32Array; // 2 a point: its size, how bright
  at: Float32Array; // 3 a thing: where it's pointed at, and named from
  labels: CloudLabel[];
};
export type CloudModel<Name extends string = string> = {
  count: number; // points
  color: Float32Array; // 3 a point
  sway: Float32Array; // 4 a point: which way it sways, and when (0: it keeps still; else 1 + its place in the swing)
  owner: Int32Array; // 1 a point: the thing it's part of (-1: dust, nobody's)
  things: { id: string; title: string }[];
  shapes: Record<Name, CloudShape>;
};
