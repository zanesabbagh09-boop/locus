// node --test lib/locus/shown.test.mjs (npm run test:map): what's shown over a world. Nothing, until it's asked for.
import test from "node:test";
import assert from "node:assert/strict";
import { allOrNone, NOTHING, SHOWN_KEYS, shownFrom } from "./shown.ts";

test("nothing is shown until it's asked for, whatever is in storage", () => {
  assert.ok(SHOWN_KEYS.every((k) => NOTHING[k] === false));
  for (const kept of [null, "", "{", "null", "7", "[]", '{"labels":"yes"}', '{"glow":true}']) assert.deepEqual(shownFrom(kept), NOTHING, String(kept));
  assert.deepEqual(shownFrom('{"labels":true,"stats":false}'), { ...NOTHING, labels: true });
});

test("h: everything, or if anything is on, nothing", () => {
  assert.ok(Object.values(allOrNone(NOTHING)).every(Boolean));
  assert.deepEqual(allOrNone({ ...NOTHING, links: true }), NOTHING);
  assert.deepEqual(allOrNone(allOrNone(NOTHING)), NOTHING);
});
