// The forms the locus can take (\locus → view → form): the same points, arranged twelve ways. The first four are
// built with the map (lib/locus/build.ts: the plant, by field, by time, by person). The other eight are each a file
// in lib/locus/forms/, loaded the first time it's picked, which says where every point goes (a FormShape); the map
// (components/LocusMap.tsx) moves the points there. Nothing here imports the builder, so a page can list the forms
// without loading it.
import type { Layout, LocusLabel, LocusModel, V3 } from "./build";
import type { LocusData } from "./data";

export type NewForm = "rings" | "tree" | "meadow" | "mycelium" | "fern" | "dandelion" | "pond" | "canopy";
export type Form = Layout | NewForm;
// One more arrangement, which only the dot kit's <Field> uses (components/dots/Field.tsx): its points by how well
// they were received, in a cluster for each field. Not one of the locus's twelve.
export type FieldForm = "ranked";
export const FORMS: { key: Form; label: string; what: string }[] = [
  { key: "plant", label: "the plant", what: "everything as one flower: petals, heart, stem, roots" },
  { key: "fields", label: "by field", what: "eight spheres, one for each field" },
  { key: "time", label: "by time", what: "a dial: around it is time, each ring a kind of thing" },
  { key: "people", label: "by person", what: "each person, with their work around them" },
  { key: "rings", label: "tree rings", what: "a trunk from above: a ring for each month, a knot for each paper" },
  { key: "tree", label: "the tree", what: "a trunk growing up through time, a branch for each field, a leaf for each paper" },
  { key: "meadow", label: "the meadow", what: "every paper a flower, as tall as its upvotes; ideas are seedlings" },
  { key: "mycelium", label: "mycelium", what: "underground: papers joined by threads, the most joined in the middle" },
  { key: "fern", label: "the fern", what: "a frond for each field, its newest paper at the uncurling tip" },
  { key: "dandelion", label: "dandelion", what: "a seed for each paper; what others built on drifts off on the wind" },
  { key: "pond", label: "the pond", what: "from above: papers are lily pads, people fireflies, new work ripples" },
  { key: "canopy", label: "the canopy", what: "a forest from above: a crown for each person, or each field of yours" },
];
const BUILT_IN: readonly string[] = ["plant", "fields", "time", "people"];
export const isLayout = (form: string): form is Layout => BUILT_IN.includes(form);
export const isForm = (form: string | null | undefined): form is Form => !!form && FORMS.some((f) => f.key === form);

// Where a form puts everything. `pos`, `look` and `move` are per point; `at` per thing (model.entities).
export type FormShape = {
  pos: Float32Array; // 3 a point
  at: Float32Array; // 3 a thing: where it's picked, ringed and joined from
  look: Float32Array; // 3 a point: size, alpha, born (0…1: when it appears as the history plays)
  move: Float32Array | null; // 4 a point: how it moves (components/LocusMap.tsx: aMove); null: nothing does
  tint: Float32Array | null; // 3 a point: the form's own colors for the dust (read only where a point is dust)
  labels: LocusLabel[];
  camera: { target: V3; dist: number; pitch: number };
  wide: number; // half the width it needs (a narrow screen stands further back)
};
// What a form is told besides the model: the data the model was built from; the whole site, when the model is one
// person's (which of their papers others built on); and whether it's one person's.
export type FormContext = { data: LocusData; site: LocusData | null; mine: boolean };
export type FormBuilder = (model: LocusModel, ctx: FormContext) => FormShape;

const LOADERS: Record<NewForm, () => Promise<{ default: FormBuilder }>> = {
  rings: () => import("./forms/rings"),
  tree: () => import("./forms/tree"),
  meadow: () => import("./forms/meadow"),
  mycelium: () => import("./forms/mycelium"),
  fern: () => import("./forms/fern"),
  dandelion: () => import("./forms/dandelion"),
  pond: () => import("./forms/pond"),
  canopy: () => import("./forms/canopy"),
};
const builders = new Map<NewForm, FormBuilder>();
export const builderOf = (form: NewForm) => builders.get(form) ?? null;
export async function loadForm(form: NewForm): Promise<FormBuilder> {
  const have = builders.get(form);
  if (have) return have;
  const builder = (await LOADERS[form]()).default;
  builders.set(form, builder);
  return builder;
}

// A form's shape for a model, worked out once and kept while the model is (and only the last few: each is a few
// megabytes on a big map).
const kept = new WeakMap<LocusModel, { ctx: FormContext; shapes: Map<NewForm, FormShape> }>();
export function shapeOf(model: LocusModel, ctx: FormContext, form: NewForm): FormShape | null {
  const builder = builders.get(form);
  if (!builder) return null;
  let entry = kept.get(model);
  if (!entry || entry.ctx !== ctx) kept.set(model, (entry = { ctx, shapes: new Map() }));
  let shape = entry.shapes.get(form);
  if (!shape) {
    shape = builder(model, ctx);
    entry.shapes.set(form, shape);
    if (entry.shapes.size > 3) entry.shapes.delete(entry.shapes.keys().next().value as NewForm);
  }
  return shape;
}
