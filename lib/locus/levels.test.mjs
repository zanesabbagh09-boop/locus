// node --test lib/locus/levels.test.mjs (npm run test:levels): the level ladder, rebirth, evolutions and moods, and
// the world that grows round the plant (lib/locus/world.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { evolutionOf, growthOf, moodsOf, plantsOf, rungOf, standingOf, streakOf } from "./levels.ts";
import { RULES, sunOf, tally, treesOf, worldOf } from "./world.ts";

test("thresholds: each rung starts exactly at its count", () => {
  const at = [[0, 0], [1, 1], [4, 1], [5, 2], [9, 2], [10, 3], [24, 3], [25, 4], [49, 4], [50, 5], [99, 5], [100, 6]];
  for (const [papers, level] of at) assert.equal(standingOf(papers).rung.level, level, `${papers} papers`);
  assert.equal(rungOf(100).key, "ascended");
  assert.equal(standingOf(0).rung.key, "seed");
});

test("rebirth: a plant holds 100, paper 101 starts the next from \\sprout", () => {
  assert.deepEqual(plantsOf(100), [100]);
  assert.deepEqual(plantsOf(101), [100, 1]);
  assert.deepEqual(plantsOf(150), [100, 50]);
  assert.deepEqual(plantsOf(200), [100, 100]);
  assert.deepEqual(plantsOf(250), [100, 100, 50]);
  assert.equal(standingOf(101).rung.key, "grove");
  assert.equal(standingOf(101).newest.key, "sprout");
  assert.equal(standingOf(150).newest.key, "crown");
  assert.equal(standingOf(200).rung.key, "grove"); // the second plant is full; no third yet
  assert.equal(standingOf(201).rung.key, "forest");
  assert.equal(standingOf(250).rung.level, 8);
  assert.equal(standingOf(400).rung.level, 8);
});

test("the next level and how far there is to go", () => {
  assert.deepEqual(standingOf(37).next && { to: standingOf(37).next.rung.key, have: 37, need: 50 }, { to: "crown", have: 37, need: 50 });
  assert.equal(standingOf(100).next.rung.key, "grove");
  assert.equal(standingOf(100).next.need, 101);
  assert.equal(standingOf(150).next.rung.key, "forest");
  assert.equal(standingOf(250).next, null);
  assert.deepEqual(standingOf(250).onPlant, { n: 3, have: 50 });
});

test("evolutions: 10+ papers, at least 40% in one field", () => {
  const many = (field, n, rest = "Economics", m = 0) => [...Array(n).fill(field), ...Array(m).fill(rest)];
  assert.equal(evolutionOf(many("Mathematics", 9)), null); // too few
  assert.equal(evolutionOf(many("Mathematics", 10)), "proof");
  assert.equal(evolutionOf(many("Biology", 4, "Economics", 6)), null); // 40% but the most is economics
  assert.equal(evolutionOf(many("Physics", 4, "Other", 6)), null);
  assert.equal(evolutionOf([...many("Physics", 4), ...many("Other", 3), ...many("Economics", 3)]), "orbit"); // exactly 40%
  assert.equal(evolutionOf([...many("Computer Science", 3), ...many("Other", 3), ...many("Economics", 2), ...many("Biology", 2)]), null); // 30%
  assert.equal(evolutionOf(many("Computer Science", 12)), "circuit");
  assert.equal(evolutionOf(many("Biology", 12)), "canopy");
  assert.equal(evolutionOf(many("Philosophy", 12)), null); // no evolution for this field yet
});

test("moods", () => {
  const now = Date.parse("2026-12-12T12:00:00Z");
  const day = 86400000;
  const quiet = moodsOf({ now, lastWrote: now - 31 * day, papers: [{ id: "a", publishedAt: now - 40 * day, upvotes: 0 }], streak: 0 });
  assert.equal(quiet.dormant, true);
  const fresh = moodsOf({ now, lastWrote: now - day, papers: [{ id: "a", publishedAt: now - 20 * 3600000, upvotes: 0 }], streak: 7 });
  assert.equal(fresh.fresh, "a");
  assert.equal(fresh.streak, true);
  assert.equal(fresh.dormant, false);
  const hot = moodsOf({ now, lastWrote: now, papers: [{ id: "a", publishedAt: now - 3 * day, upvotes: 5 }, { id: "b", publishedAt: now - 30 * day, upvotes: 50 }], streak: 0 });
  assert.equal(hot.trending, "a");
  const preview = moodsOf({ now, lastWrote: now, papers: [], streak: 0 }, "trending");
  assert.deepEqual([preview.dormant, preview.streak, !!preview.trending], [false, false, true]);
});

test("streaks count days in a row up to today (or yesterday)", () => {
  const key = (t) => new Date(t).toISOString().slice(0, 10);
  const now = Date.parse("2026-12-12T12:00:00Z");
  const days = new Set(["2026-12-12", "2026-12-11", "2026-12-10", "2026-12-08"]);
  assert.equal(streakOf(days, now, key), 3);
  assert.equal(streakOf(new Set(["2026-12-11", "2026-12-10"]), now, key), 2);
  assert.equal(streakOf(new Set(["2026-12-09"]), now, key), 0);
});

test("growth: caps on branches and thorns; bare branches before any builds", () => {
  const moods = { dormant: false, fresh: null, streak: false, trending: null };
  const g = growthOf({ papers: 30, builds: [], ideas: 0, reports: 40, streak: 0, evolution: null, moods });
  assert.deepEqual(g.branches, [null, null]);
  assert.equal(g.thorns, 12);
  assert.equal(growthOf({ papers: 60, builds: Array(20).fill("Physics"), ideas: 0, reports: 0, streak: 0, evolution: null, moods }).branches.length, 6);
  assert.equal(growthOf({ papers: 3, builds: ["Physics"], ideas: 0, reports: 0, streak: 0, evolution: null, moods }).branches.length, 0);
  assert.equal(growthOf({ papers: 100, builds: [], ideas: 0, reports: 0, streak: 0, evolution: null, moods, phone: true }).cap, 30000);
});

// ---- the world round the plant ----

const PAPERS = [0, 1, 5, 10, 25, 50, 100, 101, 250];
const none = (papers) => ({ papers, words: 0, drafted: papers > 0, upvotes: 0, builds: 0, followers: 0, ideas: 0, listed: 0, streak: 0, notesLeft: 0, ideaUpvotes: 0, daysWritten: 0, dormant: false });
const lots = (papers) => ({ papers, words: 400_000, drafted: true, upvotes: 2000, builds: 800, followers: 5000, ideas: 60, listed: 200, streak: 30, notesLeft: 40, ideaUpvotes: 400, daysWritten: 30, dormant: false });

test("world: tally keeps 1 per base until the most, then each stands for more", () => {
  assert.deepEqual(tally(0, 5, 40), { count: 0, per: 5 });
  assert.deepEqual(tally(4, 5, 40), { count: 0, per: 5 });
  assert.deepEqual(tally(5, 5, 40), { count: 1, per: 5 });
  assert.deepEqual(tally(200, 5, 40), { count: 40, per: 5 });
  assert.deepEqual(tally(2000, 5, 40), { count: 40, per: 50 });
  assert.deepEqual(tally(3700, 1, 120), { count: 119, per: 31 });
  assert.deepEqual(tally(-3, 1, 10), { count: 0, per: 1 });
  for (const n of [0, 1, 7, 99, 1000, 123_457]) {
    const { count, per } = tally(n, 2, 40);
    assert.ok(count <= 40 && count * per <= n, `${n}: ${count} × ${per}`); // never more drawn than earned
  }
});

test("world: the sun rises with papers, a sliver at 1, fully up at 50", () => {
  const at = PAPERS.map(sunOf);
  assert.equal(at[0], 0);
  assert.ok(at[1] > 0 && at[1] < 0.2, `paper 1: ${at[1]}`);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] >= at[i - 1], "never sets");
  assert.ok(sunOf(49) < 1);
  for (const p of [50, 100, 101, 250]) assert.equal(sunOf(p), 1);
});

test("world: trees at 101, then one per hundred", () => {
  const at = Object.fromEntries(PAPERS.map((p) => [p, treesOf(p)]));
  assert.deepEqual(at, { 0: 0, 1: 0, 5: 0, 10: 0, 25: 0, 50: 0, 100: 0, 101: 1, 250: 2 });
  assert.equal(treesOf(200), 1);
  assert.equal(treesOf(201), 2);
  assert.equal(treesOf(1_000_000), RULES.trees.most);
});

test("world: every element at every stage, with nothing and with lots", () => {
  for (const papers of PAPERS) {
    for (const [name, input] of [["none", none(papers)], ["lots", lots(papers)]]) {
      const w = worldOf(input);
      const what = `${papers} papers, ${name}`;
      assert.equal(w.elements.length, 12, what);
      for (const e of w.elements) {
        assert.ok(e.count >= 0 && e.count <= Math.max(e.most, RULES.grass.first), `${what}: ${e.key} ${e.count}`);
        assert.match(e.line, new RegExp(`^\\\\${e.key} `), `${what}: ${e.line}`);
        assert.equal(e.line, e.line.toLowerCase(), `${what}: lowercase`);
      }
      assert.equal(w.of.sun.count, papers > 0 ? 1 : 0, what);
      assert.equal(w.trees, treesOf(papers), what);
      assert.equal(w.blazing, papers >= 50, what);
      if (name === "none") {
        assert.equal(w.of.grass.count, papers > 0 ? RULES.grass.first : 0, `${what}: first blades with the first draft`);
        for (const k of ["butterflies", "bees", "wildflowers", "clouds", "birds", "mushrooms", "petals", "dew"]) assert.equal(w.of[k].count, 0, `${what}: ${k}`);
        assert.equal(w.stream, 0, what);
      } else {
        assert.equal(w.of.grass.count, 1197, what); // 400,000 words at 1 per 334 (rounding down: never more than earned)
        assert.equal(w.of.grass.per, 334, what);
        assert.equal(w.of.butterflies.count, RULES.butterflies.most, what);
        assert.equal(w.of.butterflies.per, 50, what);
        assert.equal(w.of.bees.count, RULES.bees.most, what);
        assert.equal(w.of.wildflowers.count, 119, what);
        assert.equal(w.of.dew.count, 30, what);
        assert.equal(w.stream, 1, what);
      }
    }
  }
});

test("world: the readout says what each thing is for", () => {
  const w = worldOf({ ...none(12), upvotes: 60, followers: 3, builds: 5, streak: 1 });
  assert.equal(w.of.butterflies.line, "\\butterflies 12, 1 per 5 upvotes");
  assert.equal(w.of.wildflowers.line, "\\wildflowers 3, 1 per follower");
  assert.equal(w.of.bees.line, "\\bees 2, 1 per 2 builds on your work");
  assert.equal(w.of.stream.line, "\\stream dry: it runs from 2 days of writing in a row");
  assert.equal(w.of.trees.line, "\\trees none yet: at paper 101 your plant becomes the first");
  assert.equal(worldOf(none(0)).of.grass.line, "\\grass none yet: the first blades come with your first draft");
  assert.equal(worldOf(none(0)).of.sun.line, "\\sun below the horizon: your first paper raises it");
  assert.equal(worldOf(none(50)).of.sun.line, "\\sun fully up, 50 papers");
  assert.equal(worldOf(none(250)).of.trees.line, "\\trees 2, 1 per 100 papers past the first 100");
});

test("world: someone else's says their, and mood takes nothing away", () => {
  const theirs = worldOf(lots(25), true);
  for (const e of theirs.elements) assert.doesNotMatch(e.line, /\byour?\b/, e.line);
  assert.match(theirs.of.mushrooms.line, /margin notes they left/);
  const awake = worldOf(lots(25));
  const asleep = worldOf({ ...lots(25), dormant: true });
  assert.equal(asleep.dormant, true);
  assert.deepEqual(asleep.elements.map((e) => e.count), awake.elements.map((e) => e.count));
});
