import type { Node } from "./expr";

// A graph's formula as LaTeX sets it: sin(x) cos(y) → \sin x \cos y, x/2 → \frac{x}{2}.
const rank = (n: Node): number => (n.t === "bin" ? (n.op === "+" || n.op === "-" ? 1 : n.op === "*" ? 2 : n.op === "^" ? 4 : 5) : n.t === "neg" ? 1 : n.t === "fn" ? 3 : 5);
const wrap = (n: Node, least: number) => (rank(n) < least ? `\\left(${toTex(n)}\\right)` : toTex(n));

export function toTex(n: Node): string {
  switch (n.t) {
    case "num":
      return String(n.v);
    case "const":
      return n.name === "pi" ? "\\pi " : "e";
    case "neg":
      return `-${wrap(n.a, 2)}`;
    case "fn": {
      if (n.name === "sqrt") return `\\sqrt{${toTex(n.a)}}`;
      if (n.name === "abs") return `\\left|${toTex(n.a)}\\right|`;
      if (n.name === "exp") return `e^{${toTex(n.a)}}`;
      const name = n.name.startsWith("a") ? `arc${n.name.slice(1)}` : n.name;
      return `\\${name}${rank(n.a) === 5 ? ` ${toTex(n.a)}` : `\\left(${toTex(n.a)}\\right)`}`;
    }
    case "bin":
      if (n.op === "/") return `\\frac{${toTex(n.a)}}{${toTex(n.b)}}`;
      if (n.op === "^") return `${n.a.t === "bin" || n.a.t === "fn" ? `\\left(${toTex(n.a)}\\right)` : wrap(n.a, 5)}^{${toTex(n.b)}}`;
      if (n.op === "*") {
        const b = wrap(n.b, 2);
        return `${wrap(n.a, 2)}${/^[\d-]/.test(b) ? " \\cdot " : " \\, "}${b}`;
      }
      return `${toTex(n.a)} ${n.op} ${wrap(n.b, n.op === "-" ? 2 : 1)}`;
    default:
      return n.t;
  }
}
