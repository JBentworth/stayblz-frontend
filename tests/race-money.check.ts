import assert from "node:assert/strict";
import { test } from "node:test";
import { raceMoneyView, runnerClaimText } from "../src/components/stayblz-data/raceMoney.ts";

test("purse and a single claiming price", () => {
  const view = raceMoneyView({ name: "Maiden Claiming", raceClass: "MAIDEN CLAIMING", purse: 36000, claimingPrice: 25000 });
  assert.equal(view.purse, "$36,000");
  assert.equal(view.claim, "$25,000");
});

test("snake_case purse and a claiming range", () => {
  const view = raceMoneyView({
    race_class: "CLAIMING",
    purse_usd: "36000",
    claiming_price_min: 25000,
    claiming_price_max: 20000,
  });
  assert.equal(view.purse, "$36,000");
  assert.equal(view.claim, "$20,000–$25,000");
});

test("a missing or zero purse is left off, and purseUsd fills in", () => {
  assert.equal(raceMoneyView({ raceClass: "CLAIMING", purse: 0, claimingPrice: 25000 }).purse, null);
  assert.equal(raceMoneyView({ raceClass: "CLAIMING", purse: null, purseUsd: 36000 }).purse, "$36,000");
  assert.equal(raceMoneyView({ name: "Race 1" }).purse, null);
  assert.equal(raceMoneyView({ purse: "Group 1" }).purse, null);
  assert.equal(raceMoneyView({ purseAmount: "$36,000" }).purse, "$36,000");
});

test("claiming stays off stakes, allowance, and maiden special weight", () => {
  assert.equal(raceMoneyView({ raceName: "Autumn Mile", raceClass: "Stakes", stakes: true, purse: 500000, claimingPrice: 10000 }).claim, null);
  assert.equal(raceMoneyView({ raceName: "Autumn Mile", raceClass: "Stakes", purse: 500000 }).purse, "$500,000");
  assert.equal(raceMoneyView({ name: "Maiden Special Weight", raceClass: "MSW", claimingPrice: 40000 }).claim, null);
  assert.equal(raceMoneyView({ name: "Del Mar Allowance", raceClass: "BM66", claimingPrice: 16000 }).claim, null);
  assert.equal(raceMoneyView({ name: "Optional Claiming", claimingPriceMin: 20000, claimingPriceMax: 20000 }).claim, "$20,000");
});

test("a runner claiming price is not the weight claim", () => {
  assert.equal(runnerClaimText({ claim: 7 }), null);
  assert.equal(runnerClaimText({ claim: 7, claiming_price: 20000 }), "$20,000");
  assert.equal(runnerClaimText({ claimingPrice: 0 }), null);
});

test("canadian purse uses the currency that arrived with it", () => {
  assert.equal(raceMoneyView({ purse: 36000, purseCurrency: "CAD", raceClass: "CLAIMING", claimingPrice: 25000 }).purse, "CA$36,000");
  assert.equal(raceMoneyView({ purse: 36000, purseCurrency: "CAD", raceClass: "CLAIMING", claimingPrice: 25000 }).claim, "CA$25,000");
});
