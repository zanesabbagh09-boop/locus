import { useId } from "react";
import { fieldColor } from "@/lib/fields";
import type { Said } from "@/lib/fieldWords";

// What you've written, as a wave of points: a column a letter, as tall as the letter is far down the alphabet, gaps where
// the spaces are. It runs left to right as you type, and once it's across, every second letter, or third, has the column.
// It's in the colors of the fields picked, one running into the next; a field's name in the words keeps its own.
const ROWS = 9; // the tallest column (z), in points: odd, so every column has one on the line
const GAP = 7;
const mid = ((ROWS - 1) / 2) * GAP + 3;

const tall = (c: string) => {
  if (/\s/.test(c)) return 0;
  const at = c.toLowerCase().charCodeAt(0) - 97;
  return at >= 0 && at < 26 ? (at + 3) / 28 : 0.08; // (a digit or a sign is one point)
};

function Wave({ text, fields, said, most, className }: { text: string; fields: string[]; said: Said[]; most: number; className: string }) {
  const id = useId();
  const own: Record<string, string> = {}; // the points of each color: "" is the picked fields'
  for (let i = 0; i < Math.min(text.length, most); i++) {
    const at = text.length <= most ? i : Math.floor((i * text.length) / most); // (one letter each: averaged, a long idea is a flat bar)
    const h = tall(text[at]);
    if (h === 0) continue;
    const arm = Math.round((h * (ROWS - 1)) / 2);
    const key = said.find((s) => at >= s.from && at < s.to)?.field ?? "";
    own[key] = (own[key] ?? "") + Array.from({ length: arm * 2 + 1 }, (_, k) => `M${i * GAP + 3} ${mid + (k - arm) * GAP}h0`).join("");
  }
  const end = Math.max(1, Math.min(text.length, most)) * GAP;
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${most * GAP} ${mid * 2}`} className={`w-full ${className}`}>
      {fields.length > 1 && (
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2={end} y1="0" y2="0">
          {fields.map((f, i) => (
            <stop key={f} offset={i / (fields.length - 1)} style={{ stopColor: fieldColor(f) }} />
          ))}
        </linearGradient>
      )}
      <path d={`M3 ${mid}H${most * GAP - 3}`} stroke="var(--color-rule-strong)" strokeWidth="1" />
      {Object.entries(own).map(([field, d]) => (
        <path key={field} d={d} stroke={field ? fieldColor(field) : fields.length > 1 ? `url(#${id})` : "var(--tone)"} strokeWidth="3.4" strokeLinecap="round" />
      ))}
    </svg>
  );
}

export default function Voice(props: { text: string; fields: string[]; said: Said[] }) {
  return (
    <div>
      <Wave {...props} most={110} className="max-sm:hidden" />
      <Wave {...props} most={48} className="sm:hidden" />
    </div>
  );
}
