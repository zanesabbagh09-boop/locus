// node --test lib/locus/levels.test.mjs (npm run test:levels): the level ladder, rebirth, evolutions and moods
// (lib/locus/levels.ts: kept for counts, no longer drawn).
import test from "node:test";
import assert from "node:assert/strict";
import { evolutionOf, growthOf, moodsOf, plantsOf, rungOf, standingOf, streakOf } from "./levels.ts";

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
