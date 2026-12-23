// node --test lib/locus/shown.test.mjs (npm run test:rings): what's shown over the rings. Nothing, until it's asked for.
import test from "node:test";
import assert from "node:assert/strict";
import { allOrNone, NOTHING, SHOWN_KEYS, shownFrom } from "./shown.ts";

test("nothing is shown until it's asked for, whatever is in storage", () => {
  assert.ok(SHOWN_KEYS.every((k) => NOTHING[k] === false));
  for (const kept of [null, "", "{", "null", "7", "[]", '{"months":"yes"}', '{"labels":true,"links":true}']) assert.deepEqual(shownFrom(kept), NOTHING, String(kept));
  assert.deepEqual(shownFrom('{"months":true,"legend":false}'), { months: true, legend: false });
});

test("h: both, or if either is on, neither", () => {
  assert.deepEqual(allOrNone(NOTHING), { months: true, legend: true });
  assert.deepEqual(allOrNone({ months: false, legend: true }), NOTHING);
  assert.deepEqual(allOrNone(allOrNone(NOTHING)), NOTHING);
});
