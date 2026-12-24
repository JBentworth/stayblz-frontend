import assert from "node:assert/strict";
import { test } from "node:test";
import { awardedRacePoints, fieldBonus, pointBreakdown, purseShare, rawRacePoints } from "../src/challenge/points.ts";
import { mockHorseCount, mockHorseProfile, mockLeaderboard, mockMyBarn, mockPoolSummary } from "../src/challenge/mockData.ts";
import { mockChallengeConfig, mockNominationCatalog, mockPayoutLedger } from "../src/challenge/mockStage3.ts";
import {
  parseChallengeConfig,
  parseHorseProfile,
  parseLeaderboard,
  parseMyBarn,
  parseNominateResponse,
  parseNominationCatalog,
  parsePayoutLedger,
  parsePoolSummary,
  parseSlotScarcity,
} from "../src/challenge/parse.ts";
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
          projectedAmount: 22325.63,
          disbursedAmount: 0,
          payoutStatus: "provisional",
          stakeholders: [
            {
              role: "owner",
              amount: 17860.5,
              projectedAmount: 17860.5,
              disbursedAmount: 0,
              userId: "u1",
              connectStatus: "not_configured",
              w9Status: "not_started",
              stripeAccountId: null,
            },
          ],
        },
      ],
    },
    "2027-Q1",
  );
  assert.equal(ledger.horses[0].stakeholders[0].connectStatus, "not_configured");
  assert.equal(ledger.horses[0].projectedAmount, 22325.63);
  assert.equal(ledger.horses[0].disbursedAmount, 0);
  assert.equal(ledger.horses[0].stakeholders[0].projectedAmount, 17860.5);
});

test("config, catalog, horse profile, and my-barn parsers match backend PR #300", () => {
  const config = parseChallengeConfig({
    maxStallionSlots: 60,
    stallionAnnualFee: 5000,
    weanlingFee: 700,
    yearlingFee: 700,
    twoYoEntryFee: 1000,
    quarterlySustainingFee: 500,
    pursePoolSplit: 70,
    adminReserveSplit: 30,
    ownerPayoutPct: 80,
    breederPayoutPct: 10,
    stallionPayoutPct: 10,
    trainerPayoutPct: 0,
    jockeyPayoutPct: 0,
    activeQuarter: "2027-Q1",
  });
  assert.equal(config.twoYoEntryFee, 1000);
  assert.equal(config.activeQuarter, "2027-Q1");
  assert.deepEqual(config.excludedStates, []);
  assert.equal(config.activeRulesVersion, "2026-v1");

  const catalog = parseNominationCatalog(
    {
      quarter: "2027-Q1",
      horses: [
        {
          horseId: "h1",
          horseName: "Stub Colt",
          foalYear: 2025,
          sex: "colt",
          registrationNumber: null,
          damName: "Dashin Follies",
          sireName: "First Down Dash",
          ageCategory: "2yo",
          alreadyNominated: false,
          eligibleToNominate: true,
        },
      ],
      slots: [{ id: "s1", sireSlotId: "s1", stallionName: "First Down Dash", equibaseSireId: "QH-SIRE-001", sireId: "QH-SIRE-001", status: "active" }],
    },
    "2027-Q1",
  );
  assert.equal(catalog.horses[0].horseName, "Stub Colt");
  assert.equal(catalog.slots[0].sireSlotId, "s1");

  const profile = parseHorseProfile(
    {
      horseId: "h1",
      horseName: "Corona Cartel 1",
      sireName: "First Down Dash",
      damName: "Dashin Follies",
      quarter: "2027-Q1",
      division: "2YO_CG",
      rank: 3,
      totalPoints: 33.75,
      nominationStatus: "eligible",
      nominationFeePaid: true,
      qtrSustainingPaid: true,
      eligible: true,
      races: [
        {
          id: "r1",
          date: "2027-01-09",
          trackCode: "LA",
          trackName: "Los Alamitos",
          raceClass: "Allowance",
          finishPosition: 1,
          fieldSize: 9,
          basePoints: 10,
          classMultiplier: 1.25,
          fieldBonus: 4,
          totalPoints: 16.5,
          pointsAwarded: 16.5,
          chartPdfUrl: null,
          replayUrl: null,
          isDisqualified: false,
          counted: true,
        },
      ],
    },
    "2027-Q1",
  );
  assert.ok(profile);
  assert.equal(profile?.nominationFeePaid, true);
  assert.equal(profile?.races[0].basePoints, 10);
  assert.equal(profile?.races[0].classMultiplier, 1.25);
  assert.equal(profile?.races[0].fieldBonus, 4);
  assert.equal(profile?.races[0].totalPoints, 16.5);

  const barn = parseMyBarn(
    {
      quarter: "2027-Q1",
      top: {
        division: "2YO_CG",
        horseId: "h1",
        horseName: "Fire Moon 9",
        rank: 1,
        totalPoints: 49.75,
        pointsNeededForTop10: 0,
        pointsToNextTier: 0,
      },
      divisions: [
        { division: "2YO_CG", horseId: "h1", horseName: "Fire Moon 9", rank: 1, totalPoints: 49.75, pointsNeededForTop10: 0, pointsToNextTier: 0 },
      ],
    },
    "2027-Q1",
  );
  assert.equal(barn.top?.horseName, "Fire Moon 9");
  assert.equal(barn.divisions[0].rank, 1);

  assert.equal(mockChallengeConfig("2026-Q4").stallionAnnualFee, 5000);
  assert.equal(mockNominationCatalog("2026-Q4").horses[0].eligibleToNominate, true);
  assert.equal(mockMyBarn("2026-Q4").top?.horseName, "Foose Cartel");
  assert.equal(mockPayoutLedger("2026-Q4").horses[0].projectedAmount, 85627.5);
  assert.equal(mockHorseProfile("sq-2cg-01", "2026-Q4")?.races[0].totalPoints != null, true);
});
