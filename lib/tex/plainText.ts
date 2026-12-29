// Words typed in a box (a title, an author, an abstract) on their way into LaTeX. Math and commands in them still
// work, on purpose; a character that would stop the paper on its own is written the way LaTeX prints it.

// Nothing to see, and pdfLaTeX stops at each: zero-width marks, direction marks, soft hyphens, control characters.
const INVISIBLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb]/g;
export const withoutInvisible = (s: string) => s.replace(INVISIBLE, "");
export const isInvisible = (ch: string) => withoutInvisible(ch) === "";

const MATH = /^(?:\$\$[\s\S]*?\$\$|\$(?:\\[\s\S]|[^$\\])*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\\begin\{(equation|align|gather|multline|displaymath|math)(\*?)\}[\s\S]*?\\end\{\1\2\})/;
const AS_TEXT: Record<string, string> = { "<": "\\textless{}", ">": "\\textgreater{}", "&": "\\&", "#": "\\#", "%": "\\%", _: "\\_", "^": "\\textasciicircum{}", $: "\\$", "{": "\\{", "}": "\\}" };
// Symbols people paste into a title: the command LaTeX has for each.
const SYMBOL: Record<string, string> = {
  "→": "\\rightarrow", "←": "\\leftarrow", "↔": "\\leftrightarrow", "⇒": "\\Rightarrow", "⇔": "\\Leftrightarrow", "≤": "\\leq", "≥": "\\geq", "≠": "\\neq", "≈": "\\approx", "≡": "\\equiv", "∞": "\\infty", "√": "\\surd", "∑": "\\sum", "∏": "\\prod", "∫": "\\int",
  "∂": "\\partial", "∇": "\\nabla", "∈": "\\in", "∉": "\\notin", "⊂": "\\subset", "⊆": "\\subseteq", "∪": "\\cup", "∩": "\\cap", "∅": "\\emptyset", "∀": "\\forall", "∃": "\\exists", "−": "-", "⋅": "\\cdot", "′": "'",
  α: "\\alpha", β: "\\beta", γ: "\\gamma", δ: "\\delta", ε: "\\varepsilon", ζ: "\\zeta", η: "\\eta", θ: "\\theta", κ: "\\kappa", λ: "\\lambda", μ: "\\mu", ν: "\\nu", ξ: "\\xi", π: "\\pi", ρ: "\\rho", σ: "\\sigma", τ: "\\tau", φ: "\\varphi", χ: "\\chi", ψ: "\\psi", ω: "\\omega",
  Γ: "\\Gamma", Δ: "\\Delta", Θ: "\\Theta", Λ: "\\Lambda", Ξ: "\\Xi", Π: "\\Pi", Σ: "\\Sigma", Φ: "\\Phi", Ψ: "\\Psi", Ω: "\\Omega",
};
const symbols = (s: string) => s.replace(/[^\u0000-\u00ff]/g, (c) => (SYMBOL[c] ? `\\ensuremath{${SYMBOL[c]}}` : c));
const hashes = (s: string) => s.replace(/(?<!\\)([%#])/g, "\\$1");

// Words typed between dollars ("$factor of improvement$") are words: as math, LaTeX runs them together.
export const wordsNotMath = (s: string) => s.replace(/\$\s*([A-Za-z]{2,}(?:\s+[A-Za-z]{2,})+)\s*\$/g, "$1");

export function texFromText(typed: string): string {
  const s = wordsNotMath(withoutInvisible(typed));
  let out = "";
  const open: number[] = []; // where, in out, each { still open was written
  for (let i = 0; i < s.length; ) {
    const math = MATH.exec(s.slice(i))?.[0];
    if (math) {
      out += hashes(math);
      i += math.length;
    } else if (s[i] === "\\") {
      if (i + 1 < s.length) out += s.slice(i, i + 2); // a command, or an escaped character: as it is
      i += 2;
    } else {
      if (s[i] === "{") open.push(out.length);
      if (s[i] === "{" || (s[i] === "}" && open.pop() !== undefined)) out += s[i];
      else out += AS_TEXT[s[i]] ?? s[i];
      i++;
    }
  }
  for (const at of open.reverse()) out = `${out.slice(0, at)}\\{${out.slice(at + 1)}`; // a { nothing closes
  return symbols(out);
}
