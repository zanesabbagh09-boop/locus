// node --test lib/locus/map/world.test.mjs (npm run test:map): the world at \locus. What stands in it and how big, where
// in each of its three arrangements, what's never in someone else's view of it, and how it grows.
import test from "node:test";
import assert from "node:assert/strict";
import { homeOf } from "../view.ts";
import { FOCAL } from "../gl.ts";
import { turnOf } from "../worldGl.ts";
import { curveOf } from "./curves.ts";
import { plotOf } from "./equation.ts";
import { demoWriting, writingOf } from "./fixtures.ts";
import { buildWorld, writingHash } from "./index.ts";

const DEMOS = ["1", "2", "3", "8", "sample", "40", "psychometrics", "mixed", "200"];
const SHAPES = [0.6, 0.92, 1.25, 1.6, 2.1]; // (the frames the page sets it out for)

// Where a thing is in the frame from the eye (1: its height), and how far it reaches there.
function seenFrom(eye, aspect) {
  const m = turnOf(eye.yaw, eye.pitch);
  return ([x, y, z]) => {
    const [a, b, c] = [x - eye.target[0], y - eye.target[1], z - eye.target[2]];
    const deep = m[2] * a + m[5] * b + m[8] * c + eye.dist;
    const unit = FOCAL / 2 / deep;
    return { x: aspect / 2 + (m[0] * a + m[3] * b + m[6] * c) * unit, y: 0.5 - (m[1] * a + m[4] * b + m[7] * c) * unit, unit, deep };
  };
}

test("the constellation, first seen, is all in the frame, and nothing in it covers anything else", () => {
  for (const name of DEMOS)
    for (const aspect of SHAPES) {
      const world = buildWorld(demoWriting(name), "own", { wide: aspect });
      const edges = { left: 0.04, right: 0.04, top: 0.05, bottom: 0.05 };
      const see = seenFrom(homeOf(world, "constellation", aspect, { edges }), aspect);
      const discs = world.subjects.map((s) => {
        const spot = s.spots.constellation;
        const at = see(spot.at);
        const [side, up, down] = s.reach.map((k) => k * spot.r * at.unit);
        // (an ellipse, in the middle of what it reaches)
        return { name: s.name, x: at.x, y: at.y + (down - up) / 2, a: side, b: (up + down) / 2 };
      });
      const you = see(world.core.at.constellation);
      discs.push({ name: "you", x: you.x, y: you.y, a: world.core.r * you.unit, b: world.core.r * you.unit });
      for (const d of discs) assert.ok(d.x - d.a > 0.01 * aspect && d.x + d.a < 0.99 * aspect && d.y - d.b > 0.01 && d.y + d.b < 0.99, `?demo=${name} at ${aspect}: ${d.name} is out of the frame`);
      discs.forEach((p, i) =>
        discs.slice(0, i).forEach((q) => {
          const far = Math.hypot(p.x - q.x, p.y - q.y) || 1e-9;
          const [ux, uy] = [(p.x - q.x) / far, (p.y - q.y) / far];
          const need = Math.hypot(p.a * ux, p.b * uy) + Math.hypot(q.a * ux, q.b * uy);
          assert.ok(far > need * 0.9, `?demo=${name} at ${aspect}: ${p.name} covers ${q.name} (${(far / need).toFixed(2)})`);
        }),
      );
    }
});

test("linked subjects stand nearer each other than the rest", () => {
  const world = buildWorld(demoWriting("mixed"), "own", { wide: 1.25 });
  const [near, far] = [[], []];
  world.subjects.forEach((p, i) =>
    world.subjects.slice(0, i).forEach((q, j) => {
      const d = Math.hypot(...p.spots.constellation.flat.map((v, k) => v - q.spots.constellation.flat[k]));
      (world.between[i][j] > 0.15 ? near : far).push(d);
    }),
  );
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  assert.ok(near.length > 0 && mean(near) < mean(far), `linked ${mean(near).toFixed(2)}, not ${mean(far).toFixed(2)}`);
});

test("the timeline: each subject over the time it was written in, its papers in order, its years on the line", () => {
  for (const name of DEMOS) {
    const world = buildWorld(demoWriting(name), "own", { wide: 1.25 });
    const { axis, ticks, things, whens } = world;
    const order = things.map((_, i) => i).sort((a, b) => things[a].date - things[b].date);
    order.forEach((t, i) => i && assert.ok(whens[t] >= whens[order[i - 1]], name));
    assert.ok(whens.every((x) => x >= axis.from && x <= axis.to), `${name}: every date is on the line`);
    assert.ok(ticks.length && ticks.every((t) => t.x >= axis.from && t.x <= axis.to), `${name}: ${ticks.map((t) => t.text).join(" ")}`);
    for (const s of world.subjects) {
      const at = s.things.map((t) => whens[t]);
      const { at: [x, y], r } = s.spots.timeline;
      assert.ok(x >= Math.min(...at) - 1e-6 && x <= Math.max(...at) + 1e-6, `${name}: ${s.name} stands outside its years`);
      assert.ok(y - s.reach[2] * r > axis.y, `${name}: ${s.name} is under the line`);
    }
  }
});

test("the shelves: a box each, bigger for more, none over another, and the wall full", () => {
  for (const name of DEMOS) {
    const world = buildWorld(demoWriting(name), "own", { wide: 1.25 });
    const boxes = world.subjects.map((s) => ({ s, x: s.spots.shelves.at[0], y: s.spots.shelves.at[1], w: s.spots.shelves.box[0], h: s.spots.shelves.box[1] }));
    boxes.forEach((p, i) => boxes.slice(0, i).forEach((q) => assert.ok(Math.abs(p.x - q.x) >= p.w + q.w - 1e-6 || Math.abs(p.y - q.y) >= p.h + q.h - 1e-6, `${name}: ${p.s.name} lies on ${q.s.name}`)));
    const area = boxes.reduce((n, b) => n + b.w * b.h * 4, 0);
    const [w, h] = [["x", "w"], ["y", "h"]].map(([k, r]) => Math.max(...boxes.map((b) => b[k] + b[r])) - Math.min(...boxes.map((b) => b[k] - b[r])));
    assert.ok(area > w * h * 0.8, `${name}: ${((100 * area) / (w * h)).toFixed(0)}% full`);
    const [most, least] = [boxes.reduce((a, b) => (b.s.words > a.s.words ? b : a)), boxes.reduce((a, b) => (b.s.words < a.s.words ? b : a))];
    assert.ok(most.w * most.h >= least.w * least.h, name);
  }
});

test("size is how much they've written, and nothing else: as many papers, as big; more, bigger", () => {
  for (const name of DEMOS) {
    const { subjects } = buildWorld(demoWriting(name), "own");
    for (const a of subjects)
      for (const b of subjects) {
        const [p, q] = [a, b].map((s) => s.papers + s.ideas / 2);
        const [r, t] = [a, b].map((s) => s.spots.constellation.r);
        if (p === q) assert.ok(Math.abs(r - t) < 1e-9, `${a.name}, ${b.name}`);
        else if (Math.max(p, q) > 1 && Math.min(p, q) < 30) assert.ok(p > q === r > t, `${a.name}, ${b.name}`);
      }
  }
  // a long paper's node is bigger than a short one's
  const w = writingOf(["physics"], 3, 3, { ideasPer: 0 });
  w.papers[0].latex += " word".repeat(6000);
  const { things } = buildWorld(w, "public");
  assert.ok(things[0].r > things[1].r);
});

test("growth: a new paper draws one more line, and the lines before it are the ones that were there", () => {
  const w = writingOf(["psychometrics", "physics", "statistics"], 9, 5);
  const more = structuredClone(w);
  more.papers.push({ ...structuredClone(w.papers[1]), id: "paper:new", title: "One more", date: w.papers[8].date + 1e9 });
  const [a, b] = [buildWorld(w, "public"), buildWorld(more, "public")];
  const of = (world, name) => world.subjects.find((s) => s.name === name);
  const [was, now] = [of(a, "physics"), of(b, "physics")];
  assert.equal(now.lines, was.lines + 1);
  assert.equal(now.lines, now.papers);
  assert.deepEqual([now.seed, now.is, now.tex], [was.seed, was.is, was.tex], "the same curve, not another");
  assert.ok(curveOf(now.is).lines.length >= now.lines);
  assert.equal(b.seed, a.seed, "the world is set out from the first thing written, not the last");
});

test("the same writing is the same world, every time, and is kept", () => {
  const w = demoWriting("mixed");
  const a = buildWorld(w, "own");
  assert.equal(buildWorld(structuredClone(w), "own"), a, "asked for again, it's the kept one");
  for (let i = 0; i < 9; i++) buildWorld(w, "own", { wide: 0.5 + i / 10 }); // (…until it's let go)
  const b = buildWorld(structuredClone(w), "own");
  assert.notEqual(b, a);
  assert.deepEqual(b, a);
  assert.notEqual(writingHash(w, "own"), writingHash({ ...w, papers: w.papers.slice(1) }, "own"));
});

test("privacy: a public world (someone else's, signed out, a profile, \\share) has no draft in it, anywhere", () => {
  const w = writingOf(["psychometrics", "physics"], 3, 7, { drafts: 2 });
  w.drafts[0].title = "My secret draft title";
  w.drafts[0].latex += " secretdraftword ".repeat(30);
  w.drafts[1].field = "Biology";
  // (a draft filed among papers or ideas by mistake is still a draft)
  w.papers.push({ ...w.drafts[0], id: "draft:misfiled" });
  w.ideas.push({ id: "draft:as-idea", kind: "idea", title: "", field: null, date: 0, href: null, text: "secretdraftword" });
  const open = { ...w, papers: w.papers.slice(0, 3), ideas: w.ideas.filter((i) => !i.id.startsWith("draft:")), drafts: [] };
  const pub = buildWorld(w, "public");
  assert.doesNotMatch(JSON.stringify(pub), /secret|draft:/i);
  assert.equal(pub.counts.drafts, 0);
  assert.ok(pub.things.every((t) => t.kind !== "draft") && pub.subjects.every((s) => s.drafts === 0));
  // not even in its shape: it's the world it would be if the drafts had never been written
  assert.deepEqual(pub, buildWorld(open, "public"));
  const own = buildWorld(w, "own");
  assert.equal(own.counts.drafts, 2, "your own has them");
  assert.ok(own.things.some((t) => t.kind === "draft" && t.title === "My secret draft title"));
});

test("an equation is drawn where it has a value: from 0 up, when it has none below, or runs off there", () => {
  assert.deepEqual(plotOf("y = x^2").range, [-4, 4]);
  assert.deepEqual(plotOf(String.raw`P(n) = K - (K - 1)\left(1 + \frac{n}{\tau}\right)^{-\alpha}`).range, [0, 6]);
  assert.ok(plotOf(String.raw`y = \ln(x)`).range[0] > 0);
  assert.ok(plotOf(String.raw`y = \sqrt{x}`).range[0] >= 0);
});

test("edge cases: nothing written, one paper, only ideas, only a draft; 200 papers in under 300ms", () => {
  const none = buildWorld({ papers: [], ideas: [], drafts: [] }, "own");
  assert.deepEqual([none.subjects.length, none.things.length, none.ticks.length], [0, 0, 0]);
  assert.ok(Number.isFinite(homeOf(none, "constellation", 1.5).dist));
  const one = buildWorld(writingOf(["biology"], 1, 3, { ideasPer: 0 }), "public");
  assert.deepEqual([one.subjects.length, one.things.length], [1, 1]);
  assert.deepEqual([one.subjects[0].lines, one.subjects[0].faint], [1, false], "one paper, one line");
  const ideas = buildWorld({ papers: [], drafts: [], ideas: [{ id: "idea:1", kind: "idea", title: "", field: "Physics", date: 1e12, href: null, text: "quantum tunnelling through two barriers" }] }, "public");
  assert.equal(ideas.subjects.length, 1);
  assert.ok(ideas.subjects[0].faint, "only an idea: a line half there");
  const { drafts } = writingOf(["physics"], 1, 1, { drafts: 1 });
  assert.equal(buildWorld({ papers: [], ideas: [], drafts }, "own").subjects.length, 1);
  assert.equal(buildWorld({ papers: [], ideas: [], drafts }, "public").subjects.length, 0);
  const many = demoWriting("200");
  let world;
  // (the quickest of three: a busy machine isn't a slow reader)
  const ms = Math.min(...[1.37, 1.38, 1.39].map((wide) => {
    const t = performance.now();
    world = buildWorld(many, "own", { wide });
    return performance.now() - t;
  }));
  assert.ok(ms < 300, `200 papers took ${ms.toFixed(0)}ms`);
  assert.equal(world.counts.papers, 200);
});
