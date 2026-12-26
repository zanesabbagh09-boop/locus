// A ready-made drawing's file: public/drawings/<this>.png (scripts/draw-gallery.ts makes them).
export const drawingName = (name: string) => name.replace(/^part (.*)$/, (_, kind: string) => `part-${kind}`).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
