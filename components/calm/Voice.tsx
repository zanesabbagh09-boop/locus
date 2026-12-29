// What you've written, as a wave of points: a column a letter, as tall as the letter is far down the alphabet, gaps where
// the spaces are. It runs left to right as you type, and once it's across, every second letter, or third, has the column.
const ROWS = 9; // the tallest column (z), in points: odd, so every column has one on the line
const GAP = 7;

function columns(text: string, most: number): number[] {
  const heights = [...text].map((c) => {
    if (/\s/.test(c)) return 0;
    const at = c.toLowerCase().charCodeAt(0) - 97;
    return at >= 0 && at < 26 ? (at + 3) / 28 : 0.08; // (a digit or a sign is one point)
  });
  if (heights.length <= most) return heights;
  return Array.from({ length: most }, (_, i) => heights[Math.floor((i * heights.length) / most)]); // (one letter each: averaged, a long idea is a flat bar)
}

function Wave({ text, most, className }: { text: string; most: number; className: string }) {
  const mid = ((ROWS - 1) / 2) * GAP + 3;
  const d = columns(text, most)
    .map((h, i) => {
      const arm = Math.round((h * (ROWS - 1)) / 2);
      if (h === 0) return "";
      return Array.from({ length: arm * 2 + 1 }, (_, k) => `M${i * GAP + 3} ${mid + (k - arm) * GAP}h0`).join("");
    })
    .join("");
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${most * GAP} ${mid * 2}`} className={`w-full ${className}`}>
      <path d={`M3 ${mid}H${most * GAP - 3}`} stroke="var(--color-rule-strong)" strokeWidth="1" />
      <path d={d} stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export default function Voice({ text }: { text: string }) {
  return (
    <div style={{ color: "var(--tone)" }}>
      <Wave text={text} most={96} className="max-sm:hidden" />
      <Wave text={text} most={48} className="sm:hidden" />
    </div>
  );
}
