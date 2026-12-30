import assert from "node:assert/strict";
import { test } from "node:test";
import { mockLeaderboard, mockYearPoolSummary } from "../src/challenge/mockData.ts";
import { parseLeaderboard, parsePoolSummary, parseYearPoolSummary } from "../src/challenge/parse.ts";
import { challengeLeaderboardPath, challengePoolSummaryPath } from "../src/challenge/query.ts";
import {
  aggregateHorseBoards,
  filterConnectionStandings,
  filterLeaderboardHorses,
  industrySplit,
  rollupBreeders,
  rollupFarms,
  rollupOwners,
  rollupStallions,
} from "../src/challenge/standings.ts";
import type { LeaderboardHorse } from "../src/challenge/types.ts";
import { CHALLENGE_DIVISIONS, isYtdPeriod } from "../src/challenge/types.ts";

function horse(partial: Partial<LeaderboardHorse> & Pick<LeaderboardHorse, "horseId" | "horseName">): LeaderboardHorse {
  return {
    rank: 1,
    rankDelta: 0,
    sireName: "First Moonflash",
    damName: "Jess Sass Me",
    sex: "gelding",
    foalYear: 2024,
    breed: "QH",
    totalPoints: 10,
    starts: 2,
    wins: 1,
    lastRace: null,
    badges: [],
    projectedPayout: 1000,
    pointsToNextTier: 0,
    eligible: true,
    qtrSustainingPaid: true,
    ownerName: "Moonflash Racing",
    breederName: "Lazy E Ranch",
    stallionFarmName: "Lazy E Ranch",
    trainerName: "Toby Keeton",
    jockeyName: "G. Garcia",
    earnedPayout: 0,
    ...partial,
  };
}

test("owner, stallion, and farm rollups sum points, starts, and pool share", () => {
  const horses = [
    horse({ horseId: "h1", horseName: "Flashin The Moon", ownerName: "Moonflash Racing", totalPoints: 20, starts: 3, wins: 2, projectedPayout: 5000, earnedPayout: 1000 }),
    horse({ horseId: "h2", horseName: "Jess A Zoomin", ownerName: "Moonflash Racing", sireName: "Apollitical Jess", stallionFarmName: "Lazy E Ranch", totalPoints: 12, starts: 2, wins: 1, projectedPayout: 2000, earnedPayout: 400 }),
    horse({ horseId: "h3", horseName: "Hecks Yeah", ownerName: "Red River Partners", breederName: "Royal Vista Equine", sireName: "Kiss My Hocks", stallionFarmName: "Royal Vista Equine", totalPoints: 18, starts: 3, wins: 1, projectedPayout: 3000, earnedPayout: 0 }),
  ];

  const owners = rollupOwners(horses);
  assert.equal(owners[0].name, "Moonflash Racing");
  assert.equal(owners[0].horseCount, 2);
  assert.equal(owners[0].totalPoints, 32);
  assert.equal(owners[0].starts, 5);
  assert.equal(owners[0].projectedPayout, 7000);
  assert.equal(owners[0].earnedPayout, 1400);
  assert.equal(owners[1].name, "Red River Partners");

  const stallions = rollupStallions(horses);
  assert.equal(stallions.find((row) => row.name === "First Moonflash")?.totalPoints, 20);
  assert.equal(stallions.find((row) => row.name === "Apollitical Jess")?.horseCount, 1);

  const farms = rollupFarms(horses);
  const lazyE = farms.find((row) => row.name === "Lazy E Ranch");
  assert.ok(lazyE);
  assert.equal(lazyE?.horseCount, 2);
  assert.equal(lazyE?.totalPoints, 32);
  assert.equal(lazyE?.projectedPayout, 7000);
  assert.equal(farms.find((row) => row.name === "Royal Vista Equine")?.horseCount, 1);

  const breeders = rollupBreeders(horses);
  assert.equal(breeders[0].name, "Lazy E Ranch");
  assert.equal(breeders[0].horseCount, 2);
  assert.equal(breeders[0].totalPoints, 32);
  assert.equal(breeders[0].projectedPayout, 700);
  assert.equal(breeders[1].name, "Royal Vista Equine");
  assert.equal(breeders[1].projectedPayout, 300);
});

test("standings search matches horse, owner, breeder, stallion, and farm names", () => {
  const horses = [
    horse({ horseId: "h1", horseName: "Flashin The Moon", ownerName: "Moonflash Racing", breederName: "Lazy E Ranch", sireName: "First Moonflash", stallionFarmName: "Lazy E Ranch" }),
    horse({ horseId: "h2", horseName: "Hecks Yeah", ownerName: "Red River Partners", breederName: "Royal Vista Equine", sireName: "Kiss My Hocks", stallionFarmName: "Royal Vista Equine" }),
  ];
  assert.equal(filterLeaderboardHorses(horses, "flashin").length, 1);
  assert.equal(filterLeaderboardHorses(horses, "red river")[0].horseName, "Hecks Yeah");
  assert.equal(filterLeaderboardHorses(horses, "lazy e").length, 1);
  assert.equal(filterLeaderboardHorses(horses, "kiss my")[0].horseName, "Hecks Yeah");
  assert.equal(filterLeaderboardHorses(horses, "royal vista").length, 1);
  const owners = filterConnectionStandings(rollupOwners(horses), "moonflash");
  assert.equal(owners.length, 1);
  assert.equal(owners[0].name, "Moonflash Racing");
});

test("live leaderboard rows without owner or farm still roll up by horse and sire", () => {
  const board = parseLeaderboard(
    {
      quarter: "2026-Q4",
      division: "2YO_CG",
      bonusPool: 978600,
      horses: [
        {
          rank: 1,
          horseId: "live-1",
          horseName: "Fire Moon 9",
          sireName: "Freighttrain B",
          damName: "Painted Wagon",
          totalPoints: 16.5,
          starts: 2,
          wins: 1,
          projectedPayout: 12000,
        },
        {
          rank: 2,
          horseId: "live-2",
          horseName: "Dash Cartel",
          sireName: "Freighttrain B",
          damName: "Dash Ta Fame",
          totalPoints: 11,
          starts: 2,
          wins: 0,
          projectedPayout: 8000,
        },
      ],
    },
    "2YO_CG",
    "2026-Q4",
  );
  assert.equal(board.horses[0].ownerName, "");
  const owners = rollupOwners(board.horses);
  assert.equal(owners.length, 2);
  assert.equal(owners[0].name, "Owner of Fire Moon 9");
  const stallions = rollupStallions(board.horses);
  assert.equal(stallions.length, 1);
  assert.equal(stallions[0].name, "Freighttrain B");
  assert.equal(stallions[0].totalPoints, 27.5);
  assert.equal(stallions[0].projectedPayout, 20000);
  const farms = rollupFarms(board.horses);
  assert.equal(farms[0].name, "Freighttrain B (farm not listed)");
  assert.equal(farms[0].horseCount, 2);
});

test("YTD aggregation adds quarterly points, starts, and payouts", () => {
  const q3 = [
    horse({
      horseId: "h1",
      horseName: "Flashin The Moon",
      totalPoints: 10,
      starts: 1,
      wins: 1,
      projectedPayout: 4000,
      earnedPayout: 4000,
      lastRace: { date: "2026-09-12", trackCode: "RP", trackName: "Remington Park", finishPosition: 1, raceClass: "Allowance" },
    }),
  ];
  const q4 = [
    horse({
      horseId: "h1",
      horseName: "Flashin The Moon",
      totalPoints: 16.5,
      starts: 2,
      wins: 1,
      projectedPayout: 8000,
      earnedPayout: 0,
      lastRace: { date: "2026-12-06", trackCode: "LA", trackName: "Los Alamitos Race Course", finishPosition: 1, raceClass: "Stakes" },
    }),
    horse({ horseId: "h2", horseName: "Jess A Zoomin", totalPoints: 14, starts: 2, wins: 1, projectedPayout: 3000 }),
  ];
  const ytd = aggregateHorseBoards([q3, q4]);
  assert.equal(ytd[0].horseName, "Flashin The Moon");
  assert.equal(ytd[0].totalPoints, 26.5);
  assert.equal(ytd[0].starts, 3);
  assert.equal(ytd[0].wins, 2);
  assert.equal(ytd[0].projectedPayout, 12000);
  assert.equal(ytd[0].earnedPayout, 4000);
  assert.equal(ytd[0].lastRace?.trackCode, "LA");
  assert.equal(ytd[0].rank, 1);
  assert.equal(ytd[1].horseName, "Jess A Zoomin");
});

test("mock year pool and YTD boards cover every 2026 quarter through the current one", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const year = mockYearPoolSummary(now, "YTD");
  assert.equal(year.currentQuarter, "2026-Q4");
  assert.equal(year.currentQuarterBonusPool, 1_118_400);
  assert.equal(year.ytdBonusPool, 649_600 + 788_800 + 947_200 + 1_118_400);
  assert.equal(year.ytdPaidBack, 649_600 + 788_800 + 947_200);
  assert.equal(year.ytdProjectedBack, 1_118_400);
  assert.equal(year.pursePoolSplit, 80);
  assert.equal(year.adminReserveSplit, 20);
  assert.ok(year.activeNominatedHorses >= 40);
  assert.equal(year.activeStallionSlots, 42);
  assert.deepEqual(year.quartersIncluded, ["2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4"]);

  const q4 = mockLeaderboard("2YO_CG", "2026-Q4", now);
  const ytd = mockLeaderboard("2YO_CG", "YTD", now);
  const tb = mockLeaderboard("2YO_CG", "YTD", now, "TB");
  const qh = mockLeaderboard("2YO_F", "YTD", now, "QH");
  assert.equal(q4.horses[0].horseName, "Flashin The Moon");
  assert.ok(tb.horses.length >= 3);
  assert.ok(tb.horses.every((horse) => horse.breed === "TB"));
  assert.ok(qh.horses.every((horse) => horse.breed === "QH"));
  assert.ok(tb.horses.some((horse) => horse.horseName === "Flightline Kid"));
  assert.ok(ytd.horses[0].totalPoints >= q4.horses[0].totalPoints);
  assert.ok(ytd.horses[0].starts >= q4.horses[0].starts);
  assert.ok(ytd.horses[0].ownerName);
  assert.ok(ytd.horses[0].stallionFarmName);

  const nationwide = CHALLENGE_DIVISIONS.flatMap((division) => mockLeaderboard(division, "YTD", now).horses);
  const owners = rollupOwners(nationwide);
  const stallions = rollupStallions(nationwide);
  const farms = rollupFarms(nationwide);
  const breeders = rollupBreeders(nationwide);
  assert.ok(owners.length >= 4);
  assert.ok(stallions.length >= 4);
  assert.ok(farms.length >= 3);
  assert.ok(breeders.length >= 3);
  assert.ok(owners[0].totalPoints >= owners[1].totalPoints);
  const split = industrySplit(year.ytdBonusPool, { owner: 80, breeder: 10, stallion: 10, trainer: 0, jockey: 0 });
  assert.equal(Math.round(split.owner + split.breeder + split.stallion), year.ytdBonusPool);
});

test("live Full Year paths use native YTD endpoints instead of quarterly loops", () => {
  assert.equal(isYtdPeriod("YTD"), true);
  assert.equal(isYtdPeriod("ytd"), true);
  assert.equal(isYtdPeriod("2026-YTD"), true);
  assert.equal(isYtdPeriod("2026-Q4"), false);
  assert.equal(challengePoolSummaryPath("YTD"), "/api/challenge/pool-summary?period=ytd&breed=QH");
  assert.equal(challengeLeaderboardPath("3YO_OPEN", "YTD"), "/api/challenge/leaderboard?period=ytd&breed=QH&division=3YO_OPEN");
  assert.equal(challengePoolSummaryPath("YTD", undefined, "QH"), "/api/challenge/pool-summary?period=ytd&breed=QH");
  assert.equal(challengeLeaderboardPath("2YO_F", "YTD", undefined, "TB"), "/api/challenge/leaderboard?period=ytd&breed=TB&division=2YO_F");
  assert.equal(challengeLeaderboardPath("2YO_CG", "2026-Q4", undefined, "all"), "/api/challenge/leaderboard?quarter=2026-Q4&breed=QH&division=2YO_CG");
  assert.match(challengePoolSummaryPath("YTD"), /period=ytd/);
  assert.doesNotMatch(challengePoolSummaryPath("YTD"), /quarter=2026-Q/);
  assert.doesNotMatch(challengeLeaderboardPath("2YO_CG", "YTD"), /quarter=2026-Q/);
});

test("native YTD payloads keep quarterly parser compatibility when period fields are absent", () => {
  const quarterly = parsePoolSummary({
    quarter: "2026-Q4",
    grossInflows: 1398000,
    bonusPool: 978600,
    adminReserve: 419400,
  });
  assert.equal(quarterly.quarter, "2026-Q4");
  assert.equal(quarterly.period, undefined);
  assert.equal(quarterly.quartersIncluded, undefined);

  const ytd = parseYearPoolSummary({
    quarter: "2026-YTD",
    period: "ytd",
    year: 2026,
    quartersIncluded: ["2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4", "bad"],
    grossInflows: 4380000,
    bonusPool: 3066000,
  });
  assert.equal(ytd.year, 2026);
  assert.equal(ytd.period, "YTD");
  assert.deepEqual(ytd.quartersIncluded, ["2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4"]);

  const board = parseLeaderboard(
    {
      quarter: "2026-Q4",
      division: "2YO_CG",
      bonusPool: 978600,
      horses: [{ rank: 1, horseId: "live-1", horseName: "Fire Moon 9", sireName: "Freighttrain B", totalPoints: 16.5 }],
    },
    "2YO_CG",
    "2026-Q4",
  );
  assert.equal(board.quarter, "2026-Q4");
  assert.equal(board.period, undefined);
  const owners = rollupOwners(board.horses);
  const stallions = rollupStallions(board.horses);
  const farms = rollupFarms(board.horses);
  assert.equal(owners[0].name, "Owner of Fire Moon 9");
  assert.equal(stallions[0].name, "Freighttrain B");
  assert.equal(farms[0].horseCount, 1);
});
