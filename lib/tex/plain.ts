// TeX made readable where math can't be drawn: tab titles, link previews, search engines, notifications.
//   "On $\mathbb{R}^2$, $\alpha \le \beta$"  →  "On ℝ², α ≤ β"
// Not a TeX engine: the common symbols become their Unicode letters, simple scripts become super/subscripts,
// \frac{a}{b} becomes a/b, and any other command keeps just its argument (or goes).

const SYMBOLS: Record<string, string> = {
  // Greek
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ",
  varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  // relations and operators
  le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", sim: "∼", simeq: "≃", cong: "≅", equiv: "≡", propto: "∝",
  ll: "≪", gg: "≫", pm: "±", mp: "∓", times: "×", div: "÷", cdot: "·", circ: "∘", star: "⋆", ast: "∗", bullet: "•", oplus: "⊕", otimes: "⊗",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖",
  emptyset: "∅", varnothing: "∅", forall: "∀", exists: "∃", nexists: "∄", neg: "¬", lnot: "¬", wedge: "∧", land: "∧", vee: "∨", lor: "∨",
  to: "→", rightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔", Rightarrow: "⇒", implies: "⇒", Leftarrow: "⇐",
  Leftrightarrow: "⇔", iff: "⇔", mapsto: "↦", uparrow: "↑", downarrow: "↓",
  infty: "∞", partial: "∂", nabla: "∇", sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", oint: "∮", sqrt: "√",
  ell: "ℓ", hbar: "ℏ", Re: "ℜ", Im: "ℑ", aleph: "ℵ", angle: "∠", perp: "⊥", parallel: "∥", mid: "|", vert: "|", Vert: "‖",
  langle: "⟨", rangle: "⟩", lceil: "⌈", rceil: "⌉", lfloor: "⌊", rfloor: "⌋",
  ldots: "…", dots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱", prime: "′", degree: "°",
  // text-mode
  textendash: "–", textemdash: "—", S: "§", P: "¶", dag: "†", ddag: "‡", copyright: "©", LaTeX: "LaTeX", TeX: "TeX",
  // spacing and sizing: nothing
  quad: " ", qquad: " ", left: "", right: "", big: "", Big: "", bigg: "", Bigg: "", displaystyle: "", textstyle: "",
  limits: "", nolimits: "", nonumber: "", notag: "", noindent: "",
};
const BLACKBOARD: Record<string, string> = { N: "ℕ", Z: "ℤ", Q: "ℚ", R: "ℝ", C: "ℂ", P: "ℙ", H: "ℍ", F: "𝔽", E: "𝔼" };
const SUPER: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", T: "ᵀ", "*": "*", "′": "′" };
const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎", i: "ᵢ", j: "ⱼ", k: "ₖ", n: "ₙ", m: "ₘ", t: "ₜ", x: "ₓ" };

// A script in super/subscript letters when every character has one; otherwise "^(…)" / "_(…)" so nothing is lost.
function script(text: string, table: Record<string, string>, mark: string) {
  const chars = [...text];
  if (chars.length > 0 && chars.every((c) => table[c])) return chars.map((c) => table[c]).join("");
  return chars.length === 1 ? `${mark}${text}` : `${mark}(${text})`;
}

// One {…} group starting at s[i] === "{": [content, index after the closing brace].
function group(s: string, i: number): [string, number] {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "{") depth++;
    else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}

// (sticky: read where they stand, without cutting the text at every command)
const ONE = /\\([a-zA-Z]+|.)/y;
const COMMAND = /\\([a-zA-Z]+)\*?|\\(.)/y;

// The next argument: a {group}, or a single character / command.
function argument(s: string, i: number): [string, number] {
  while (s[i] === " ") i++;
  if (s[i] === "{") return group(s, i);
  if (s[i] === "\\") {
    ONE.lastIndex = i;
    const m = ONE.exec(s);
    return m ? [m[0], i + m[0].length] : ["", i + 1];
  }
  return [s[i] ?? "", i + 1];
}

const DEEPEST = 40; // braces inside braces: past this it's nobody's sentence, and each level is a call inside a call

function convert(s: string, depth = 0): string {
  if (depth > DEEPEST) return s.replace(/[\\{}$^_]/g, "");
  let out = "";
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (c === "$") {
      i++;
      continue;
    }
    if (c === "{" || c === "}") {
      i++;
      continue;
    }
    if (c === "~") {
      out += " ";
      i++;
      continue;
    }
    if (c === "^" || c === "_") {
      const [arg, next] = argument(s, i + 1);
      out += script(convert(arg, depth + 1), c === "^" ? SUPER : SUB, c);
      i = next;
      continue;
    }
    if (c !== "\\") {
      out += c;
      i++;
      continue;
    }
    // A command.
    COMMAND.lastIndex = i;
    const m = COMMAND.exec(s);
    if (!m) {
      i++;
      continue;
    }
    i += m[0].length;
    if (m[2] !== undefined) {
      // \, \; \! \  (spaces), \\ (line break), \{ \} \% \$ \& \# \_ (escaped characters)
      out += m[2] === "\\" || m[2] === "," || m[2] === ";" || m[2] === " " || m[2] === ":" ? " " : m[2] === "!" ? "" : m[2] === "|" ? "‖" : m[2];
      continue;
    }
    const name = m[1];
    if (name === "frac" || name === "dfrac" || name === "tfrac") {
      const [a, j] = argument(s, i);
      const [b, k] = argument(s, j);
      const top = convert(a, depth + 1);
      const bottom = convert(b, depth + 1);
      const wrap = (t: string) => (/^[\p{L}\p{N}.′]+$/u.test(t) ? t : `(${t})`);
      out += `${wrap(top)}/${wrap(bottom)}`;
      i = k;
      continue;
    }
    if (name === "sqrt") {
      const [arg, j] = argument(s, i);
      const inner = convert(arg, depth + 1);
      out += /^[\p{L}\p{N}]+$/u.test(inner) ? `√${inner}` : `√(${inner})`;
      i = j;
      continue;
    }
    if (name === "mathbb" || name === "mathbf" || name === "boldsymbol") {
      const [arg, j] = argument(s, i);
      out += name === "mathbb" ? [...arg].map((ch) => BLACKBOARD[ch] ?? ch).join("") : convert(arg, depth + 1);
      i = j;
      continue;
    }
    if (name in SYMBOLS) {
      out += SYMBOLS[name];
      // "\alpha x" keeps one space after the symbol only when a letter follows (TeX eats the space after a command)
      if (/^[a-zA-Z]/.test(SYMBOLS[name]) === false && s[i] === " " && /[a-zA-Z0-9]/.test(s[i + 1] ?? "")) out += " ";
      continue;
    }
    if (/^(?:sin|cos|tan|cot|sec|csc|log|ln|exp|lim|max|min|sup|inf|det|dim|ker|deg|gcd|arg|Pr)$/.test(name)) {
      out += name;
      continue;
    }
    // Anything else: keep what's inside its braces (\textbf{x} → x, \ce{H2O} → H2O, \operatorname{Var} → Var).
    if (s[i] === "[") {
      const close = s.indexOf("]", i);
      if (close > 0) i = close + 1; // an optional argument: dropped
    }
    if (s[i] === "{") {
      const [arg, j] = group(s, i);
      out += convert(arg, depth + 1);
      i = j;
    }
  }
  return out;
}

export function texToPlain(tex: string): string {
  return convert(tex)
    .replace(/[ \t\n]+/g, " ")
    .replace(/ ([,.;:!?)])/g, "$1")
    .trim();
}

// A plain-text summary that fits where a description goes (meta tags, previews): whole words, an ellipsis if cut.
export function plainSummary(tex: string, max = 200): string {
  const text = texToPlain(tex);
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut.slice(0, max)).replace(/[\s,;:.]+$/, "")}…`;
}
