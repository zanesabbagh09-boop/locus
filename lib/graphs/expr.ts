// A small, safe math reader for graph formulas like "2x^2 - sin(x)".
// It never runs the text as code: it reads it into a tree, then walks that tree.
// The same tree gives numbers (to draw on Discover) and pgfplots code (for the PDF).

const FUNCTIONS = ["sin", "cos", "tan", "asin", "acos", "atan", "sqrt", "exp", "ln", "log", "abs"] as const;
type FnName = (typeof FUNCTIONS)[number];

export type Node =
  | { t: "num"; v: number }
  | { t: "x" }
  | { t: "y" } // a second variable, for formulas of x and y (vector fields)
  | { t: "a" } // the letter a: the number a moving graph sweeps (lib/graphs/motion.ts); 1 when nothing moves
  | { t: "const"; name: "pi" | "e" }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  | { t: "fn"; name: FnName; a: Node };

type Token = { kind: "num"; v: number; at: number } | { kind: "name" | "op"; v: string; at: number };

export const MAX_EXPR_LENGTH = 200;
const MAX_DEPTH = 50; // how deeply brackets may nest

// "2x^2" → [2] [x] [^] [2]
function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t") {
      i++;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i));
    if (num) {
      tokens.push({ kind: "num", v: Number(num[0]), at: i });
      i += num[0].length;
      continue;
    }
    const name = /^[a-z]+/i.exec(src.slice(i));
    if (name) {
      tokens.push({ kind: "name", v: name[0].toLowerCase(), at: i });
      i += name[0].length;
      continue;
    }
    if ("+-*/^()".includes(c)) {
      tokens.push({ kind: "op", v: c, at: i });
      i++;
      continue;
    }
    throw new Error(`Unexpected "${c}" at position ${i + 1}`);
  }
  return tokens;
}

// Order of operations, lowest first:  + −   then  × ÷ (and "2x")   then  −x   then  ^ (right to left).
// vars: the names that mean "the variable". ["x"] for y = f(x), ["t"] for parametric, ["theta", "t"] for polar.
// yVars: names for a second variable, e.g. ["y"] for F(x, y). Empty = only one variable.
export function parse(src: string, vars: readonly string[] = ["x"], yVars: readonly string[] = []): Node {
  if (src.length > MAX_EXPR_LENGTH) throw new Error(`Formula is too long (max ${MAX_EXPR_LENGTH} characters)`);
  const tokens = tokenize(src.replace(/θ/g, " theta ")); // θ can be typed directly
  if (tokens.length === 0) throw new Error("Type a formula, like x^2");
  let pos = 0;
  let depth = 0;

  const peek = () => tokens[pos];
  const isOp = (v: string) => peek()?.kind === "op" && peek()?.v === v;
  const expectClose = () => {
    if (!isOp(")")) throw new Error('Missing ")"');
    pos++;
  };
  // Can a new factor start here? Allows "2x", "3sin(x)", "2(x+1)".
  const startsFactor = () => {
    const tk = peek();
    return !!tk && (tk.kind === "num" || tk.kind === "name" || (tk.kind === "op" && tk.v === "("));
  };

  function expr(): Node {
    if (++depth > MAX_DEPTH) throw new Error("Formula is nested too deeply");
    let node = term();
    while (isOp("+") || isOp("-")) {
      const op = tokens[pos++].v as "+" | "-";
      node = { t: "bin", op, a: node, b: term() };
    }
    depth--;
    return node;
  }

  function term(): Node {
    let node = unary();
    for (;;) {
      if (isOp("*") || isOp("/")) {
        const op = tokens[pos++].v as "*" | "/";
        node = { t: "bin", op, a: node, b: unary() };
      } else if (startsFactor()) {
        node = { t: "bin", op: "*", a: node, b: power() }; // "2x" means 2*x
      } else {
        return node;
      }
    }
  }

  function unary(): Node {
    if (isOp("-")) {
      pos++;
      return { t: "neg", a: unary() };
    }
    if (isOp("+")) {
      pos++;
      return unary();
    }
    return power();
  }

  // -x^2 = -(x^2), and 2^3^2 = 2^(3^2): the exponent is read with unary(), which calls power() again.
  function power(): Node {
    const base = primary();
    if (isOp("^")) {
      pos++;
      return { t: "bin", op: "^", a: base, b: unary() };
    }
    return base;
  }

  function primary(): Node {
    const tk = tokens[pos];
    if (!tk) throw new Error("Formula ends too early");
    if (tk.kind === "num") {
      pos++;
      return { t: "num", v: tk.v };
    }
    if (tk.kind === "op" && tk.v === "(") {
      pos++;
      const inner = expr();
      expectClose();
      return inner;
    }
    if (tk.kind === "name") {
      pos++;
      if (vars.includes(tk.v)) return { t: "x" }; // "x" in the tree = the variable, whatever it's called
      if (yVars.includes(tk.v)) return { t: "y" };
      if (tk.v === "pi" || tk.v === "e") return { t: "const", name: tk.v };
      if (tk.v === "a") return { t: "a" };
      if ((FUNCTIONS as readonly string[]).includes(tk.v)) {
        if (!isOp("(")) throw new Error(`Write ${tk.v}(...) with brackets`);
        pos++;
        const arg = expr();
        expectClose();
        return { t: "fn", name: tk.v as FnName, a: arg };
      }
      throw new Error(`Unknown name "${tk.v}". Use ${[vars[0], ...yVars].join(", ")}, pi, e, or ${FUNCTIONS.join(", ")}`);
    }
    throw new Error(`Unexpected "${tk.v}" at position ${tk.at + 1}`);
  }

  const root = expr();
  const extra = tokens[pos];
  if (extra) throw new Error(`Unexpected "${extra.v}" at position ${extra.at + 1}`);
  return root;
}

// What the letter a is worth right now. Formulas are worked out in one go (never across an await), so
// whoever draws a frame sets a for that frame with withParam, and it's put back after.
let PARAM = 1;
export function withParam<T>(a: number, work: () => T): T {
  const was = PARAM;
  PARAM = Number.isFinite(a) ? a : 1;
  try {
    return work();
  } finally {
    PARAM = was;
  }
}
// Does this formula use a?
export function usesParam(node: Node): boolean {
  if (node.t === "a") return true;
  if (node.t === "neg" || node.t === "fn") return usesParam(node.a);
  return node.t === "bin" ? usesParam(node.a) || usesParam(node.b) : false;
}

// The formula's value at one x.
export function evaluate(node: Node, x: number, y = 0): number {
  switch (node.t) {
    case "num":
      return node.v;
    case "a":
      return PARAM;
    case "x":
      return x;
    case "y":
      return y;
    case "const":
      return node.name === "pi" ? Math.PI : Math.E;
    case "neg":
      return -evaluate(node.a, x, y);
    case "bin": {
      const a = evaluate(node.a, x, y);
      const b = evaluate(node.b, x, y);
      if (node.op === "+") return a + b;
      if (node.op === "-") return a - b;
      if (node.op === "*") return a * b;
      if (node.op === "/") return a / b;
      return Math.pow(a, b);
    }
    case "fn": {
      const a = evaluate(node.a, x, y);
      if (node.name === "ln") return Math.log(a);
      if (node.name === "log") return Math.log10(a);
      return Math[node.name](a); // sin, cos, tan, asin, acos, atan, sqrt, exp, abs
    }
  }
}

// pgfplots' sin/cos/tan take DEGREES and asin/acos/atan return degrees,
// so: sin(x) → sin(deg(x)), asin(x) → rad(asin(x)). Brackets everywhere keep the order of operations.
export function toPgf(node: Node): string {
  switch (node.t) {
    case "num":
      return String(node.v);
    case "a":
      return `(${Math.round(PARAM * 1e6) / 1e6})`; // the PDF stands still: a is a number in it
    case "x":
      return "x";
    case "y":
      return "y";
    case "const":
      return node.name; // pgfplots knows pi and e
    case "neg":
      return `(-${toPgf(node.a)})`;
    case "bin":
      return `(${toPgf(node.a)}${node.op}${toPgf(node.b)})`;
    case "fn": {
      const a = toPgf(node.a);
      if (node.name === "sin" || node.name === "cos" || node.name === "tan") return `${node.name}(deg(${a}))`;
      if (node.name === "asin" || node.name === "acos" || node.name === "atan") return `rad(${node.name}(${a}))`;
      if (node.name === "log") return `log10(${a})`;
      return `${node.name}(${a})`; // sqrt, exp, ln, abs
    }
  }
}

// n+1 evenly spaced points from xMin to xMax. Undefined values (like 1/x at 0) become null = a gap in the line.
export function sampleFunction(node: Node, xMin: number, xMax: number, n = 200): ([number, number] | null)[] {
  const points: ([number, number] | null)[] = [];
  for (let i = 0; i <= n; i++) {
    const x = xMin + ((xMax - xMin) * i) / n;
    const y = evaluate(node, x);
    points.push(Number.isFinite(y) ? [x, y] : null);
  }
  return points;
}
