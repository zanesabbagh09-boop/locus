// node --test lib/locus/map/curves.test.mjs (npm run test:map): the curves a subject stands as, and how they grow.
import test from "node:test";
import assert from "node:assert/strict";
import katex from "katex";
import { CURVE_KEYS, curveOf, MOST_LINES } from "./curves.ts";
import { plotOf } from "./equation.ts";
import { growthOf, lineOf } from "./growth.ts";

const plot = plotOf(String.raw`y = e^{-x/4} \cos(2x)`);
const of = (key) => curveOf(key, key === "plot" ? plot : null);
const dots = (line) => Array.from({ length: line.length / 4 }, (_, i) => [...line.subarray(i * 4, i * 4 + 4)]);
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test("every curve has all its lines, inside its budget and its ball, and a rule that typesets", () => {
  for (const key of CURVE_KEYS) {
    const { lines, tex, reach } = of(key);
    assert.equal(lines.length, MOST_LINES, key);
    const all = lines.flatMap(dots);
    assert.ok(all.length >= 700 && all.length <= 4000, `${key}: ${all.length} dots`);
    assert.ok(lines.every((l) => l.length >= 4 * 20), `${key}: a line with ${Math.min(...lines.map((l) => l.length / 4))} dots`);
    assert.ok(all.every((p) => p.every(Number.isFinite) && Math.hypot(p[0], p[1], p[2]) <= 1.0001 && p[3] >= 0 && p[3] <= 1.0001), key);
    assert.ok(reach.every((r) => r > 0.1 && r <= 1.0001), `${key}: ${reach}`);
    assert.ok(tex, key);
    katex.renderToString(tex, { throwOnError: true });
  }
});

test("a line is a dotted line: its dots are evenly apart, and it's not a smear or a scatter", () => {
  for (const key of CURVE_KEYS) {
    const line = dots(of(key).lines[0]);
    const steps = line.slice(1).map((p, i) => far(p, line[i])).sort((a, b) => a - b);
    const middle = steps[steps.length >> 1];
    const odd = steps.filter((d) => d > middle * 1.35 || d < middle * 0.5).length;
    assert.ok(odd <= Math.max(3, steps.length * 0.12), `${key}: ${odd} of ${steps.length} steps are uneven`);
  }
});

test("no two lines of a curve are the same line", () => {
  for (const key of CURVE_KEYS) {
    const { lines } = of(key);
    const few = lines.map((l) => dots(l).filter((_, i) => i % 6 === 0));
    lines.forEach((line, i) => {
      const own = dots(line);
      for (let j = 0; j < i; j++) assert.ok(few[j].some((p) => own.every((q) => far(p, q) > 0.012)), `${key}: line ${i} lies on line ${j}`);
    });
  }
});

test("the same every time; an equation of someone's own is its own curve", () => {
  const other = curveOf("plot", plotOf("y = x^2"));
  assert.notDeepEqual(other.lines[0], of("plot").lines[0]);
  assert.equal(curveOf("rose"), curveOf("rose"));
});

test("growth: a line a paper; ideas count half, drafts nothing; bigger, but never more than 2.5 times", () => {
  const g = (papers, ideas = 0, drafts = 0) => growthOf({ papers, ideas, drafts });
  assert.deepEqual([0, 1, 2, 3, 7, 24, 25, 100].map((n) => g(n).lines), [0, 1, 2, 3, 7, 24, 24, 24]);
  assert.deepEqual([g(0, 1), g(0, 0, 1)].map((x) => [x.lines, x.faint]), [[1, true], [1, true]]);
  assert.equal(g(1, 0, 9).score, 1);
  assert.equal(g(1, 3).score, 2.5);
  assert.equal(g(1).size, 1);
  const sizes = [1, 2, 3, 4, 6, 7, 10, 15, 20, 26, 30, 50, 100, 1000].map((n) => g(n).size);
  sizes.forEach((s, i) => i && assert.ok(s >= sizes[i - 1] && s <= 2.5));
  assert.ok(sizes[1] > 1.1 && g(30).size > 2.49);
  assert.deepEqual([0, 5, 23, 24, 50].map(lineOf), [0, 5, 23, 0, 2]);
});
