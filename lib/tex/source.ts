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
