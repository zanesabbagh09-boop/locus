// "That isn't there": what the database says when a feature's SQL hasn't been run yet, or has been run
// without the GRANT lines (Supabase no longer shows a new table to the site until it's been granted:
// supabase/migrations/20261202000000_rooms.sql does both). Features that need a newer table or column ask through this and quietly
// switch themselves off until it's usable. What's missing is remembered for a few minutes in this tab, so
// the site asks once, not on every page, and still notices soon after the SQL has been run.

export const noTable = (error: { code?: string; message?: string } | null) =>
  !!error &&
  (error.code === "42P01" || // no such table
    error.code === "PGRST205" || // not in the API's list of tables
    (error.code === "42501" && /permission denied/i.test(error.message ?? "")) || // there, but not granted to the API's roles
    /could not find the table|does not exist/i.test(error.message ?? ""));

// The same for a database function (an RPC) that a migration adds.
export const noFunction = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST202" || error.code === "42883" || /could not find the function/i.test(error.message ?? ""));

const KEY = "locus-missing";
const FOR = 10 * 60 * 1000; // how long "missing" is believed before asking again
const read = (): Record<string, number> => {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
    return kept && typeof kept === "object" && !Array.isArray(kept) ? (kept as Record<string, number>) : {};
  } catch {
    return {};
  }
};
// Did the database say, a moment ago in this tab, that this table or column isn't there?
export const knownMissing = (name: string) => typeof window !== "undefined" && (read()[name] ?? 0) > Date.now();
export function rememberMissing(name: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...read(), [name]: Date.now() + FOR }));
  } catch {
    // no storage: it just asks again next time
  }
}
