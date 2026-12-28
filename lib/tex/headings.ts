import { braced, readable, uncomment } from "./source";

// A paper's headings as LaTeX numbers them: \section{A}, \subsection{B}, \section*{C} → 1 A, 1.1 B, C.
export type Heading = { title: string; level: number; number: string }; // title: its LaTeX; level: 1 for a \section; number: "" when it has none
const LEVELS: Record<string, number> = { chapter: 0, section: 1, subsection: 2, subsubsection: 3 };
const MOST = 60;

export function headings(source: string): Heading[] {
  const text = uncomment(readable(source));
  const start = text.indexOf("\\begin{document}");
  const body = start >= 0 ? text.slice(start) : text;
  const deepest = Number(/\\setcounter\s{0,20}\{secnumdepth\}\s{0,20}\{(-?\d+)\}/.exec(text)?.[1] ?? 3);
  const counts = [0, 0, 0, 0];
  const top = /\\chapter\b/.test(body) ? 0 : 1;
  let appendix = false;
  const found: Heading[] = [];
  for (const m of body.matchAll(/\\(?:(appendix)\b|(chapter|section|subsection|subsubsection)(\*?)\s{0,20}(?:\[[^\]]{0,1000}\]\s{0,20})?\{)/g)) {
    if (m[1]) {
      appendix = true;
      counts.fill(0);
      continue;
    }
    const level = LEVELS[m[2]];
    const title = braced(body, (m.index ?? 0) + m[0].length - 1).replace(/\\label\s*\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
    let number = "";
    if (!m[3] && level <= deepest) {
      counts[level]++;
      counts.fill(0, level + 1);
      number = counts.slice(top, level + 1).map((n, i) => (i === 0 && appendix ? String.fromCharCode(64 + n) : String(n))).join(".");
    }
    if (title && found.length < MOST) found.push({ title, level: level - top + 1, number });
  }
  return found;
}
