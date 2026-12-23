// node --test lib/locus/rings.test.mjs (npm run test:rings): papers to rings to arcs to dots.
import test from "node:test";
import assert from "node:assert/strict";
import { demoWriting, NOW, writingOf } from "./fixtures.ts";
import { monthOf } from "./months.ts";
import { fitted, hit, homeOf, lengthOf, radiusAt, settled, trunkOf, widthOf } from "./rings.ts";
import { rng } from "./space.ts";
import { place, reaches, STEEPEST, TILT, unplace } from "./view.ts";

const TURN = 2 * Math.PI;
const DEG = Math.PI / 180;
const options = { who: "someone", now: NOW, reach: 350 };
const trunk = (writing, view = "public", more = {}) => trunkOf(writing, view, { ...options, ...more });
const paper = (id, date, more = {}) => ({ id: `paper:${id}`, kind: "paper", title: id, field: "Physics", date, href: `/p/${id}`, words: 3000, ...more });
const only = (...papers) => ({ papers, ideas: [], drafts: [] });

// Everything that has to hold of any trunk at all.
function sound(t, name) {
  const angles = Array.from({ length: 180 }, (_, i) => i * 2 * DEG);
  t.rings.forEach((ring, i) => {
    assert.equal(ring.month, t.rings[0].month + i, `${name}: a ring for every month`);
    assert.ok(ring.dots.length >= 24 && ring.dots.every(Number.isFinite), `${name}: ring ${i} has its dots`);
    for (const a of angles) {
      const gap = radiusAt(ring, a) - (i ? radiusAt(t.rings[i - 1], a) : 0);
      assert.ok(gap > 1, `${name}: ring ${i} is ${gap.toFixed(2)}px from the one inside it`);
    }
  });
  const on = t.rings.map(() => []);
  for (const arc of t.arcs) {
    on[arc.ring].push(arc);
    const long = arc.end - arc.start;
    assert.ok(long > 0 && long < TURN, `${name}: ${arc.id} is ${(long / DEG).toFixed(1)}° long`);
    assert.ok(arc.dots.length >= 6, `${name}: ${arc.id} has dots`);
    for (let i = 0; i < arc.dots.length; i += 2) {
      const [x, y] = [arc.dots[i], arc.dots[i + 1]];
      const a = Math.atan2(y, x);
      const past = (((a - arc.start) % TURN) + TURN) % TURN;
      assert.ok(past <= long + 1e-3 || past > TURN - 1e-3, `${name}: a dot of ${arc.id} is off its end`);
      assert.ok(Math.abs(Math.hypot(x, y) - radiusAt(t.rings[arc.ring], a)) < 1.61, `${name}: a dot of ${arc.id} is off its ring`);
    }
  }
  // no two on a ring lie on each other: walked round, each starts after the last has ended
  on.forEach((arcs, i) => {
    const round = [...arcs].map((a) => ({ start: ((a.start % TURN) + TURN) % TURN, long: a.end - a.start, id: a.id })).sort((a, b) => a.start - b.start);
    round.forEach((a, j) => {
      const next = round[(j + 1) % round.length];
      const room = j + 1 < round.length ? next.start - a.start : next.start + TURN - a.start;
      assert.ok(a.long < room - 1e-9, `${name}: ${a.id} runs into ${next.id} on ring ${i}`);
    });
  });
  assert.ok(t.radius <= 350 * 1.12 && t.radius >= t.rings.at(-1).radius, `${name}: ${t.radius.toFixed(0)}px out`);
}

test("0, 1, 2, 10, 50 and 500 papers: every paper once, on its month's ring; nothing overlaps, nothing is cut off", () => {
  for (const n of [0, 1, 2, 10, 50, 500]) {
    const w = demoWriting(String(n));
    for (const view of ["public", "own"]) {
      const t = trunk(w, view);
      sound(t, `${n} papers, ${view}`);
      const papers = t.arcs.filter((a) => a.kind === "paper");
      assert.deepEqual(papers.map((a) => a.id).sort(), w.papers.map((p) => p.id).sort());
      for (const a of papers) assert.equal(t.rings[a.ring].month, monthOf(a.date), `${a.id} is on its month's ring`);
      assert.equal(t.rings.at(-1).month, monthOf(NOW), "the outer edge is this month");
      if (n) assert.equal(t.rings[0].month, Math.min(...w.papers.map((p) => monthOf(p.date))), "the middle is the first paper's month");
    }
  }
});

test("the smaller screens too, and the odd writers", () => {
  for (const reach of [90, 175, 350]) for (const demo of ["gaps", "one-field", "sample", "7", "120"]) {
    const t = trunk(demoWriting(demo), "own", { reach });
    sound(t, `${demo} at ${reach}`);
    assert.ok(t.radius <= reach * 1.12, `${demo}: ${t.radius.toFixed(0)}px of ${reach}`);
  }
});

test("nothing yet: one faint ring", () => {
  const t = trunk({ papers: [], ideas: [], drafts: [] });
  assert.equal(t.rings.length, 1);
  assert.equal(t.arcs.length, 0);
  assert.equal(t.rings[0].month, monthOf(NOW));
});

test("one paper: one small ring with one arc in it", () => {
  const t = trunk(demoWriting("1"), "own");
  assert.equal(t.rings.length, 1);
  assert.equal(t.arcs.length, 1);
  assert.ok(t.radius < 50, `${t.radius.toFixed(0)}px: a seed`);
});

test("it grows: more months are bigger, and what has grown keeps its shape", () => {
  const sizes = ["1", "2", "10", "50"].map((n) => trunk(demoWriting(n)).radius);
  sizes.reduce((a, b) => (assert.ok(b > a * 1.2, sizes.map(Math.round).join(" ")), b));
  // a month later (while there's room) nothing inside has moved
  const w = demoWriting("2");
  const [now, later] = [trunk(w), trunk(w, "public", { now: NOW + 31 * 86_400_000 })];
  assert.equal(later.rings.length, now.rings.length + 1);
  assert.deepEqual(later.rings.slice(0, -1), now.rings);
  assert.deepEqual(later.arcs, now.arcs);
});

test("an empty month is a thin ring with nothing on it", () => {
  const t = trunk(only(paper("a", Date.UTC(2026, 5, 3)), paper("b", Date.UTC(2026, 9, 9), { words: 9000 })));
  assert.deepEqual(t.rings.map((r) => r.papers), [1, 0, 0, 0, 1, 0, 0], "june to december");
  const width = t.rings.map((r, i) => r.radius - (i ? t.rings[i - 1].radius : 0));
  for (const i of [1, 2, 3, 5, 6]) assert.ok(width[4] > 2.5 * width[i], "the busy month is the wide one");
  assert.deepEqual([...new Set(t.arcs.map((a) => a.ring))], [0, 4]);
  sound(t, "gaps");
});

test("two papers in a month share its ring, side by side, whatever they're about", () => {
  for (const [f, g] of [["Physics", "Physics"], ["Physics", "Biology"], ["Mathematics", "Other"]]) {
    const t = trunk(only(paper("a", Date.UTC(2026, 11, 3), { field: f, words: 20_000 }), paper("b", Date.UTC(2026, 11, 20), { field: g, words: 20_000 })));
    assert.deepEqual(t.arcs.map((a) => a.ring), [0, 0]);
    sound(t, `${f} and ${g}`);
  }
});

test("how long an arc is: by its words, from 15° to 120°", () => {
  const long = (words) => lengthOf(words) / DEG;
  for (const w of [0, 1, 40, 500]) assert.ok(Math.abs(long(w) - 15) < 1e-9, `${w} words: ${long(w)}°`);
  for (const w of [30_000, 400_000]) assert.ok(Math.abs(long(w) - 120) < 1e-9, `${w} words: ${long(w)}°`);
  const steps = [600, 1200, 2400, 4800, 9600, 19_200].map(long);
  steps.reduce((a, b) => (assert.ok(b > a * 1.2, steps.map(Math.round).join(" ")), b));
  const t = trunk(only(paper("huge", Date.UTC(2026, 10, 3), { words: 2_000_000 }), paper("tiny", Date.UTC(2026, 11, 3), { words: 12 })));
  assert.deepEqual(t.arcs.map((a) => Math.round((a.end - a.start) / DEG)), [120, 15]);
  sound(t, "a tiny one and a huge one");
  const seed = trunk(only(paper("tiny", NOW, { words: 12 }))).arcs[0];
  assert.ok(Math.round((seed.end - seed.start) * seed.radius) >= 7, "on the smallest ring too it's long enough to see");
});

test("how wide a ring is: by the month's words, and never nothing", () => {
  assert.ok(widthOf(0) > 0);
  [0, 500, 3000, 20_000].map(widthOf).reduce((a, b) => (assert.ok(b > a + 2), b));
  assert.ok(widthOf(1e9) < 2 * widthOf(20_000), "however much");
  for (const [n, reach] of [[3, 350], [30, 350], [300, 350], [300, 90]]) {
    const widths = fitted(Array.from({ length: n }, (_, i) => widthOf((i % 5) * 4000)), reach);
    assert.ok(widths.reduce((a, b) => a + b, 0) <= reach, `${n} rings fit in ${reach}`);
    assert.ok(Math.min(...widths) > 0.2);
  }
});

test("a month with far too much in it: all of it is there, shorter, and still apart", () => {
  for (const n of [12, 60, 200]) {
    const r = rng(n);
    const papers = Array.from({ length: n }, (_, i) => paper(`p${i}`, Date.UTC(2026, 11, 1 + (i % 20)), { words: 200 + 30_000 * r(), field: ["Psychology", "Physics", "Other"][i % 3] }));
    const t = trunk({ papers, ideas: [], drafts: Array.from({ length: 5 }, (_, i) => ({ ...paper(`d${i}`, NOW), id: `draft:${i}`, kind: "draft" })) }, "own");
    assert.equal(t.arcs.length, n + 5);
    sound(t, `${n} in a month`);
  }
});

test("a hundred drafts and one paper: the paper is as long as it would be without them", () => {
  const p = paper("a", NOW - 86_400_000);
  const drafts = Array.from({ length: 100 }, (_, i) => ({ ...paper(`d${i}`, NOW), id: `draft:${i}`, kind: "draft", href: null }));
  const long = (t) => t.arcs.filter((a) => a.kind === "paper").map((a) => +(a.end - a.start).toFixed(6));
  const own = trunk({ papers: [p], ideas: [], drafts }, "own");
  sound(own, "a hundred drafts");
  assert.deepEqual(long(own), long(trunk(only(p))));
  const theirs = own.arcs.filter((a) => a.kind === "draft").reduce((sum, a) => sum + a.end - a.start, 0);
  assert.ok(theirs < 0.6 * TURN, "and there's still room on the ring");
});

test("each subject has its own direction, and over the months its arcs line up along it", () => {
  const t = trunk(demoWriting("500"));
  for (const { field, count } of t.fields) {
    const arcs = t.arcs.filter((a) => a.field === field && a.kind === "paper");
    const [x, y] = arcs.reduce(([x, y], a) => [x + Math.cos((a.start + a.end) / 2), y + Math.sin((a.start + a.end) / 2)], [0, 0]);
    const off = Math.abs(((Math.atan2(y, x) - homeOf(field) + 5 * Math.PI) % TURN) - Math.PI) / DEG;
    assert.ok(off < 22, `${field}: ${off.toFixed(0)}° from home`); // (half of what's between two; a busy neighbour pushes)
    assert.ok(Math.hypot(x, y) / arcs.length > 0.8, `${field}: ${count} arcs, all over the place`);
  }
  assert.equal(new Set(t.fields.map((f) => Math.round(homeOf(f.field) / DEG))).size, 8, "eight directions");
});

test("the same papers give the same picture, in whatever order they're read; someone else's is another", () => {
  const w = demoWriting("50");
  const mixed = { papers: [...w.papers].reverse(), ideas: [...w.ideas].reverse(), drafts: [...w.drafts].reverse() };
  assert.deepEqual(trunk(w, "own"), trunk(structuredClone(w), "own"));
  assert.deepEqual(trunk(w, "own"), trunk(mixed, "own"));
  assert.notDeepEqual(trunk(w, "own").arcs[0].dots, trunk(w, "own", { who: "someone else" }).arcs[0].dots);
});

test("privacy: a draft is on nobody's rings but its writer's own", () => {
  const w = demoWriting("50");
  w.papers.push({ ...w.drafts[0], id: "draft:misfiled", kind: "paper" });
  const theirs = trunk(w, "public");
  assert.ok(theirs.arcs.every((a) => a.kind !== "draft" && !a.id.startsWith("draft:")));
  assert.equal(theirs.drafts, 0);
  const without = trunk({ papers: w.papers.filter((p) => !p.id.startsWith("draft:")), ideas: w.ideas, drafts: [] }, "public");
  assert.deepEqual(theirs, without, "not a dot of it is different for there being one");
  const own = trunk(w, "own");
  const drafts = own.arcs.filter((a) => a.kind === "draft");
  assert.equal(drafts.length, own.drafts);
  assert.equal(drafts.length, 2);
  for (const d of drafts) {
    assert.equal(d.ring, own.rings.length - 1, "on the ring that's still growing");
    assert.equal(d.color, "#ffffff", "grey, not its field's color");
  }
  assert.deepEqual(own.fields, theirs.fields, "and not counted among what's published");
});

test("an idea is a short, thin arc beside the paper it builds on; by itself, on its own month's ring", () => {
  const idea = (id, date, buildsOn) => ({ id: `idea:${id}`, kind: "idea", title: id, field: "Biology", date, href: null, words: 9, buildsOn });
  const p = paper("a", Date.UTC(2026, 9, 4), { field: "Biology" });
  const t = trunk({ papers: [p, paper("b", Date.UTC(2026, 10, 4))], ideas: [idea("on it", Date.UTC(2026, 11, 2), p.id), idea("alone", Date.UTC(2026, 11, 3), null), idea("early", Date.UTC(2025, 1, 3), "paper:someone else's")], drafts: [] });
  const [on, alone, early, a] = ["idea:on it", "idea:alone", "idea:early", "paper:a"].map((id) => t.arcs.find((x) => x.id === id));
  assert.equal(on.ring, a.ring);
  assert.ok(on.start - a.end > 0 && (on.start - a.end) * on.radius < 8, "a few px from its end");
  assert.equal(on.color, a.color);
  const thick = (x) => x.dots.length / 2 / ((x.end - x.start) * x.radius);
  assert.ok(thick(on) < 0.75 * thick(a), "half the dots");
  assert.equal(alone.ring, 2);
  assert.equal(early.ring, 0, "older than the first paper: on the first ring");
  sound(t, "ideas");
  assert.equal(trunk({ papers: [], ideas: [idea("first", Date.UTC(2026, 10, 3), null)], drafts: [] }).rings.length, 2, "nothing published: from the first idea");
});

test("your own field colors win", () => {
  const t = trunk(demoWriting("50"), "public", { colorOf: (f) => (f === "Psychology" ? "#123456" : "#abcdef") });
  for (const a of t.arcs) assert.equal(a.color, a.field === "Psychology" ? "#123456" : "#abcdef");
  assert.ok(t.fields.some((f) => f.color === "#123456"));
});

test("going round a circle: left alone if there's room, moved apart if there isn't, in the same order", () => {
  assert.deepEqual(settled([]), []);
  assert.deepEqual(settled([{ at: 1, half: 0.2 }, { at: 3, half: 0.2 }]).map((a) => +a.toFixed(6)), [1, 3]);
  const r = rng(7);
  for (let k = 0; k < 400; k++) {
    const n = 1 + Math.floor(r() * 12);
    const full = r() < 0.3 ? 0.999 : r();
    const share = Array.from({ length: n }, () => 0.1 + r());
    const all = share.reduce((a, b) => a + b, 0);
    const want = share.map((s) => ({ at: 20 * (r() - 0.5), half: ((s / all) * full * TURN) / 2 }));
    const got = settled(want).map((a, i) => ({ at: ((a % TURN) + TURN) % TURN, half: want[i].half })).sort((a, b) => a.at - b.at);
    got.forEach((a, j) => {
      const b = got[(j + 1) % n];
      const gap = b.at - a.at + (j + 1 < n ? 0 : TURN) - a.half - b.half;
      assert.ok(n === 1 || gap > -1e-6, `${n} of them, ${(100 * full).toFixed(0)}% full: ${gap}`);
    });
  }
});

test("what's at a point: the arc, else the ring, else nothing", () => {
  const t = trunk(demoWriting("gaps"));
  for (const [i, a] of t.arcs.entries()) {
    const m = (a.start + a.end) / 2;
    assert.deepEqual(hit(t, a.radius * Math.cos(m), a.radius * Math.sin(m), 3), { arc: i });
  }
  const bare = t.rings.findIndex((r) => !r.papers);
  const [x, y] = [t.rings[bare].dots[0], t.rings[bare].dots[1]];
  assert.deepEqual(hit(t, x, y, 1.5), { ring: bare });
  assert.equal(hit(t, 2 * t.radius, 0, 6), null);
  assert.equal(hit(t, 0, 0, 6), null);
});

test("seen turned and tilted: there and back again, and its near edge is the lower and the bigger one", () => {
  const r = rng(3);
  for (let i = 0; i < 300; i++) {
    const seen = { x: 700, y: 400, zoom: 0.7 + 5 * r(), turn: 9 * r(), tilt: STEEPEST * r(), far: 960 };
    const [a, d] = [TURN * r(), 300 * Math.sqrt(r())];
    const [x, y] = [d * Math.cos(a), d * Math.sin(a)];
    const [sx, sy] = place(seen, x, y);
    const back = unplace(seen, sx, sy);
    assert.ok(Math.hypot(back[0] - x, back[1] - y) < 1e-6, `${x}, ${y} comes back as ${back}`);
  }
  const seen = { x: 0, y: 0, zoom: 1, turn: 0, tilt: TILT, far: 3.2 * 300 };
  const [top, bottom] = [place(seen, 0, 300), place(seen, 0, -300)];
  assert.ok(top[1] < 0 && bottom[1] > -top[1] && bottom[2] > 1 && top[2] < 1);
  const [above, below] = reaches(300, seen);
  assert.ok(Math.abs(above + top[1]) < 1e-9 && Math.abs(below - bottom[1]) < 1e-9);
  assert.equal(unplace({ ...seen, tilt: STEEPEST }, 0, -5000), null, "over the edge");
});
