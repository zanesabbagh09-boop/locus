// Papers taken down with "unpublish all" keep their row, marked unpublished_at (supabase/migrations/
// 20261213000200_unpublish.sql): hidden from everyone else by the database, and left out here of the lists that are
// about what's up (your library's status, your page). Until that migration has run, the column isn't asked about.
let column = true;
export const isNoUnpublished = (error: { code?: string; message?: string } | null) => !!error && /unpublished_at/.test(error.message ?? "");
// Only what's up: true while the database is known (or believed) to have the column.
export const hasUnpublished = () => column;
export function forgetUnpublished(error: { code?: string; message?: string } | null): boolean {
  if (column && isNoUnpublished(error)) {
    column = false;
    return true;
  }
  return false;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any PostgREST filter builder
export const upOnly = <Q extends { is: (column: string, value: null) => any }>(q: Q): Q => (column ? q.is("unpublished_at", null) : q);
