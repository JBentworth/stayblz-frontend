import assert from "node:assert/strict";
import { test } from "node:test";
import { CLAIM_GAME_PRICE, billingHref, parseBoard, parseReports, parseStatus, subscriptionPrice } from "../src/claim-game/parse.ts";

const priced = {
  available: true,
  hasAccess: false,
  hasConsent: false,
  hasPaymentMethod: true,
  complimentary: false,
  planName: "Claim Game",
  priceCents: 9900,
  priceFormatted: "$99",
  interval: "month",
  consentVersion: "2026-12-18",
  consentText: "I agree Stayblz bills Claim Game at $99/month.",
  billingReturnPath: "/billing/methods?returnTo=/claim-game",
};

test("$99 a month is the Stayblz subscription price", () => {
  assert.equal(parseStatus(priced)?.complimentary, false);
  assert.equal(parseStatus({ ...priced, complimentary: true })?.complimentary, true);
  assert.equal(parseStatus({ ...priced, hasAccess: false, complimentary: "true" })?.complimentary, true);
  assert.equal(subscriptionPrice(priced), CLAIM_GAME_PRICE);
  assert.equal(subscriptionPrice({ ...priced, priceFormatted: "$99/month", priceCents: null, interval: "" }), "$99/month");
  assert.equal(billingHref(), "/billing/methods?returnTo=/claim-game");
  assert.equal(billingHref("/billing/methods?returnTo=/claim-game"), "/billing/methods?returnTo=/claim-game");
});

test("an empty report list is not a horse", () => {
  assert.deepEqual(parseReports({ reports: [] }), []);
  assert.equal(parseReports({ ok: true }), null);
  const board = parseBoard({ tiers: [], totalEntries: 0, emptyReason: "Danny's first report is not published." });
  assert.equal(board?.tiers.length, 0);
  assert.equal(board?.totalEntries, 0);
});

test("a Danny brief is attached only when the payload sends one", () => {
  const board = parseBoard({
    tiers: [{
      label: "$25k–$49k",
      minPrice: 25000,
      maxPrice: 49999,
      entries: [{
        id: "entry-1",
        horseName: "Sample Claimer",
        sire: "Sample Sire",
        dam: "Sample Dam",
        damSire: "Sample Damsire",
        claimingPrice: 25000,
        isOptionalClaiming: true,
        track: "Sample Park",
        raceNumber: "7",
        raceDate: "2026-12-20",
        postTimeLocal: "2:15 PM",
        postTimeZone: "PT",
        reEntered: true,
        scoutBrief: {
          id: "brief-1",
          scoutAgentName: "Danny",
          summaryNotes: "Black type through the sire. Risk is the optional claim.",
          crossNotes: "Cross checked against the target stallion.",
          reEnteredNote: "In for the second time this meet.",
          publishedAt: "2026-12-18T15:00:00Z",
          equibaseUrl: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=1",
        },
      }],
    }],
    totalEntries: 1,
  });
  const entry = board?.tiers[0]?.entries[0];
  assert.equal(entry?.scoutBrief?.scoutAgentName, "Danny");
  assert.equal(entry?.briefId, "brief-1");
  assert.equal(entry?.sire, "Sample Sire");
  assert.equal(parseBoard({ tiers: [{ label: "Open", entries: [{ id: "x" }] }], totalEntries: 0 })?.tiers[0]?.entries.length, 0);
});
