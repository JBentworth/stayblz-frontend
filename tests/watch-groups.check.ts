import assert from "node:assert/strict";
import { test } from "node:test";
import { formatUsdInput, money, parseUsdInput } from "../src/watch-groups/api.ts";

test("watch group money formats a target claim price", () => {
  assert.equal(money(20000), "$20,000");
  assert.equal(money(null), "—");
  assert.equal(formatUsdInput("20000"), "$20,000");
  assert.equal(parseUsdInput("$20,000"), 20000);
});
