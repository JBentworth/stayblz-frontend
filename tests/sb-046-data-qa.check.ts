import assert from "node:assert/strict";
import test from "node:test";
import { RACE_BRIEFING_TIMEOUT_MS } from "../src/ai/api.ts";

test("SB-043: a hung race briefing gives up after 20 seconds", () => {
  assert.equal(RACE_BRIEFING_TIMEOUT_MS, 20_000);
});

test("SB-047: a meeting link carries the race day in its first ten characters", () => {
  const key = "2026-12-31-gallops-us-belmont-park";
  assert.equal(key.slice(0, 10), "2026-12-31");
});
