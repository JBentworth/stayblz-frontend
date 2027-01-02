import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBoard, parseEntry } from "../src/claim-game/parse.ts";
import { parseWeeklyPicks } from "../src/claim-game/picks.ts";
import { collectSaleComps, saleHistoryLines } from "../src/claim-game/saleHistory.ts";
import { CLAIM_GAME_FREE } from "../src/claim-game/parse.ts";

test("Claim Game stays free", () => {
  assert.equal(CLAIM_GAME_FREE, true);
});

test("stale picks and boards stay readable", () => {
  const picks = parseWeeklyPicks({ stale: true, picks: [{ id: "a", horseName: "Saved Horse" }] }, parseEntry);
  assert.equal(picks?.stale, true);
  assert.equal(picks?.picks[0]?.horseName, "Saved Horse");
  const board = parseBoard({ stale: true, entries: [{ id: "b", horseName: "Board Horse" }] });
  assert.equal(board?.stale, true);
});

test("repeated auction sale details collapse to one line", () => {
  const comps = collectSaleComps({
    saleComps: [
      { priceUsd: 230000, text: "New York Bred Yearlings · Hip 373 · $230,000" },
      { priceUsd: 230000, text: "Hip 373" },
    ],
    salesHistoryText: "New York Bred Yearlings · Hip 373 · $230,000",
    salePriceUsd: 230000,
  });
  const lines = saleHistoryLines(comps, 3);
  assert.equal(lines.length, 1);
  assert.match(lines[0] ?? "", /Hip 373/);
});
