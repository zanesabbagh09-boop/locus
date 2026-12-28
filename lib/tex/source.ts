// Small readers shared by everything that looks through a paper's LaTeX.
export const uncomment = (s: string) => s.replace(/(^|[^\\])%.*$/gm, "$1");

// The text inside the braces that open at `from` (which points at "{"), braces inside it kept.
export function braced(s: string, from: number) {
  let depth = 0;
  for (let i = from; i < s.length && i < from + 400; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return s.slice(from + 1, i);
  }
  return "";
}

// A paper's LaTeX comes from anybody, and the server reads it for everybody. So whatever reads a whole source here takes
// a time that grows with its length and no faster: no more than this much of it is read, a block that never closes is
// looked for once, and no pattern may run on from one command to the end (tests/tex.test.ts).
const MOST = 1_000_000;
export const readable = (source: string) => (source.length > MOST ? source.slice(0, MOST) : source);

// Everything from each opening to its own ending, replaced. An opening with no ending stays as it is.
export function withoutBetween(s: string, open: RegExp, ending: (m: RegExpExecArray) => string, put = " "): string {
  const look = new RegExp(open.source, "g");
  const never = new Set<string>(); // endings that don't come any more
  let out = "";
  let from = 0;
  for (let m = look.exec(s); m; m = look.exec(s)) {
    const end = ending(m);
    if (never.has(end)) continue;
    const close = s.indexOf(end, look.lastIndex);
    if (close < 0) {
      never.add(end);
      continue;
    }
    out += s.slice(from, m.index) + put;
    from = close + end.length;
    look.lastIndex = from;
  }
  return out + s.slice(from);
}
// …for environments: \begin{figure*} … \end{figure*}.
export const withoutEnvironments = (s: string, names: string) => withoutBetween(s, new RegExp(`\\\\begin\\{((?:${names})\\*?)\\}`), (m) => `\\end{${m[1]}}`);
// …and for display math, \[ … \] and $$ … $$.
export const withoutDisplays = (s: string, put = " ") => withoutBetween(withoutBetween(s, /\$\$/, () => "$$", put), /\\\[/, () => "\\]", put);
