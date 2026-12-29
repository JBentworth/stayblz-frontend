import assert from "node:assert/strict";
import { test } from "node:test";
import { aiHref, parseUsage } from "../src/ai/contract.ts";
import { aiHomeFromSearch } from "../src/ai/homes.ts";
import { raceBriefingBody, raceContext } from "../src/ai/raceBrief.ts";
import { usageNearLimit } from "../src/ai/usageNearLimit.ts";

test("old Stayblz AI links land on the page where that work happens", () => {
  assert.equal(aiHomeFromSearch(""), "/dashboard");
  assert.equal(aiHomeFromSearch("stayblzAi=1"), "/billing?stayblzAi=1");
  assert.equal(aiHomeFromSearch("tool=sale-hip&sale=Winter%20Sale&hipId=hip-12"), "/auctions");
  assert.equal(aiHomeFromSearch("tool=note-to-invoice"), "/workspace/billing/invoices/new?from=note");
  assert.equal(aiHomeFromSearch("tool=barn-copilot"), "/dashboard?ask=1");
  assert.equal(aiHomeFromSearch("tool=sale-hip&saleId=sale-1&hipId=hip-12"), "/auctions/sale-1?hip=hip-12");
  assert.equal(aiHomeFromSearch("tool=race-briefing&track=Remington%20Park&raceNumber=1&date=2026-12-18"), "/stayblz-data?track=Remington+Park&race=1&date=2026-12-18&briefing=1");
  assert.equal(aiHomeFromSearch("tool=listing"), "/marketplace");
  assert.equal(aiHomeFromSearch("tool=stallion-match&mare=Sample%20Mare"), "");
});

test("launch links no longer send catalog or invoice work to the hub", () => {
  assert.equal(aiHref("note-to-invoice"), "/workspace/billing/invoices/new?from=note");
  assert.equal(aiHref("race-briefing", { track: "Del Mar", raceNumber: "1", date: "2026-12-18", horse: "Lucky Star" }), "/stayblz-data?track=Del+Mar&race=1&date=2026-12-18&horse=Lucky+Star&briefing=1");
  assert.equal(aiHref("sale-hip", { saleId: "sale-1", hipId: "hip-12" }), "/auctions/sale-1?hip=hip-12");
  assert.match(aiHref("stallion-match", { stallion: "Sample Sire" }), /^\/ai\?tool=stallion-match/);
});

test("usage reads a feature map and status features, not only byFeature arrays", () => {
  const mapped = parseUsage({ used: 70, included: 100, byFeature: { barn_copilot: 40, invoice_draft: 30 } });
  assert.deepEqual(mapped?.features.map((row) => [row.label, row.runs]), [["Barn Copilot", 40], ["Note-to-Invoice", 30]]);
  const named = parseUsage({ creditsUsed: 70, includedCredits: 100, features: [{ feature: "race_briefing", runs: 12 }] });
  assert.equal(named?.features[0]?.label, "Race Briefing");
});

test("race briefing posts the same trackName, raceDate, and raceNumber body the old tool used", () => {
  const context = raceContext({
    track: "Fair Grounds",
    raceNumber: "1",
    date: "2026-12-31",
    race: "Maiden Claiming",
    distance: "6f",
    runners: "8",
  });
  assert.ok(context);
  assert.deepEqual(raceBriefingBody(context), {
    trackName: "Fair Grounds",
    raceDate: "2026-12-31",
    raceNumber: 1,
    mode: "pre_race",
    form: { raceName: "Maiden Claiming", distance: "6f", runners: 8 },
  });
});

test("usage stays quiet until the member is near the included runs", () => {
  const status = { includedRuns: 100 } as Parameters<typeof usageNearLimit>[1];
  assert.equal(usageNearLimit({ used: 12, included: 100, remaining: 88, overage: 0, cycle: "", features: [] }, status), false);
  assert.equal(usageNearLimit({ used: 92, included: 100, remaining: 8, overage: 0, cycle: "", features: [] }, status), true);
  assert.equal(usageNearLimit({ used: 12, included: 100, remaining: 88, overage: 3, cycle: "", features: [] }, status), true);
});
