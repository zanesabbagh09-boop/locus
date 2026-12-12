// Text selected in the PDF, found in the source: SyncTeX gives the line it came from, and the words are looked for
// around that line. The two never read the same character for character (the source has commands, braces, $ and
// comments; the PDF has hyphens at line ends, ligatures and Greek letters where the source says \alpha), so both
// are compared on their letters and digits alone, and the source's command names and comments are skipped.

// The source's letters and digits from `from` to `to`, each with where it is in the source.
function lettersOf(src: string, from: number, to: number): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  for (let i = from; i < to; i++) {
    const c = src[i];
    if (c === "%") {
      const nl = src.indexOf("\n", i);
      i = nl === -1 ? to : nl;
      continue;
    }
    if (c === "\\") {
      // a command's name is markup (\textbf, \alpha); an escaped character (\%, \$) is just itself
      if (/[A-Za-z@]/.test(src[i + 1] ?? "")) {
        i++;
        while (i + 1 < to && /[A-Za-z@]/.test(src[i + 1])) i++;
      } else i++;
      continue;
    }
    if (/[A-Za-z0-9]/.test(c)) {
      text += c.toLowerCase();
      at.push(i);
    }
  }
  return { text, at };
}

const lettersIn = (s: string) =>
  s
    .normalize("NFKD") // ligatures (ﬁ → fi) and accents (é → e + ´)
    .replace(/-\s*\n\s*/g, "") // a word hyphenated at the end of a line
    .replace(/[^A-Za-z0-9]/g, "")
    .toLowerCase();

// Where the selected PDF text is in the source: [start, end) offsets, the match nearest `line` (1-based), or null.
export function sourceRangeFor(src: string, line: number, selected: string): [number, number] | null {
  const want = lettersIn(selected);
  if (!want) return null;
  const lines = src.split("\n");
  const offsetOf = (l: number) => lines.slice(0, Math.max(0, l - 1)).reduce((n, s) => n + s.length + 1, 0);
  // look within a window around the line first, then wider
  for (const reach of [12, 60, lines.length]) {
    const from = offsetOf(Math.max(1, line - reach));
    const to = Math.min(src.length, offsetOf(line + reach + 1));
    const { text, at } = lettersOf(src, from, to);
    const target = offsetOf(line);
    let best: [number, number] | null = null;
    let bestDistance = Infinity;
    for (let k = text.indexOf(want); k !== -1; k = text.indexOf(want, k + 1)) {
      const start = at[k];
      const distance = Math.abs(start - target);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = [start, at[k + want.length - 1] + 1];
      }
    }
    if (best) return best;
  }
  return null;
}
