// A draft's content as one string, the same whatever order its keys come in: the database hands a draft back with its
// keys sorted its own way, and that alone must not look like an edit.
export const snapshotOf = (content: unknown) =>
  JSON.stringify(content, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
