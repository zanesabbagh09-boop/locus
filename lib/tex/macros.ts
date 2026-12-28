// A paper's own commands, spelled out: \norm{Au} → \left\lVert Au\right\rVert, when it has
// \newcommand{\norm}[1]{\left\lVert #1\right\rVert}. Its abstract, excerpt and theorems are drawn outside the paper,
// where nothing else knows what they mean (unknown commands are dropped there, and the maths would say something else).
export type Macro = { args: number; first: string | null; body: string }; // first: the default of an optional first argument
export type Macros = Map<string, Macro>;

const LONGEST = 60_000; // a macro that keeps growing stops here
const LONGEST_BODY = 5_000; // one argument or one definition

const space = (s: string, i: number) => {
  while (i < s.length && /\s/.test(s[i])) i++;
  return i;
};
// {…} or […] starting at i: [what's inside, the index after it], or null.
function enclosed(s: string, i: number, open: "{" | "[" = "{"): [string, number] | null {
  if (s[i] !== open) return null;
  const close = open === "{" ? "}" : "]";
  let braces = 0;
  const far = Math.min(s.length, i + LONGEST_BODY);
  for (let j = i + 1; j < far; j++) {
    if (s[j] === "\\") j++;
    else if (braces === 0 && s[j] === close) return [s.slice(i + 1, j), j + 1];
    else if (s[j] === "{") braces++;
    else if (s[j] === "}") braces--;
  }
  return null;
}
// One argument: {…}, a command, or a single character, as TeX takes them.
function argument(s: string, from: number): [string, number] | null {
  const i = space(s, from);
  if (i >= s.length || s[i] === "}") return null;
  if (s[i] === "{") return enclosed(s, i);
  const command = /^\\(?:[a-zA-Z]+|.)/.exec(s.slice(i, i + 60))?.[0];
  return command ? [command, i + command.length] : [s[i], i + 1];
}

export function macrosOf(source: string): Macros {
  const macros: Macros = new Map();
  const text = source.split("\\begin{document}")[0].slice(0, 200_000).replace(/(^|[^\\])%.*$/gm, "$1");
  const define = /\\(newcommand|renewcommand|providecommand|DeclareRobustCommand|DeclareMathOperator|DeclarePairedDelimiter|def)(\*?)\s*(?:\{\s*\\([a-zA-Z]+)\s*\}|\\([a-zA-Z]+))/g;
  for (const m of text.matchAll(define)) {
    const [, how, star] = m;
    const name = m[3] ?? m[4];
    let i = space(text, (m.index ?? 0) + m[0].length);
    if (how === "DeclarePairedDelimiter") {
      const left = argument(text, i);
      const right = left && argument(text, left[1]);
      if (right) macros.set(name, { args: 1, first: null, body: `\\left${left[0].trim()} #1 \\right${right[0].trim()}` });
      continue;
    }
    let args = 0;
    let first: string | null = null;
    if (how === "def") {
      const params = /^(?:#(\d))*/.exec(text.slice(i))?.[0] ?? "";
      args = params.length / 2;
      i += params.length;
    } else if (how !== "DeclareMathOperator") {
      const count = enclosed(text, i, "[");
      if (count) {
        args = Number(count[0]) || 0;
        i = space(text, count[1]);
        const preset = enclosed(text, i, "[");
        if (preset) [first, i] = [preset[0], space(text, preset[1])];
      }
    }
    const body = enclosed(text, i);
    if (!body) continue;
    macros.set(name, { args, first, body: how === "DeclareMathOperator" ? `\\operatorname${star}{${body[0]}}` : body[0] });
  }
  return macros;
}

export function expandMacros(text: string, macros: Macros): string {
  if (macros.size === 0) return text;
  let out = text;
  for (let pass = 0; pass < 8; pass++) {
    let next = "";
    let changed = false;
    for (let i = 0; i < out.length; ) {
      if (out[i] !== "\\") {
        next += out[i++];
        continue;
      }
      const name = /^[a-zA-Z]+/.exec(out.slice(i + 1, i + 60))?.[0];
      const macro = name ? macros.get(name) : undefined;
      if (!name || !macro) {
        const whole = name ? name.length + 1 : 2;
        next += out.slice(i, i + whole);
        i += whole;
        continue;
      }
      let at = i + 1 + name.length;
      if (out[at] === "*" && macro.args > 0) at++; // \abs*{…}: the same thing, bigger
      const given: string[] = [];
      if (macro.first !== null) {
        const optional = enclosed(out, space(out, at), "[");
        given.push(optional ? optional[0] : macro.first);
        if (optional) at = optional[1];
      }
      while (given.length < macro.args) {
        const arg = argument(out, at);
        if (!arg) break;
        given.push(arg[0]);
        at = arg[1];
      }
      if (given.length < macro.args) {
        next += out.slice(i, i + 1 + name.length); // its arguments aren't there: left as it was
        i += 1 + name.length;
        continue;
      }
      const said = macro.body.replace(/#(\d)/g, (_, n: string) => given[Number(n) - 1] ?? "");
      if (/^[a-zA-Z]/.test(said) && /\\[a-zA-Z]+$/.test(next.slice(-60))) next += " "; // \ln\perf → \ln P, not \lnP
      next += said;
      i = at;
      changed = true;
      if (next.length > LONGEST) return text;
    }
    out = next;
    if (!changed) break;
  }
  return out;
}

export const spellOut = (text: string, source: string) => (text.includes("\\") ? expandMacros(text, macrosOf(source)) : text);
