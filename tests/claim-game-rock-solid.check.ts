import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { commercialValueView } from "../src/claim-game/cardDisplay.ts";
import { consentRequired, paymentRequired } from "../src/claim-game/access.ts";
import {
  CLAIM_GAME_FREE_COPY,
  attachWatchPicks,
  claimConsentCopy,
  parseEntry,
  parseWatchlist,
  subscriptionPrice,
} from "../src/claim-game/parse.ts";
import { emptyTodayFallbackCopy, shouldFallbackTodayToWeek, parseWeeklyPicks } from "../src/claim-game/picks.ts";
import { raceChoiceFromSearch, writeRaceChoice } from "../src/claim-game/raceEntryRules.ts";

test("free-mode copy never quotes $99/month", () => {
  assert.equal(subscriptionPrice(), "Free");
  assert.match(CLAIM_GAME_FREE_COPY, /free right now/i);
  assert.doesNotMatch(CLAIM_GAME_FREE_COPY, /\$99/);
  const status = {
    available: true,
    hasAccess: false,
    hasConsent: false,
    hasPaymentMethod: true,
    complimentary: false,
    planName: "Claim Game",
    priceCents: 9900,
    priceFormatted: "$99/month",
    interval: "month",
    consentVersion: "2026-12-18",
    consentText: "I agree Stayblz bills Claim Game at $99/month, billed monthly.",
    billingReturnPath: "/billing/methods?returnTo=/claim-game",
  };
  assert.equal(claimConsentCopy(status), CLAIM_GAME_FREE_COPY);
});

test("402 CONSENT_REQUIRED is consent, not a payment redirect", () => {
  const consent = { status: 402, code: "CONSENT_REQUIRED" };
  const pay = { status: 402, code: "PAYMENT_METHOD_REQUIRED", details: { returnTo: "/billing/methods?returnTo=/claim-game" } };
  assert.equal(consentRequired(consent), true);
  assert.equal(paymentRequired(consent), null);
  assert.equal(consentRequired(pay), false);
  assert.match(paymentRequired(pay) ?? "", /billing\/methods/);
});

test("CSP img-src allows America's Best Racing horse photos", () => {
  const config = JSON.parse(readFileSync("vercel.json", "utf8")) as {
    headers: Array<{ headers: Array<{ key: string; value: string }> }>;
  };
  const csp = config.headers[0].headers.find((header) => header.key === "Content-Security-Policy")?.value ?? "";
  assert.match(csp, /img-src[^;]*https:\/\/static\.americasbestracing\.net/);
});

test("live picks parse scoreBreakdown.factors, stakes totals, and commercial estimates", () => {
  const entry = parseEntry({
    id: "live-1",
    horseName: "She's Lookin Lucky",
    claimingPrice: 20000,
    overallScore: 49,
    valueTier: 2,
    valueTierLabel: "Playable",
    valueTierPhrase: "Overall 49 · Playable",
    stakesWins: { g1: 0, g2: 0, g3: 0, listed: 0, blackType: 0, total: 0 },
    stakesPlaced: { g1: 0, g2: 0, g3: 1, listed: 0, blackType: 0, total: 1 },
    ownBlackType: true,
    ownBlackTypeText: "At 4: 2nd Cardinal S. [G3]",
    scoreBreakdown: {
      factors: [
        { key: "stallionFee", label: "Stallion fee", score: 8.4, maxWeight: 12, tier: "strong", displayValue: "$80,000", note: "2027 fee on file" },
        { key: "stakesPlaced", label: "Stakes placed", score: 7.9, maxWeight: 12, tier: "good", displayValue: "1 stakes placing", note: "Grade 3 stakes placing on file." },
      ],
    },
    commercialValueEstimate: {
      lowUsd: 85000,
      highUsd: 125000,
      midpointUsd: 105000,
      vsClaimPct: 425,
      basis: ["Racing residual from $8.7K earned per start and age 5"],
    },
  });
  assert.ok(entry);
  assert.equal(entry!.stakesWins, 0);
  assert.equal(entry!.stakesPlaced, 1);
  assert.equal(commercialValueView(entry!)?.label, "$85K – $125K");
  assert.equal(commercialValueView(entry!)?.pending, false);
  assert.match(commercialValueView(entry!)?.basis ?? "", /Racing residual/);
  assert.equal(entry!.valueFactors.some((factor) => factor.value === "$80,000" || factor.value === "1 stakes placing"), true);
});

test("finished no-comps cards say No sale comps on file when commercialValueEstimate is null", () => {
  const pending = parseEntry({
    id: "pending",
    horseName: "Thin Card",
    claimingPrice: 12000,
    commercialValueEstimate: null,
    compCount: 0,
  });
  const omitted = parseEntry({
    id: "omitted",
    horseName: "Legacy Card",
    claimingPrice: 12000,
  });
  assert.equal(pending?.commercialValuePresent, true);
  assert.equal(commercialValueView(pending!)?.label, "No sale comps on file");
  assert.equal(commercialValueView(omitted!), null);
});

test("sale comps and nested pickCard estimates render instead of Comps pending", () => {
  const fromSaleComps = parseEntry({
    id: "comps-1",
    horseName: "Sale Comp Horse",
    claimingPrice: 16000,
    commercialValueEstimate: null,
    saleComps: [{ priceUsd: 42000 }, { salePriceUsd: 58000 }],
  });
  const fromPickCard = parseEntry({
    id: "comps-2",
    horseName: "Pick Card Horse",
    claimingPrice: 16000,
    commercialValueEstimate: null,
    pickCard: { commercialValueEstimate: { lowUsd: 40000, highUsd: 60000 } },
  });
  const fromRange = parseEntry({
    id: "comps-3",
    horseName: "Range Horse",
    claimingPrice: 16000,
    compRange: { lowUsd: 35000, highUsd: 50000 },
  });
  assert.equal(commercialValueView(fromSaleComps!)?.label, "$42K – $58K");
  assert.equal(commercialValueView(fromSaleComps!)?.pending, false);
  assert.equal(commercialValueView(fromPickCard!)?.label, "$40K – $60K");
  assert.equal(commercialValueView(fromRange!)?.label, "$35K – $50K");
});

test("older stake counts and commercial labels still parse", () => {
  const entry = parseEntry({
    id: "legacy",
    horseName: "Legacy Horse",
    claimingPrice: 10000,
    stakesWins: 2,
    stakesPlaced: 1,
    commercialValueEstimate: { label: "$40K – $55K", vsClaimPercent: 20, basis: "Older comps" },
  });
  assert.equal(entry?.stakesWins, 2);
  assert.equal(entry?.stakesPlaced, 1);
  assert.equal(commercialValueView(entry!)?.label, "$40K – $55K");
});

test("My Targets reuse pick black-type, stakes, and commercial fields", () => {
  const pick = parseEntry({
    id: "skull",
    horseName: "Skull My Love",
    raceDate: "2026-12-27",
    claimingPrice: 16000,
    ownBlackType: true,
    ownBlackTypeText: "At 3: 1st Honeybee S.",
    damBlackType: true,
    damBlackTypeText: "Dam won the Test S.",
    stakesWins: { total: 1 },
    stakesPlaced: { total: 2 },
    commercialValueEstimate: { lowUsd: 40000, highUsd: 60000, vsClaimPct: 180, basis: "Stakes mare comps" },
  });
  const watch = parseWatchlist({
    watchlist: [{ id: "watch-skull", horseName: "Skull My Love", raceDate: "2026-12-27", ownBlackType: false }],
  });
  assert.ok(pick && watch);
  const merged = attachWatchPicks(watch!, [pick!]);
  assert.equal(merged[0]?.entry.ownBlackType, true);
  assert.equal(merged[0]?.entry.damBlackType, true);
  assert.equal(merged[0]?.entry.stakesWins, 1);
  assert.equal(merged[0]?.entry.stakesPlaced, 2);
  assert.equal(commercialValueView(merged[0]!.entry)?.label, "$40K – $60K");
});

test("empty today fallback copy names the week range", () => {
  const picks = parseWeeklyPicks({
    window: "today",
    windowStart: "2026-12-25",
    windowEnd: "2026-12-25",
    weekStart: "2026-12-25",
    weekEnd: "2026-12-31",
    todayPickCount: 0,
    weekPickCount: 5,
    picks: [],
  }, parseEntry);
  assert.equal(shouldFallbackTodayToWeek("today", picks), true);
  assert.match(emptyTodayFallbackCopy(picks), /No races today — showing this week's picks/);
  assert.match(emptyTodayFallbackCopy(picks), /Dec 25 – Dec 31/);
});

test("boot.js starts Claim Game status and picks on a /claim-game reload", () => {
  const boot = readFileSync("public/boot.js", "utf8");
  const ready = readFileSync("src/routeReady.ts", "utf8");
  const board = readFileSync("src/claim-game/Board.tsx", "utf8");
  assert.match(boot, /__stayblzClaimStatus/);
  assert.match(boot, /__stayblzClaimPicks/);
  assert.match(boot, /\/api\/claim-game\/picks\?limit=20&window=/);
  assert.match(ready, /20_000/);
  assert.match(board, /prefetchRaceEntriesBoard/);
});

test("Race Entries filters round-trip through the address", () => {
  const params = new URLSearchParams("tab=entries&sex=fm&signal=dam&race=open");
  const choice = raceChoiceFromSearch(params);
  assert.equal(choice.sex, "fm");
  assert.deepEqual(choice.signals, ["dam"]);
  assert.equal(choice.race, "open");
  const written = writeRaceChoice(new URLSearchParams("tab=entries"), choice);
  assert.equal(written.get("sex"), "fm");
  assert.equal(written.get("signal"), "dam");
  assert.equal(written.get("race"), "open");
});
