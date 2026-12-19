// node --test lib/locus/levels.test.mjs (npm run test:levels): the level ladder, rebirth, evolutions and moods, and
// the world that grows round the plant (lib/locus/world.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { evolutionOf, growthOf, moodsOf, plantsOf, rungOf, standingOf, streakOf } from "./levels.ts";
import { COTTAGE, RULES, cottageOf, nextUnlock, openedSince, sunOf, tally, treesOf, worldOf } from "./world.ts";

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
const none = (papers) => ({ papers, words: 0, drafted: papers > 0, upvotes: 0, builds: 0, followers: 0, ideas: 0, listed: 0, streak: 0, notesLeft: 0, ideaUpvotes: 0, daysWritten: 0, today: false, dormant: false });
const lots = (papers) => ({ papers, words: 400_000, drafted: true, upvotes: 2000, builds: 800, followers: 5000, ideas: 60, listed: 200, streak: 30, notesLeft: 40, ideaUpvotes: 400, daysWritten: 30, today: true, dormant: false });
// what each element should be at a number of papers, the same with nothing else and with lots
const byPapers = {
  cottage: { 0: 0, 1: 1, 5: 2, 10: 3, 25: 4, 50: 5, 100: 6, 101: 6, 250: 6 },
  orchard: { 0: 0, 1: 0, 5: 0, 10: 1, 25: 2, 50: 5, 100: 10, 101: 10, 250: 10 },
  trees: { 0: 0, 1: 0, 5: 0, 10: 0, 25: 0, 50: 0, 100: 0, 101: 1, 250: 2 },
  windmill: { 0: 0, 1: 0, 5: 0, 10: 0, 25: 0, 50: 1, 100: 1, 101: 1, 250: 1 },
  mountains: { 0: 0, 1: 0, 5: 0, 10: 0, 25: 0, 50: 0, 100: 0, 101: 1, 250: 1 },
  sun: { 0: 0, 1: 1, 5: 1, 10: 1, 25: 1, 50: 1, 100: 1, 101: 1, 250: 1 },
  hills: { 0: 0, 1: 1, 5: 1, 10: 1, 25: 1, 50: 1, 100: 1, 101: 1, 250: 1 },
};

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

test("world: great trees at 101, then one per hundred", () => {
  assert.deepEqual(Object.fromEntries(PAPERS.map((p) => [p, treesOf(p)])), byPapers.trees);
  assert.equal(treesOf(200), 1);
  assert.equal(treesOf(201), 2);
  assert.equal(treesOf(1_000_000), RULES.trees.most);
});

test("world: the cottage grows part by part", () => {
  assert.deepEqual(Object.fromEntries(PAPERS.map((p) => [p, cottageOf(p)])), byPapers.cottage);
  assert.deepEqual(COTTAGE.map((c) => c.at), [1, 5, 10, 25, 50, 100]);
  assert.equal(cottageOf(4), 1);
  assert.equal(cottageOf(49), 4);
});

test("world: every element at every stage, with nothing and with lots", () => {
  for (const papers of PAPERS) {
    for (const [name, input] of [["none", none(papers)], ["lots", lots(papers)]]) {
      const w = worldOf(input);
      const what = `${papers} papers, ${name}`;
      assert.equal(w.elements.length, 19, what);
      for (const e of w.elements) {
        assert.ok(e.count >= 0 && e.count <= Math.max(e.most, RULES.grass.first), `${what}: ${e.key} ${e.count}`);
        assert.match(e.line, new RegExp(`^\\\\${e.key} `), `${what}: ${e.line}`);
        assert.equal(e.line, e.line.toLowerCase(), `${what}: lowercase`);
        assert.ok(e.next === null || typeof e.next === "string", `${what}: ${e.key} next`);
      }
      for (const [key, at] of Object.entries(byPapers)) assert.equal(w.of[key].count, at[papers], `${what}: ${key}`);
      assert.equal(w.orchard, byPapers.orchard[papers], what);
      assert.equal(w.cottage, byPapers.cottage[papers], what);
      assert.equal(w.trees, treesOf(papers), what);
      assert.equal(w.blazing, papers >= 50, what);
      assert.equal(w.green, Math.min(1, papers / 25), what);
      assert.equal(w.blossom, Math.max(0, Math.min(1, (papers - 25) / 75)), what);
      assert.equal(w.fullness > 0, papers > 100, `${what}: the orchard fills out past 100`);
      assert.ok(w.spring >= 0 && w.spring <= 1, what);
      if (name === "none") {
        assert.equal(w.of.grass.count, papers > 0 ? RULES.grass.first : 0, `${what}: first blades with the first draft`);
        for (const k of ["butterflies", "bees", "wildflowers", "birds", "lilies", "mushrooms", "petals", "dew", "pond", "smoke"]) assert.equal(w.of[k].count, 0, `${what}: ${k}`);
        assert.equal(w.pond, false, what);
        assert.equal(w.flow, 0, what);
        assert.equal(w.hive, false, what);
        assert.equal(w.meadow, false, what);
        assert.equal(w.of.clouds.count, 3, `${what}: fair weather`);
      } else {
        assert.equal(w.of.grass.count, 1498, what); // 400,000 words at 1 per 267 (rounding down: never more than earned)
        assert.equal(w.of.grass.per, 267, what);
        assert.equal(w.reach, 1, what);
        assert.equal(w.of.butterflies.count, RULES.butterflies.most, what);
        assert.equal(w.of.butterflies.per, 50, what);
        assert.ok(w.bright > 0, `${what}: past their most, butterflies get brighter`);
        assert.equal(w.of.bees.count, RULES.bees.most, what);
        assert.equal(w.hive, true, what);
        assert.equal(w.of.wildflowers.count, 119, what);
        assert.equal(w.meadow, true, what);
        assert.equal(w.of.birds.count, 15, what); // 60 ideas at 1 per 4
        assert.equal(w.of.lilies.count, 11, what);
        assert.equal(w.of.mushrooms.count, RULES.mushrooms.most, what);
        assert.equal(w.of.petals.count, 28, what);
        assert.equal(w.of.dew.count, 30, what);
        assert.equal(w.pond, true, what);
        assert.equal(w.flow, 1, what);
        assert.equal(w.of.smoke.count, papers > 0 ? 1 : 0, `${what}: smoke needs the cottage`);
      }
    }
  }
});

test("world: 0 and 250 are different worlds", () => {
  const bare = worldOf(none(0));
  const lush = worldOf(lots(250));
  assert.equal(bare.spring, 0);
  assert.ok(lush.spring > 0.95, `${lush.spring}`);
  assert.equal(bare.reach, 0);
  assert.equal(bare.sun, 0);
  assert.equal(lush.sun, 1);
  assert.ok(worldOf(none(1)).spring < worldOf(none(25)).spring && worldOf(none(25)).spring < worldOf(none(250)).spring, "it warms with papers");
});

test("world: each count grows its own thing, from zero to lots", () => {
  const at = (more) => worldOf({ ...none(25), ...more });
  // upvotes → butterflies (1 per 5)
  assert.equal(at({ upvotes: 0 }).of.butterflies.count, 0);
  assert.equal(at({ upvotes: 4 }).of.butterflies.count, 0);
  assert.equal(at({ upvotes: 5 }).of.butterflies.count, 1);
  assert.equal(at({ upvotes: 200 }).of.butterflies.count, 40);
  assert.equal(at({ upvotes: 200 }).bright, 0);
  assert.equal(at({ upvotes: 100_000 }).of.butterflies.count, 40);
  assert.ok(at({ upvotes: 100_000 }).bright > 0);
  // builds → bees and their hive
  assert.equal(at({ builds: 0 }).hive, false);
  assert.equal(at({ builds: 1 }).hive, true);
  assert.equal(at({ builds: 1 }).of.bees.count, 0);
  assert.equal(at({ builds: 2 }).of.bees.count, 1);
  assert.equal(at({ builds: 10_000 }).of.bees.count, 40);
  // followers → wildflowers, and the meadow at 50
  assert.equal(at({ followers: 49 }).meadow, false);
  assert.equal(at({ followers: 49 }).of.wildflowers.count, 49);
  assert.equal(at({ followers: 50 }).meadow, true);
  assert.equal(at({ followers: 1_000_000 }).of.wildflowers.count <= 120, true);
  // streak → the pond: still with 2 days written, flowing with a streak, faster the longer
  assert.equal(at({ streak: 0, daysWritten: 1 }).pond, false);
  assert.equal(at({ streak: 0, daysWritten: 2 }).pond, true);
  assert.equal(at({ streak: 0, daysWritten: 2 }).flow, 0);
  assert.equal(at({ streak: 1, daysWritten: 9 }).flow, 0); // a broken streak: still, never gone
  assert.ok(at({ streak: 2 }).flow > 0);
  assert.ok(at({ streak: 10 }).flow > at({ streak: 3 }).flow);
  assert.equal(at({ streak: 300 }).flow, 1);
  // ideas → birds; words → grass
  assert.equal(at({ ideas: 3 }).of.birds.count, 3);
  assert.equal(at({ words: 50_000 }).of.grass.count, 500);
  assert.ok(at({ words: 50_000 }).reach < at({ words: 200_000 }).reach);
});

test("world: what opens next, and what opened since", () => {
  assert.deepEqual(pick(nextUnlock({ papers: 0, followers: 0 })), { key: "cottage", at: 1, left: 1 });
  assert.deepEqual(pick(nextUnlock({ papers: 3, followers: 0 })), { key: "cottage", at: 5, left: 2 });
  assert.deepEqual(pick(nextUnlock({ papers: 7, followers: 0 })), { key: "cottage", at: 10, left: 3 });
  assert.deepEqual(pick(nextUnlock({ papers: 45, followers: 0 })), { key: "cottage", at: 50, left: 5 });
  assert.deepEqual(pick(nextUnlock({ papers: 99, followers: 0 })), { key: "cottage", at: 100, left: 1 });
  assert.deepEqual(pick(nextUnlock({ papers: 250, followers: 0 })), { key: "trees", at: 301, left: 51 });
  assert.equal(nextUnlock({ papers: 400, followers: 60 }), null);
  const opened = openedSince({ papers: 4, followers: 0 }, { papers: 10, followers: 0 }).map((u) => u.what);
  assert.ok(opened.includes("a fence and a gate") && opened.includes("garden beds") && opened.includes("an orchard's first tree"), opened.join(", "));
  assert.deepEqual(openedSince({ papers: 10, followers: 0 }, { papers: 10, followers: 0 }), []);
});

test("world: the readout says what each thing is for", () => {
  const w = worldOf({ ...none(12), upvotes: 60, followers: 3, builds: 5, streak: 1 });
  assert.equal(w.of.butterflies.line, "\\butterflies 12, 1 per 5 upvotes");
  assert.equal(w.of.wildflowers.line, "\\wildflowers 3, 1 per follower");
  assert.equal(w.of.bees.line, "\\bees 2, 1 per 2 builds on your work, and their hive");
  assert.equal(w.of.pond.line, "\\pond dry: 2 days of writing fill it");
  assert.equal(w.of.trees.line, "\\trees none yet: at paper 101 your plant becomes the first");
  assert.equal(w.of.orchard.line, "\\orchard 1 tree, 1 per 10 papers");
  assert.equal(w.of.cottage.line, "\\cottage a cottage, a fence and a gate, garden beds");
  assert.equal(worldOf(none(0)).of.grass.line, "\\grass none yet: the first blades come with your first draft");
  assert.equal(worldOf(none(0)).of.sun.line, "\\sun below the hills: your first paper raises it");
  assert.equal(worldOf(none(50)).of.sun.line, "\\sun fully up, 50 papers");
  assert.equal(worldOf(none(250)).of.trees.line, "\\trees 2 great trees, 1 per 100 papers past the first 100");
});

test("world: someone else's says their, and mood takes nothing away", () => {
  const theirs = worldOf(lots(25), true);
  for (const e of theirs.elements) assert.doesNotMatch(`${e.line} ${e.next ?? ""}`, /\byour?\b/, e.line);
  assert.match(theirs.of.mushrooms.line, /margin notes they left/);
  const awake = worldOf(lots(25));
  const asleep = worldOf({ ...lots(25), dormant: true });
  assert.equal(asleep.dormant, true);
  const counts = (w) => w.elements.filter((e) => e.key !== "smoke" && e.key !== "clouds").map((e) => e.count);
  assert.deepEqual(counts(asleep), counts(awake)); // (only the weather changes: overcast, no smoke)
  assert.equal(asleep.of.smoke.count, 0);
  assert.ok(asleep.of.clouds.count > awake.of.clouds.count);
});

const pick = (u) => u && { key: u.key, at: u.at, left: u.left };
