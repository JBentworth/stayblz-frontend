import assert from "node:assert/strict";
import { test } from "node:test";
import { awardedRacePoints, fieldBonus, pointBreakdown, purseShare, rawRacePoints } from "../src/challenge/points.ts";
import { mockHorseCount, mockHorseProfile, mockLeaderboard, mockPoolSummary } from "../src/challenge/mockData.ts";
import { parseLeaderboard, parsePoolSummary } from "../src/challenge/parse.ts";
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
  assert.equal(summary.bonus_pool, 978_600);
  assert.equal(summary.quarter, "2026-Q4");
  for (const division of CHALLENGE_DIVISIONS) {
    const board = mockLeaderboard(division, summary.quarter);
    assert.ok(board.horses.length >= 10);
    assert.equal(board.horses[0].rank, 1);
    assert.ok(board.horses[0].total_points >= board.horses[1].total_points);
    const profile = mockHorseProfile(board.horses[0].horse_id, summary.quarter);
    assert.ok(profile);
    assert.ok(profile.races.length >= 1);
    for (const race of profile.races) {
      if (race.counted) {
        assert.equal(race.points_awarded, rawRacePoints(race.finish_position, race.race_class, race.field_size));
      } else {
        assert.equal(race.points_awarded, 0);
      }
    }
  }
});

test("pool-summary and leaderboard parsers accept snake_case and camelCase", () => {
  const pool = parsePoolSummary({
    quarter: "2027-Q1",
    bonusPool: 100,
    gross_inflows: 200,
    daysRemaining: 12,
    activeStallionSlots: 42,
  });
  assert.equal(pool.bonus_pool, 100);
  assert.equal(pool.days_remaining, 12);
  const board = parseLeaderboard(
    {
      horses: [
        {
          horseId: "h1",
          horseName: "Flashin The Moon",
          rank: 1,
          rankDelta: 2,
          totalPoints: 40.5,
          starts: 3,
          wins: 2,
          projectedPayout: 1000,
          pointsToNextTier: 0,
        },
      ],
    },
    "2YO_CG",
    "2027-Q1",
  );
  assert.equal(board.horses[0].name, "Flashin The Moon");
  assert.equal(board.horses[0].rank_delta, 2);
  assert.equal(board.horses[0].total_points, 40.5);
});
