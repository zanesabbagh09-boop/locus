// The names in a world (tags.ts): node --test components/locus/tags.test.mjs (npm run test:map runs it too).
import test from "node:test";
import assert from "node:assert/strict";
import { tagger } from "./tags.ts";

const rng = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0), ((seed ^ (seed >>> 13)) >>> 0) / 4294967296);
// a pen that draws nothing: a letter is as wide as a mono letter is
const pen = () => new Proxy({ measureText: (s) => ({ width: s.length * 6.6 }) }, { get: (t, k) => t[k] ?? (() => {}), set: () => true });
const crossing = (all) => all.flatMap(([i, a], k) => all.slice(0, k).filter(([, b]) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]).map(([j]) => `${i} on ${j}`));

// a frame of things moving about, each its own way, out of the frame and back; their names come and go, as they do when
// you move through a world
function* moving(seed, { many = 44, w = 1100, h = 720, frames = 500 } = {}) {
  const r = rng(seed);
  const things = Array.from({ length: many }, (_, i) => ({ id: `n${i}`, x: r() * w, y: r() * h, vx: (r() - 0.5) * 36, vy: (r() - 0.5) * 18, size: r() < 0.3 ? 40 + 90 * r() : 4 + 12 * r(), text: "a name of some length here".slice(0, 6 + Math.floor(r() * 20)), rank: 1 + r() * 4, on: r() < 0.7 }));
  for (let f = 0; f < frames; f++) {
    for (const t of things) {
      [t.x, t.y] = [t.x + t.vx, t.y + t.vy];
      if (t.x < -200 || t.x > w + 200) t.vx *= -1;
      if (t.y < -100 || t.y > h + 100) t.vy *= -1;
      if (r() < 0.02) t.on = !t.on;
    }
    yield things.filter((t) => t.on).map((t) => ({ id: t.id, text: t.text, x: t.x, y: t.y, r: t.size, rank: t.rank, look: "box", hang: t.size > 70 ? [150, 26] : undefined })); // (the big ones have an equation under their name)
  }
}

test("names never lie on each other, on any frame, however things move", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const names = tagger("mono");
    let [f, most] = [0, 0];
    for (const tags of moving(seed)) {
      names.draw(pen(), tags, { w: 1100, h: 720, px: 10.5, dt: 1 / 60 });
      const bad = crossing(names.all());
      assert.equal(bad.length, 0, `seed ${seed}, frame ${f}: ${bad[0]}`);
      most = Math.max(most, names.all().length);
      f++;
    }
    assert.ok(most > 12, `only ${most} names showed`);
  }
});

test("a name stays in the frame, and off the page's own words", () => {
  const out = [[0, 500, 260, 720], [920, 0, 1100, 180]];
  const names = tagger("mono");
  for (const tags of moving(5, { frames: 300 })) {
    names.draw(pen(), tags, { w: 1100, h: 720, px: 10.5, dt: Infinity, out });
    for (const [id, b] of names.all()) {
      assert.ok(b[0] >= 3 && b[1] >= 3 && b[2] <= 1097 && b[3] <= 717, `${id} runs out of the frame: ${b}`);
      for (const o of out) assert.ok(!(b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]), `${id} is over the page's words`);
    }
  }
});

test("what's pointed at is always named, even in a corner, and keeps off you when it can", () => {
  const you = { id: "you", x: 550, y: 360, r: 60, never: true };
  for (const [x, y] of [[2, 2], [1098, 718], [2, 718], [550, 5], [480, 340], [640, 400]]) {
    const names = tagger("mono");
    names.draw(pen(), [{ id: "t", text: "a rather long title for a paper about things", note: "may 2, 2021", x, y, r: 5, rank: 0.1, look: "solid", must: true }], { w: 1100, h: 720, px: 10.5, dt: Infinity, rounds: [you] });
    const b = Object.fromEntries(names.all()).t;
    assert.ok(b && b[0] >= 3 && b[1] >= 3 && b[2] <= 1097 && b[3] <= 717, `at ${x},${y}: ${b}`);
    assert.ok(!(b[0] < 550 + 60 && b[2] > 550 - 60 && b[1] < 360 + 60 && b[3] > 360 - 60), `at ${x},${y} it lies on you`);
  }
});

test("an equation under a name is in the frame too, and dropped before the name is", () => {
  const at = (x, y, out = []) => {
    const names = tagger("mono");
    names.draw(pen(), [{ id: "s", text: "skill ceiling", x, y, r: 90, rank: 1, look: "box", hang: [200, 30] }], { w: 390, h: 700, px: 9.5, dt: Infinity, out });
    return { name: Object.fromEntries(names.all()).s, corner: names.hangOf("s") };
  };
  for (const [x, y] of [[90, 300], [195, 300], [300, 300], [200, 620]]) {
    const { name, corner } = at(x, y);
    assert.ok(corner && corner[0] >= 3 && corner[0] + 200 <= 387 && corner[1] + 30 <= 697, `at ${x},${y}: ${corner}`);
    assert.ok(corner[1] >= name[1] + 9.5 * 1.75, "it's written over the name");
  }
  // (room for the name alone: a strip too low for both)
  const { name, corner } = at(195, 300, [[0, 0, 390, 208], [0, 240, 390, 700]]);
  assert.ok(name, "the name went too");
  assert.equal(corner, null);
});
