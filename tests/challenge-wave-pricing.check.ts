import assert from "node:assert/strict";
import { test } from "node:test";
import { mockChallengeConfig, mockNominate, mockSlotScarcity } from "../src/challenge/mockStage3.ts";
import {
  mockActivityFeed,
  mockMySlots,
  mockPatchAdminConfig,
  mockPricingQuote,
  mockSwapStallion,
  mockTransferSlot,
  resetMockWaveState,
} from "../src/challenge/mockWave.ts";
import { parseActivityFeed, parseChallengeConfig, parsePricingQuote, pricingQuoteHasPrice, PRICING_QUOTE_LOAD_ERROR } from "../src/challenge/parse.ts";
import {
  bookSizeFromMares,
  earlyFoundingSlotsLeft,
  quoteStallionFee,
  waveForSlotNumber,
} from "../src/challenge/wavePricing.ts";

/** Live GET /api/challenge/pricing-quote?role=stallion&maresBred=40 from stayblz-backend quoteStallionPrice. */
const LIVE_PRICING_QUOTE_40 = {
  role: "stallion",
  maresBred: 40,
  bookSize: "mid",
  bookMultiplier: 1,
  slotNumber: 1,
  waveTier: "founding_1",
  isFoundingSlot: true,
  waveBaseFee: 500,
  annualFee: 500,
  lockedRenewalFee: 500,
  foundingSlotsRemaining: 50,
  foundingWaveSlots: 50,
  currentWave: "founding_1",
  uncapped: true,
  waveLadder: [
    { tier: "founding_1", label: "Early Founding", slotStart: 1, slotEnd: 10, baseFee: 500, foundingLockedRenewal: true },
    { tier: "founding_2", label: "Founding Tier 2", slotStart: 11, slotEnd: 25, baseFee: 1500, foundingLockedRenewal: true },
    { tier: "founding_3", label: "Founding Tier 3", slotStart: 26, slotEnd: 50, baseFee: 2500, foundingLockedRenewal: true },
    { tier: "growth", label: "Growth Wave", slotStart: 51, slotEnd: 100, baseFee: 4000, foundingLockedRenewal: false },
    { tier: "open", label: "Open Wave", slotStart: 101, slotEnd: null, baseFee: 5000, foundingLockedRenewal: false },
  ],
  feeSchedule: {
    foundingWaveFee: 500,
    founding1Fee: 500,
    founding2Fee: 1500,
    founding3Fee: 2500,
    growthWaveFee: 4000,
    openWaveFee: 5000,
    smallBookMultiplier: 0.6,
    midBookMultiplier: 1,
    commercialBookMultiplier: 1.4,
    founding1End: 10,
    founding2End: 25,
    foundingWaveSlots: 50,
    growthWaveEnd: 100,
    weanlingFee: 700,
    yearlingFee: 700,
    twoYoEntryFee: 1000,
    quarterlySustainingFee: 500,
  },
};

test("five-step wave ladder prices founding tiers, growth, and open slots", () => {
  resetMockWaveState();
  assert.equal(waveForSlotNumber(1), "early_founding");
  assert.equal(waveForSlotNumber(10), "early_founding");
  assert.equal(waveForSlotNumber(11), "founding_tier2");
  assert.equal(waveForSlotNumber(25), "founding_tier2");
  assert.equal(waveForSlotNumber(26), "founding_tier3");
  assert.equal(waveForSlotNumber(50), "founding_tier3");
  assert.equal(waveForSlotNumber(51), "growth");
  assert.equal(waveForSlotNumber(100), "growth");
  assert.equal(waveForSlotNumber(101), "open");

  assert.equal(quoteStallionFee(0, 40).amount, 500);
  assert.equal(quoteStallionFee(10, 40).amount, 1500);
  assert.equal(quoteStallionFee(25, 40).amount, 2500);
  assert.equal(quoteStallionFee(50, 40).amount, 4000);
  assert.equal(quoteStallionFee(100, 40).amount, 5000);
  assert.equal(quoteStallionFee(42, 40).foundingRenewalLock, true);
  assert.equal(quoteStallionFee(42, 40).renewalSavings, 2500);
  assert.equal(earlyFoundingSlotsLeft(0), 10);
  assert.equal(earlyFoundingSlotsLeft(7), 3);
  assert.equal(earlyFoundingSlotsLeft(42), 0);
});

test("mares-bred book size scales the live stallion quote", () => {
  resetMockWaveState();
  assert.equal(bookSizeFromMares(1), "small");
  assert.equal(bookSizeFromMares(12), "small");
  assert.equal(bookSizeFromMares(24), "small");
  assert.equal(bookSizeFromMares(25), "mid");
  assert.equal(bookSizeFromMares(40), "mid");
  assert.equal(bookSizeFromMares(59), "mid");
  assert.equal(bookSizeFromMares(60), "commercial");
  assert.equal(bookSizeFromMares(80), "commercial");
  assert.equal(quoteStallionFee(0, 24).amount, 300);
  assert.equal(quoteStallionFee(0, 25).amount, 500);
  assert.equal(quoteStallionFee(0, 59).amount, 500);
  assert.equal(quoteStallionFee(0, 60).amount, 700);
  assert.equal(quoteStallionFee(42, 12).amount, 1500);
  assert.equal(quoteStallionFee(42, 40).amount, 2500);
  assert.equal(quoteStallionFee(42, 80).amount, 3500);
  assert.equal(mockPricingQuote("stallion", 12).amount, 1500);
  assert.equal(mockPricingQuote("stallion", 80).bookMultiplier, 1.4);
});

test("mock enrollment stays open past 50 and activity includes pool deltas", () => {
  resetMockWaveState();
  const scarcity = mockSlotScarcity();
  assert.equal(scarcity.uncapped, true);
  const pastCap = mockNominate(
    { kind: "stallion_slot", stallionName: "Open Wave Sire", maresBred: 40 },
    { ...scarcity, filled: 50 },
  );
  assert.equal("waitlisted" in pastCap, false);
  if (!("waitlisted" in pastCap)) assert.equal(pastCap.amount, 4000);

  const feed = mockActivityFeed();
  assert.ok(feed.events.some((event) => event.kind === "stallion_enrollment" && event.poolDelta === 2000));
  assert.ok(feed.events.some((event) => event.kind === "horse_nomination"));
  assert.ok(feed.events.some((event) => event.kind === "stallion_swap"));
  assert.ok(feed.events.some((event) => event.kind === "slot_transfer"));
});

test("stallion swap, slot transfer, and admin fee controls update mock state", () => {
  resetMockWaveState();
  const slots = mockMySlots().slots;
  assert.equal(slots[0].slotNumber, 12);
  assert.equal(slots[0].lockedRenewalFee, 1500);
  const swapped = mockSwapStallion(slots[0].slotId, { stallionName: "New Sire", equibaseSireId: "QH-NEW" });
  assert.equal(swapped.stallionName, "New Sire");
  assert.equal(swapped.swapsUsed, 1);
  const transferred = mockTransferSlot(slots[1].slotId, { recipientAccount: "other-barn" });
  assert.equal(transferred.status, "transferred");
  assert.equal(mockMySlots().slots.length, 1);

  mockPatchAdminConfig({ earlyFoundingFee: 600, foundingTier3Fee: 2600, weanlingFee: 750, pursePoolSplit: 75, adminReserveSplit: 25 });
  const config = mockChallengeConfig();
  assert.equal(config.earlyFoundingFee, 600);
  assert.equal(config.foundingTier3Fee, 2600);
  assert.equal(config.weanlingFee, 750);
  assert.equal(config.pursePoolSplit, 75);
  assert.equal(config.adminReserveSplit, 25);
  resetMockWaveState();
});

test("activity and pricing quote parsers accept live payloads", () => {
  const feed = parseActivityFeed({
    events: [{ id: "a1", kind: "stallion_enrollment", message: "Slot claimed", createdAt: "2026-12-25T00:00:00.000Z", poolDelta: 2000 }],
  });
  assert.equal(feed.events[0].poolDelta, 2000);
  const quote = parsePricingQuote({
    role: "stallion",
    maresBred: 40,
    slotNumber: 43,
    wave: "founding_tier3",
    amount: 2500,
    baseFee: 2500,
    foundingRenewalLock: true,
    renewalSavings: 2500,
    earlyFoundingSlotsLeft: 0,
  });
  assert.equal(quote.wave, "founding_tier3");
  assert.equal(quote.amount, 2500);
  const liveQuote = parsePricingQuote(LIVE_PRICING_QUOTE_40);
  assert.equal(liveQuote.amount, 500);
  assert.equal(liveQuote.baseFee, 500);
  assert.equal(liveQuote.bookSize, "mid");
  assert.equal(liveQuote.bookMultiplier, 1);
  assert.equal(liveQuote.wave, "early_founding");
  assert.equal(liveQuote.waveLabel, "Early Founding");
  assert.equal(liveQuote.lockedRenewalFee, 500);
  assert.equal(liveQuote.foundingRenewalLock, true);
  assert.equal(liveQuote.openWaveAmount, 5000);
  assert.equal(liveQuote.renewalSavings, 4500);
  assert.equal(pricingQuoteHasPrice(liveQuote), true);
  const smallBook = parsePricingQuote({ ...LIVE_PRICING_QUOTE_40, maresBred: 24, bookSize: "small", bookMultiplier: 0.6, annualFee: 300, lockedRenewalFee: 300 });
  assert.equal(smallBook.amount, 300);
  assert.equal(smallBook.baseFee, 500);
  const commercialBook = parsePricingQuote({ ...LIVE_PRICING_QUOTE_40, maresBred: 60, bookSize: "commercial", bookMultiplier: 1.4, annualFee: 700, lockedRenewalFee: 700 });
  assert.equal(commercialBook.amount, 700);
  const multiplierFromSchedule = parsePricingQuote({
    ...LIVE_PRICING_QUOTE_40,
    maresBred: 12,
    bookSize: "small",
    bookMultiplier: undefined,
    annualFee: undefined,
    waveBaseFee: 500,
  });
  assert.equal(multiplierFromSchedule.bookMultiplier, 0.6);
  assert.equal(multiplierFromSchedule.amount, 300);
  assert.throws(() => parsePricingQuote({ role: "stallion", maresBred: 40, waveTier: "founding_1" }), { message: PRICING_QUOTE_LOAD_ERROR });
  const config = parseChallengeConfig({
    earlyFoundingFee: 500,
    foundingTier2Fee: 1500,
    foundingTier3Fee: 2500,
    growthWaveFee: 4000,
    openWaveFee: 5000,
  });
  assert.equal(config.earlyFoundingFee, 500);
  assert.equal(config.growthWaveFee, 4000);
  assert.equal(config.pursePoolSplit, 80);
  assert.equal(config.adminReserveSplit, 20);
});
