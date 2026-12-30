import assert from "node:assert/strict";
import { test } from "node:test";
import { breedQueryValue, parseProgramBreed, responseBreed, withBreedQuery } from "../src/challenge/breed.ts";
import { parseChallengeConfig, parseNominationCatalog, parsePayoutLedger, parsePoolSummary, parseSlotScarcity } from "../src/challenge/parse.ts";
import { challengeLeaderboardPath, challengePoolSummaryPath } from "../src/challenge/query.ts";
import { mockPayoutLedger, mockSlotScarcity } from "../src/challenge/mockStage3.ts";
import { mockYearPoolSummary } from "../src/challenge/mockData.ts";

test("program breed defaults to QH and treats older responses without breed as QH", () => {
  assert.equal(parseProgramBreed(null), "QH");
  assert.equal(parseProgramBreed(""), "QH");
  assert.equal(parseProgramBreed("ALL"), "QH");
  assert.equal(parseProgramBreed("tb"), "TB");
  assert.equal(responseBreed(undefined), "QH");
  assert.equal(responseBreed("TB"), "TB");
  assert.equal(breedQueryValue("all"), "QH");
  assert.equal(breedQueryValue("TB"), "TB");
});

test("challenge reads always send breed and default omitted breed to QH", () => {
  assert.equal(challengePoolSummaryPath("YTD"), "/api/challenge/pool-summary?period=ytd&breed=QH");
  assert.equal(challengeLeaderboardPath("2YO_CG", "2026-Q4", undefined, "TB"), "/api/challenge/leaderboard?quarter=2026-Q4&breed=TB&division=2YO_CG");
  assert.equal(withBreedQuery("/api/challenge/config", "TB"), "/api/challenge/config?breed=TB");
  assert.equal(withBreedQuery("/api/challenge/slots", undefined), "/api/challenge/slots?breed=QH");
});

test("pool parser never sums QH and TB and uses a labeled breed pool when totals are unlabeled", () => {
  const older = parsePoolSummary({
    quarter: "2027-Q1",
    grossInflows: 1000,
    bonusPool: 800,
    adminReserve: 200,
  });
  assert.equal(older.breed, "QH");
  assert.equal(older.bonusPool, 800);

  const counted = parsePoolSummary({
    quarter: "2027-Q1",
    breeds: { QH: { activeHorses: 2 }, TB: { activeHorses: 3 } },
  });
  assert.equal(counted.activeNominatedHorses, 2);

  const combined = parsePoolSummary(
    {
      quarter: "2027-Q1",
      breed: "ALL",
      combinedPool: true,
      grossInflows: null,
      bonusPool: null,
      pools: {
        QH: { grossInflows: 1000, bonusPool: 800, adminReserve: 200 },
        TB: { grossInflows: 400, bonusPool: 320, adminReserve: 80 },
      },
    },
    "TB",
  );
  assert.equal(combined.breed, "TB");
  assert.equal(combined.grossInflows, 400);
  assert.equal(combined.bonusPool, 320);
  assert.notEqual(combined.bonusPool, 800 + 320);
});

test("config, slots, catalog, and payout parsers treat a missing breed as QH", () => {
  assert.equal(parseChallengeConfig({ maxStallionSlots: 50 }).breed, "QH");
  assert.equal(parseSlotScarcity({ filled: 4 }).breed, "QH");
  const catalog = parseNominationCatalog(
    { horses: [], slots: [{ sireSlotId: "slot-1", stallionName: "First Moonflash" }] },
    "2026-Q4",
  );
  assert.equal(catalog.slots[0]?.breed, "QH");
  assert.equal(parsePayoutLedger({ quarter: "2026-Q4", horses: [] }, "2026-Q4").breed, "QH");
});

test("mock QH and TB programs keep separate pools, slots, and payout ledgers", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const qh = mockYearPoolSummary(now, "YTD", "QH");
  const tb = mockYearPoolSummary(now, "YTD", "TB");
  assert.equal(qh.breed, "QH");
  assert.equal(tb.breed, "TB");
  assert.ok(qh.ytdBonusPool > tb.ytdBonusPool);
  assert.notEqual(qh.ytdBonusPool, qh.ytdBonusPool + tb.ytdBonusPool);
  assert.equal(mockSlotScarcity("QH").filled, 42);
  assert.equal(mockSlotScarcity("TB").filled, 8);
  assert.equal(mockPayoutLedger("2026-Q4", "QH").horses[0]?.horseName, "Flashin The Moon");
  assert.equal(mockPayoutLedger("2026-Q4", "TB").horses[0]?.horseName, "Flightline Kid");
});
