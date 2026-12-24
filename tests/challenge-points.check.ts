import assert from "node:assert/strict";
import { test } from "node:test";
import { awardedRacePoints, fieldBonus, pointBreakdown, purseShare, rawRacePoints } from "../src/challenge/points.ts";
import { mockHorseCount, mockHorseProfile, mockLeaderboard, mockPoolSummary } from "../src/challenge/mockData.ts";
import { parseLeaderboard, parseNominateResponse, parsePayoutLedger, parsePoolSummary, parseSlotScarcity } from "../src/challenge/parse.ts";
import { isNominateWaitlist } from "../src/challenge/types.ts";
import { CHALLENGE_DIVISIONS } from "../src/challenge/types.ts";

test("allowance win with eight horses beaten matches the spec example", () => {
  // 10 pts base × 1.25x Allowance + 4.0 field bonus = 16.5 pts
  assert.equal(rawRacePoints(1, "Allowance", 9), 16.5);
  assert.equal(fieldBonus(1, 9), 4);
  assert.equal(
    pointBreakdown({ finish: 1, raceClass: "Allowance", fieldSize: 9 }),
    "10 pts base × 1.25x Allowance + 4.0 field bonus = 16.5 pts",
  );
});

test("class multipliers, fifth-place base, and the field-bonus cap follow the spec", () => {
  assert.equal(rawRacePoints(1, "Maiden", 10), 14.5);
  assert.equal(rawRacePoints(1, "Stakes", 12), 20);
  assert.equal(rawRacePoints(5, "Claiming", 8), 2.5);
  assert.equal(rawRacePoints(6, "Allowance", 10), 2);
  assert.equal(fieldBonus(1, 20), 5);
});

test("ineligible or unpaid sustaining starts award zero points", () => {
  assert.equal(awardedRacePoints({ finish: 1, raceClass: "Stakes", fieldSize: 10, eligible: true, sustainingPaid: true }), 19.5);
  assert.equal(awardedRacePoints({ finish: 1, raceClass: "Stakes", fieldSize: 10, eligible: true, sustainingPaid: false }), 0);
  assert.equal(awardedRacePoints({ finish: 1, raceClass: "Stakes", fieldSize: 10, disqualified: true, eligible: true, sustainingPaid: true }), 0);
});

test("top-ten purse weights sum to the division pool", () => {
  const pool = 244_650;
  const total = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((sum, rank) => sum + purseShare(rank, pool), 0);
  assert.equal(Math.round(total), pool);
  assert.equal(purseShare(11, pool), 0);
});

test("mock boards cover four divisions and at least forty horses with spec point math", () => {
  assert.ok(mockHorseCount() >= 40);
  const summary = mockPoolSummary(new Date("2026-12-24T12:00:00Z"));
  assert.equal(summary.bonusPool, 978_600);
  assert.equal(summary.quarter, "2026-Q4");
  assert.equal(summary.quarterStartsOn, "2026-10-01");
  assert.equal(summary.quarterEndsOn, "2026-12-31");
  for (const division of CHALLENGE_DIVISIONS) {
    const board = mockLeaderboard(division, summary.quarter);
    assert.equal(board.bonusPool, 978_600);
    assert.ok(board.horses.length >= 10);
    assert.equal(board.horses[0].rank, 1);
    assert.ok(board.horses[0].totalPoints >= board.horses[1].totalPoints);
    const profile = mockHorseProfile(board.horses[0].horseId, summary.quarter);
    assert.ok(profile);
    assert.ok(profile.races.length >= 1);
    for (const race of profile.races) {
      if (race.counted) {
        assert.equal(race.pointsAwarded, rawRacePoints(race.finishPosition, race.raceClass, race.fieldSize));
      } else {
        assert.equal(race.pointsAwarded, 0);
      }
    }
  }
});

test("pool-summary and leaderboard parsers read the backend camelCase contract", () => {
  const pool = parsePoolSummary({
    quarter: "2027-Q1",
    grossInflows: 364500,
    bonusPool: 255150,
    adminReserve: 109350,
    pursePoolSplit: 70,
    adminReserveSplit: 30,
    activeStallionSlots: 59,
    maxStallionSlots: 60,
    daysRemaining: 97,
    quarterStartsOn: "2027-01-01",
    quarterEndsOn: "2027-03-31",
  });
  assert.equal(pool.bonusPool, 255150);
  assert.equal(pool.daysRemaining, 97);
  assert.equal(pool.quarterEndsOn, "2027-03-31");
  const board = parseLeaderboard(
    {
      quarter: "2027-Q1",
      division: "2YO_CG",
      bonusPool: 255150,
      horses: [
        {
          rank: 1,
          rankDelta: 2,
          horseId: "h1",
          horseName: "Fire Moon 9",
          sireName: "Freighttrain B",
          damName: "Painted Wagon",
          sex: "gelding",
          foalYear: 2025,
          totalPoints: 49.75,
          starts: 5,
          wins: 1,
          lastRace: { date: "2027-03-06", trackCode: "ALB", trackName: "Albuquerque Downs", finishPosition: 5, raceClass: "Maiden" },
          badges: ["Eligible", "Track Record"],
          projectedPayout: 22325.63,
          pointsToNextTier: 0,
          eligible: true,
          qtrSustainingPaid: true,
        },
      ],
    },
    "2YO_CG",
    "2027-Q1",
  );
  assert.equal(board.horses[0].horseName, "Fire Moon 9");
  assert.equal(board.horses[0].rankDelta, 2);
  assert.equal(board.horses[0].totalPoints, 49.75);
  assert.equal(board.horses[0].lastRace?.trackCode, "ALB");
});

test("slots, nominate, and payout-ledger parsers match backend PR #300", () => {
  const slots = parseSlotScarcity({ filled: 59, max: 60, open: 1, waitlistCount: 0 });
  assert.equal(slots.open, 1);
  const nominated = parseNominateResponse({
    stub: true,
    kind: "offspring",
    nominationId: "nom-1",
    paymentId: "pay-1",
    paymentIntentId: "pi_stub_1",
    checkoutUrl: null,
    eSignUrl: "https://stayblz-app.com/challenge/esign/stub/1",
    envelopeId: "env-1",
    amount: 1000,
    sustainingFee: 500,
    status: "pending_reg",
  });
  assert.equal(isNominateWaitlist(nominated), false);
  if (!isNominateWaitlist(nominated)) assert.equal(nominated.checkoutUrl, null);
  const waitlisted = parseNominateResponse({
    waitlisted: true,
    kind: "stallion_slot",
    waitlistId: "wait-1",
    filled: 60,
    max: 60,
    waitlistCount: 2,
    status: "waitlisted",
  });
  assert.equal(isNominateWaitlist(waitlisted), true);
  const ledger = parsePayoutLedger(
    {
      quarter: "2027-Q1",
      horses: [
        {
          payoutId: "pay-1",
          horseId: "h1",
          horseName: "Fire Moon 9",
          rank: 1,
          totalAward: 22325.63,
          payoutStatus: "provisional",
          stakeholders: [{ role: "owner", amount: 17860.5, userId: "u1", connectStatus: "not_configured", w9Status: "not_started", stripeAccountId: null }],
        },
      ],
    },
    "2027-Q1",
  );
  assert.equal(ledger.horses[0].stakeholders[0].connectStatus, "not_configured");
});
