import { fieldFromSlug, fieldSlug } from "@/lib/fields";

// How an idea's words can look: a subheading, a color (a field's), bold, italic. Nothing else. They're kept in its text as
// the LaTeX they'd be: \subsection*{…}, \textcolor{biology}{…}, \textbf{…}, \textit{…}. Math is left as it is.
export type Run = { text: string; bold?: boolean; italic?: boolean; color?: string };
export type Line = { sub: boolean; runs: Run[] };

const MATH = /\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/y;
const OPENS = /\\(?:(textbf|textit|subsection\*)|textcolor\{([a-z-]+)\})\{/y;

// Where the group that opens just before `from` closes, or -1.
function closes(s: string, from: number, end: number): number {
  let depth = 1;
  for (let i = from; i < end; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

const alike = (a: Run, b: Run) => !a.bold === !b.bold && !a.italic === !b.italic && a.color === b.color;

export function readRich(raw: string): Line[] {
  const lines: Line[] = [{ sub: false, runs: [] }];
  const put = (text: string, look: Omit<Run, "text">, sub: boolean) => {
    text.split("\n").forEach((part, i) => {
      if (i > 0) lines.push({ sub, runs: [] });
      const line = lines[lines.length - 1];
      if (sub) line.sub = true;
      const last = line.runs.at(-1);
      if (!part) return;
      if (last && alike(last, { text: "", ...look })) last.text += part;
      else line.runs.push({ text: part, ...look });
    });
  };
  const walk = (from: number, end: number, look: Omit<Run, "text">, sub: boolean, deep: number) => {
    let plain = from;
    for (let i = from; i < end; ) {
      MATH.lastIndex = OPENS.lastIndex = i;
      const math = raw[i] === "$" ? MATH.exec(raw) : null;
      if (math && i + math[0].length <= end) {
        i += math[0].length;
        continue;
      }
      const open = raw[i] === "\\" && deep < 8 ? OPENS.exec(raw) : null;
      const color = open?.[2] ? fieldFromSlug(open[2]) : null;
      const inside = i + (open?.[0].length ?? 0);
      const close = open && (open[1] || color) ? closes(raw, inside, end) : -1;
      if (!open || close < 0) {
        i++;
        continue;
      }
      put(raw.slice(plain, i), look, sub);
      const next = open[1] === "textbf" ? { ...look, bold: true } : open[1] === "textit" ? { ...look, italic: true } : color ? { ...look, color } : look;
      walk(inside, close, next, sub || open[1] === "subsection*", deep + 1);
      i = plain = close + 1;
    }
    put(raw.slice(plain, end), look, sub);
  };
  walk(0, raw.length, {}, false, 0);
  return lines;
}

// (words with a brace that never closes can't be put in a group: they keep their words and lose the look)
const wrap = (command: string, text: string) => (text.trim() && closes(`${text}}`, 0, text.length + 1) === text.length ? `\\${command}{${text}}` : text);

export const writeRich = (lines: Line[]): string =>
  lines
    .map(({ sub, runs }) => {
      const text = runs
        .map((r) => {
          let t = r.text;
          if (r.italic) t = wrap("textit", t);
          if (r.bold && !sub) t = wrap("textbf", t);
          if (r.color) t = wrap(`textcolor{${fieldSlug(r.color)}}`, t);
          return t;
        })
        .join("");
      return sub ? wrap("subsection*", text) : text;
    })
    .join("\n");

export const plainOf = (lines: Line[]): string => lines.map((l) => l.runs.map((r) => r.text).join("")).join("\n");
