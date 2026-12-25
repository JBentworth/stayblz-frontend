import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { divisionsNeededForBoard, missingDivisions } from "../src/challenge/dashboardLoad.ts";
import { challengePoolSplitCopy, resolvedChallengePoolSplit } from "../src/challenge/poolSplit.ts";
import { challengeLeaderboardPath, challengePoolSummaryPath } from "../src/challenge/query.ts";
import { clearChallengeGetCache, shareChallengeGet } from "../src/challenge/requestCache.ts";
import { foundingFiftyClaimedCopy, foundingSlotCounterCopy } from "../src/challenge/wavePricing.ts";

beforeEach(() => {
  clearChallengeGetCache();
});

test("challenge GET cache shares in-flight reads and reuses a short TTL", async () => {
  let loads = 0;
  const load = () =>
    new Promise<{ n: number }>((resolve) => {
      loads += 1;
      setTimeout(() => resolve({ n: loads }), 20);
    });
  const [first, second, third] = await Promise.all([
    shareChallengeGet("/api/challenge/config", load),
    shareChallengeGet("/api/challenge/config", load),
    shareChallengeGet("/api/challenge/config", load),
  ]);
  assert.equal(loads, 1);
  assert.deepEqual(first, second);
  assert.deepEqual(second, third);
  const fourth = await shareChallengeGet("/api/challenge/config", load);
  assert.equal(loads, 1);
  assert.deepEqual(fourth, first);
});

test("a /challenge mount plans one config, one quarter pool-summary, and one active division", async () => {
  const counts = new Map<string, number>();
  const read = (path: string) =>
    shareChallengeGet(path, async () => {
      counts.set(path, (counts.get(path) ?? 0) + 1);
      return { path };
    });

  const quarter = "2026-Q4";
  const division = divisionsNeededForBoard({ view: "horses", division: "2YO_CG", searching: false });
  assert.deepEqual(division, ["2YO_CG"]);

  await Promise.all([
    read("/api/challenge/config"),
    read("/api/challenge/config"),
    read("/api/challenge/config"),
    read(challengePoolSummaryPath(quarter)),
    read(challengePoolSummaryPath(quarter)),
    read(challengeLeaderboardPath(division[0], "YTD")),
  ]);

  assert.equal(counts.get("/api/challenge/config") ?? 0, 1);
  assert.equal(counts.get("/api/challenge/pool-summary?quarter=2026-Q4") ?? 0, 1);
  assert.equal(counts.get("/api/challenge/leaderboard?period=ytd&division=2YO_CG") ?? 0, 1);
  assert.equal([...counts.keys()].filter((path) => path.startsWith("/api/challenge/leaderboard")).length, 1);
});

test("initial /challenge board load asks only for the active division", () => {
  assert.deepEqual(divisionsNeededForBoard({ view: "horses", division: "2YO_CG", searching: false }), ["2YO_CG"]);
  assert.deepEqual(divisionsNeededForBoard({ view: "horses", division: "2YO_F", searching: false }), ["2YO_F"]);
  assert.deepEqual(divisionsNeededForBoard({ view: "horses", division: "ALL", searching: false }), [
    "2YO_CG",
    "2YO_F",
    "3YO_OPEN",
    "OLDER_3PLUS",
  ]);
  assert.deepEqual(divisionsNeededForBoard({ view: "owners", division: "2YO_CG", searching: false }), [
    "2YO_CG",
    "2YO_F",
    "3YO_OPEN",
    "OLDER_3PLUS",
  ]);
  assert.deepEqual(missingDivisions(["2YO_CG"], [{ division: "2YO_CG" }]), []);
  assert.deepEqual(missingDivisions(["2YO_F"], [{ division: "2YO_CG" }]), ["2YO_F"]);
});

test("loading split copy stays empty until a live split resolves", () => {
  assert.equal(challengePoolSplitCopy(null), null);
  assert.equal(resolvedChallengePoolSplit(null, undefined), null);
  assert.equal(
    challengePoolSplitCopy(resolvedChallengePoolSplit({ pursePoolSplit: 70, adminReserveSplit: 30 })),
    "70% Bonus Pool · 30% Admin Reserve",
  );
  assert.equal(
    challengePoolSplitCopy(resolvedChallengePoolSplit({ pursePoolSplit: 80, adminReserveSplit: 20 })),
    "80% Bonus Pool · 20% Admin Reserve",
  );
});

test("Founding 50 copy never implies a hard cap of 50 stallions", () => {
  assert.equal(foundingSlotCounterCopy(0), "0 / 50 Founding Slots · Uncapped");
  assert.equal(foundingSlotCounterCopy(42), "42 / 50 Founding Slots · Uncapped");
  assert.equal(foundingFiftyClaimedCopy(0), "Founding 50: 0 / 50 claimed (uncapped total)");
  assert.equal(foundingFiftyClaimedCopy(42), "Founding 50: 42 / 50 claimed (uncapped total)");
});
