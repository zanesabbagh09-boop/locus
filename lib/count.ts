// A count, short enough for a button or a caption: 7, 1,204, 31k, 1.2m. Lowercase, like everything else.
export function shortCount(n: number): string {
  if (n < 10_000) return n.toLocaleString("en-US");
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: n < 100_000 ? 1 : 0 }).format(n).toLowerCase();
}
