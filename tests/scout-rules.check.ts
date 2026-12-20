import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEntry } from "../src/claim-game/parse.ts";
import {
  DEFAULT_SCOUT_RULES,
  applyScoutRules,
  careerStartsOf,
  loosenRule,
  normalizeScoutRules,
  rulesQuery,
  rulesSummaryChips,
  scoutRulesActive,
  type ScoutRules,
} from "../src/claim-game/scoutRules.ts";

function entry(partial: Record<string, unknown>) {
  const parsed = parseEntry({ id: String(partial.id ?? partial.horseName), horseName: "Runner", claimingPrice: 25000, ...partial });
  assert.ok(parsed);
  return parsed!;
}

test("career starts read from a record line", () => {
  const horse = entry({ recordLine: "11 sts: 3-5-3" });
  assert.equal(horse.careerStarts, 11);
  assert.equal(careerStartsOf(horse), 11);
  assert.equal(entry({ careerStarts: 4, recordLine: "" }).careerStarts, 4);
});

test("excluding geldings and black-type only keep exact matches first", () => {
  const pool = [
    entry({ id: "a", sex: "colt", ownBlackType: true, valueScore: 90, claimingPrice: 20000, age: 3, recordLine: "4 sts: 1-1-0" }),
    entry({ id: "b", sex: "gelding", ownBlackType: true, valueScore: 95, claimingPrice: 20000, age: 4, recordLine: "6 sts: 2-1-1" }),
    entry({ id: "c", sex: "filly", ownBlackType: false, damBlackType: true, valueScore: 80, claimingPrice: 18000, age: 3, recordLine: "8 sts: 1-0-2" }),
    entry({ id: "d", sex: "mare", ownBlackType: false, damBlackType: false, valueScore: 70, claimingPrice: 22000, age: 5, recordLine: "14 sts: 3-2-2" }),
  ];
  const rules: ScoutRules = {
    sexes: ["horse_colt", "mare_filly"],
    blackType: "own_only",
    maxStarts: 10,
    maxClaimTag: null,
    maxAge: null,
  };
  assert.equal(scoutRulesActive(rules), true);
  assert.deepEqual(rulesSummaryChips(rules), ["No geldings", "Own black-type", "≤ 10 starts"]);
  const board = applyScoutRules(pool, rules, 4);
  assert.equal(board.exactCount, 1);
  assert.equal(board.picks[0]?.id, "a");
  assert.equal(board.picks[0]?.matchType, "exact");
  assert.ok(board.closestCount >= 1);
  assert.ok(board.picks.some((pick) => pick.matchType === "closest" && pick.missedRules.includes("Gelding")));
  assert.match(board.hint, /1 exact match/);
  assert.ok(board.mostRestrictiveLabel);
});

test("loosening own black-type only steps down to own or dam", () => {
  const rules: ScoutRules = { ...DEFAULT_SCOUT_RULES, blackType: "own_only", sexes: DEFAULT_SCOUT_RULES.sexes.slice() };
  const next = loosenRule(rules, "blackType");
  assert.equal(next.blackType, "own_or_dam");
  assert.equal(loosenRule(next, "blackType").blackType, "any");
});

test("preferences payloads and query params normalize cleanly", () => {
  const rules = normalizeScoutRules({
    preferences: { sexes: ["horse_colt", "mare_filly"], black_type: "own_or_dam", max_starts: 10, max_claim_tag: 25000, max_age: 6 },
  });
  assert.deepEqual(rules.sexes, ["horse_colt", "mare_filly"]);
  assert.equal(rules.blackType, "own_or_dam");
  assert.equal(rules.maxStarts, 10);
  assert.equal(rules.maxClaimTag, 25000);
  assert.equal(rules.maxAge, 6);
  assert.match(rulesQuery(rules, 20), /sexes=horse_colt%2Cmare_filly/);
  assert.match(rulesQuery(rules, 20), /blackType=own_or_dam/);
  assert.match(rulesQuery(rules, 20), /maxStarts=10/);
  assert.equal(scoutRulesActive(DEFAULT_SCOUT_RULES), false);
  assert.equal(rulesQuery(DEFAULT_SCOUT_RULES, 20), "limit=20");
});
