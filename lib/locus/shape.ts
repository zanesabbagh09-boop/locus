import type { LocusLabel, V3 } from "./model";

// Another arrangement of a model's points, besides the one the model is built in. Only the dot kit's Field
// (components/dots/Field.tsx, lib/dots/fieldModel.ts) makes one: its points by how well they were received, a
// cluster for each field. The map (components/LocusMap.tsx) moves the points to it and back.
export type FieldForm = "ranked" | "circle" | "petals"; // (circle, petals: /about's rose, lib/dots/roseModel.ts)
export type FormShape = {
  pos: Float32Array; // 3 a point
  at: Float32Array; // 3 a thing: where it's picked, ringed and joined from
  look: Float32Array; // 3 a point: size, alpha, born (0…1: when it appears as the history plays)
  move: Float32Array | null; // 4 a point: how it moves (components/LocusMap.tsx: aMove); null: nothing does
  tint: Float32Array | null; // 3 a point: the shape's own colors for the dust (read only where a point is dust)
  labels: LocusLabel[];
  camera: { target: V3; dist: number; pitch: number };
  wide: number; // half the width it needs (a narrow screen stands further back)
};
