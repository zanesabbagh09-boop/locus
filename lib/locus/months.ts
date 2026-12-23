// A calendar month as one number (UTC): how many months since year 0. The next month is one more.
const NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const monthOf = (ms: number) => {
  const d = new Date(ms);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};
export const monthName = (month: number) => `${NAMES[month % 12]} ${Math.floor(month / 12)}`; // "dec 2026"
