// Every date on the site is written here, one way: "nov 26", and with its year when that isn't this one. They're in UTC,
// so a paper came out on the same day for everyone, and that's the day its citation gives.
const write = (ms: number, how: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleDateString("en-US", { timeZone: "UTC", ...how }).toLowerCase();
const MIN = 60_000;
const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const fullDate = (ms: number) => write(ms, { month: "short", day: "numeric", year: "numeric" }); // "nov 26, 2026"
export const dayMonth = (ms: number) => write(ms, { month: "short", day: "numeric" }); // "nov 26" (a chart's ticks)
export const monthYear = (ms: number) => write(ms, { month: "short", year: "numeric" }); // "nov 2026"
export const weekday = (ms: number) => write(ms, { weekday: "short", month: "short", day: "numeric" }); // "thu, nov 26"
export const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10); // "2026-11-26": two things on one day have the same
export const shortDate = (ms: number, now = Date.now()) => (new Date(ms).getUTCFullYear() === new Date(now).getUTCFullYear() ? dayMonth(ms) : fullDate(ms));

// "now", "5m", "3h", "2d" (with `word`: "5m ago"), and after a week the date.
export function ago(ms: number, now = Date.now(), word = "") {
  const d = now - ms;
  const said = d < MIN ? "now" : d < HOUR ? `${Math.floor(d / MIN)}m` : d < DAY ? `${Math.floor(d / HOUR)}h` : d < 7 * DAY ? `${Math.floor(d / DAY)}d` : null;
  return said === null ? shortDate(ms, now) : said === "now" || !word ? said : `${said} ${word}`;
}
