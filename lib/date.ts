// Every date on the site is written here. What a reader sees beside a paper or an idea is in their own time (`when`, at the
// end, through components/When.tsx). The record is in UTC, the same for everyone: citations, share pictures, months.
const write = (ms: number, how: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleDateString("en-US", { timeZone: "UTC", ...how }).toLowerCase();
const MIN = 60_000;
const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const fullDate = (ms: number) => write(ms, { month: "short", day: "numeric", year: "numeric" }); // "nov 26, 2026"
export const dayMonth = (ms: number) => write(ms, { month: "short", day: "numeric" }); // "nov 26" (a chart's ticks)
export const monthYear = (ms: number) => write(ms, { month: "short", year: "numeric" }); // "nov 2026"
export const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10); // "2026-11-26": two things on one day have the same

// ---------- the reader's own time (in the browser only: the server doesn't know it) ----------
const here = (ms: number, how: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleString("en-US", how).toLowerCase();
export const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
export const monthHere = (ms: number) => here(ms, { month: "short", year: "numeric" }); // "nov 2026"
export const monthKeyHere = (ms: number) => `${new Date(ms).getFullYear()}-${String(new Date(ms).getMonth() + 1).padStart(2, "0")}`; // "2026-11"
export const tickHere = (ms: number) => here(ms, { month: "short", day: "numeric" }); // "nov 26" (a chart's ticks)
export const whenFull = (ms: number) => here(ms, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); // "sat, dec 12, 2026, 3:04 pm"

// "just now", "5m ago", "2h ago"; after a day "dec 12"; in another year "dec 12, 2025".
export function when(ms: number, now: number) {
  const d = now - ms;
  if (d < MIN) return "just now";
  if (d < HOUR) return `${Math.floor(d / MIN)}m ago`;
  if (d < DAY) return `${Math.floor(d / HOUR)}h ago`;
  return new Date(ms).getFullYear() === new Date(now).getFullYear() ? tickHere(ms) : here(ms, { month: "short", day: "numeric", year: "numeric" });
}

// A date out of the database. "infinity" is one Postgres keeps and JavaScript can't write down (every page with that paper
// on it stopped), so what can't be read is the beginning of time.
export const readDate = (value: unknown) => {
  const at = Date.parse(String(value));
  return Number.isFinite(at) ? at : 0;
};
