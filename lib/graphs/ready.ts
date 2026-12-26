import { cleanReady, isClean } from "./clean";
import { parse } from "./expr";
import { distributionProblem } from "./stats";
import type { GraphSpec, Series } from "./types";

const bad = (expr: string, vars: readonly string[] = ["x"], yVars: readonly string[] = []) => {
  try {
    parse(expr, vars, yVars);
    return false;
  } catch {
    return true;
  }
};

function broken(s: Series): boolean {
  switch (s.kind) {
    case "function": return bad(s.expr);
    case "distribution": return distributionProblem(s.dist, s.params) !== null;
    case "parametric": return bad(s.xExpr, ["t"]) || bad(s.yExpr, ["t"]) || !(s.tMax > s.tMin);
    case "polar": return bad(s.expr, ["theta", "t"]) || !(s.thetaMax > s.thetaMin);
    case "piecewise": return s.pieces.length === 0 || s.pieces.some((pc) => bad(pc.expr));
    case "vectorfield": return bad(s.fx, ["x"], ["y"]) || bad(s.fy, ["x"], ["y"]);
    case "surface": return bad(s.expr, ["x"], ["y"]);
    case "curve3d": return bad(s.xExpr, ["t"]) || bad(s.yExpr, ["t"]) || bad(s.zExpr, ["t"]) || !(s.tMax > s.tMin);
    default: return false;
  }
}

// Can this graph go into a paper: does it have something to draw, and can all of it be drawn?
export function graphIsReady(g: GraphSpec): boolean {
  if (isClean(g)) return cleanReady(g);
  if (g.series.length === 0 || !(g.xMax > g.xMin) || (g.xLog && !(g.xMin > 0))) return false;
  return !g.series.some(broken);
}
