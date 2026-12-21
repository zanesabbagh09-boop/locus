// A locus model: points of light as the map draws them (components/LocusMap.tsx), and the things they belong to.
// Made by \locus's map of what you write (lib/locus/map/draw.ts), discover's cloud (lib/dots/fieldModel.ts) and
// /about's rose (lib/locus/rose.ts).

export type V3 = [number, number, number];
// How a point moves: [dx, dy, dz, kind + phase] (components/LocusMap.tsx: aMove).
export type V4 = [number, number, number, number];
export type Layout = "home"; // the one arrangement a model is built in (the dot kit's Field adds its own, lib/locus/shape.ts)
export type Kind = "paper" | "theorem" | "idea" | "problem" | "journal" | "person" | "report" | "note" | "sitting" | "list" | "topic";
export const KIND_COUNT = 11;
export const THREAD = KIND_COUNT; // a thread between two things
export const FORM = KIND_COUNT + 1; // dust: the shape of the whole, nobody's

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
  at: Record<Layout, V3>; // where it is
  spin: number; // radians a second round the vertical (0: still)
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
  only: Float32Array; // 1: part of the model's own shape (another arrangement, as the dot kit's Field has, fades it out)
  owner: Int32Array; // whose point it is (-1: the form)
  owner2: Int32Array; // a thread's other end
  kindOf: Uint8Array;
  base: Float32Array; // colors, by field
  span: [number, number];
  months: { t: number; label: string; count: number }[];
  labels: Record<Layout, LocusLabel[]>;
  counts: Record<Kind, number>;
  move?: Float32Array; // 4 per point, how it moves (components/LocusMap.tsx, aMove)
  group?: Float32Array; // a map: which thing a point belongs to (-1: none), so it lights up as a whole
};
