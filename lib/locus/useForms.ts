"use client";

import { useEffect, useMemo, useState } from "react";
import type { LocusModel } from "./build";
import { isLayout, loadForm, shapeOf, type Form, type FormContext, type FormShape, type NewForm } from "./forms";

// The form a map is asked for, and the one it can show. One of the model's own four is shown at once; any other is
// loaded the first time it's asked for (lib/locus/forms.ts), and the map stays as it was until that has come.
// `shapes` holds the form shown and the one before it, which is all the map needs to travel between them.
export function useForms(model: LocusModel | null, ctx: FormContext | null, form: Form): { layout: Form; shapes: Partial<Record<NewForm, FormShape>>; pending: boolean } {
  const [shown, setShown] = useState<{ form: Form; before: Form }>({ form: isLayout(form) ? form : "plant", before: "plant" });
  useEffect(() => {
    if (form === shown.form) return;
    let cancelled = false;
    (isLayout(form) ? Promise.resolve(null) : loadForm(form)).then(
      () => !cancelled && setShown((was) => (was.form === form ? was : { form, before: was.form })),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [form, shown.form]);
  const shapes = useMemo(() => {
    const out: Partial<Record<NewForm, FormShape>> = {};
    if (!model || !ctx) return out;
    for (const f of [shown.before, shown.form]) {
      if (isLayout(f)) continue;
      const shape = shapeOf(model, ctx, f);
      if (shape) out[f] = shape;
    }
    return out;
  }, [model, ctx, shown]);
  return { layout: shown.form, shapes, pending: form !== shown.form };
}
