import assert from "node:assert/strict";
import { test } from "node:test";
import { money } from "../src/watch-groups/api.ts";

test("watch group money formats a target claim price", () => {
  assert.equal(money(20000), "$20,000");
  assert.equal(money(null), "—");
});
