import assert from "node:assert/strict";
import { test } from "node:test";
import { parseUsage } from "../src/ai/contract.ts";
import { outcomeLine, parsePlatformUsage } from "../src/ai/platformUsage.ts";

test("usage reads top-level byFeature when nested usage has only the run count", () => {
  const usage = parseUsage({
    usage: { used: 70, included: 100, remaining: 30, overage: 0, cycle: "Dec 2026" },
    byFeature: [{ feature: "invoice_draft", runs: 4 }],
  });
  assert.equal(usage?.used, 70);
  assert.equal(usage?.features[0]?.label, "Note-to-Invoice");
  assert.equal(usage?.features[0]?.runs, 4);
});

test("platform usage tolerates missing fields and hides a win rate with no scored briefings", () => {
  assert.equal(parsePlatformUsage({ usage: { used: 1 } }), null);
  const platform = parsePlatformUsage({
    platform: {
      accounts: 12,
      runs: 70,
      byFeature: [{ feature: "race_briefing", runs: 20 }, { feature: "invoice_draft", runs: 4 }],
      outcomes: {
        features: [
          { feature: "race_briefing", runs: 20, accounts: 6, repeatAccounts: 2, scoredBriefings: 0, topPickWinPct: 55 },
          { feature: "invoice_draft", runs: 4, accounts: 1, repeatAccounts: 1, followedByInvoice: 2 },
          { feature: "listing_writer", followedByListing: null },
        ],
      },
    },
  });
  assert.equal(platform?.runs, 70);
  const briefing = platform?.features.find((row) => row.feature === "race_briefing");
  const invoice = platform?.features.find((row) => row.feature === "invoice_draft");
  const listing = platform?.features.find((row) => row.feature === "listing_writer");
  assert.equal(briefing ? outcomeLine(briefing) : "", "No scored briefings");
  assert.equal(invoice ? outcomeLine(invoice) : "", "2 of 4 runs followed by an invoice within 48 hours");
  assert.equal(listing ? outcomeLine(listing) : "", "Unavailable");
  assert.equal(platform?.features.find((row) => row.feature === "sale_hip_analyze")?.label, undefined);
});
