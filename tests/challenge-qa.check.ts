import assert from "node:assert/strict";
import { test } from "node:test";
import { foundingStallionSlots, foundingWaveCopy, stallionsAreUncapped } from "../src/challenge/foundingSlots.ts";
import { parseChallengeConfig, parsePoolSummary, parseSlotScarcity } from "../src/challenge/parse.ts";
import { displayPoolSplit, poolSplitCopy } from "../src/challenge/poolSplit.ts";
import { clearChallengeReadCache, shareChallengeRead } from "../src/challenge/readCache.ts";

test("public split copy defaults to 80/20 and remaps leftover Stage 1 70/30", () => {
  assert.deepEqual(displayPoolSplit(), { pursePoolSplit: 80, adminReserveSplit: 20 });
  assert.deepEqual(displayPoolSplit(70, 30), { pursePoolSplit: 80, adminReserveSplit: 20 });
  assert.deepEqual(displayPoolSplit(75, 25), { pursePoolSplit: 75, adminReserveSplit: 25 });
  assert.equal(poolSplitCopy(), "80% Bonus Pool · 20% Admin Reserve");
  assert.equal(poolSplitCopy(70, 30), "80% Bonus Pool · 20% Admin Reserve");
});

test("config and pool parsers keep 80/20 defaults and read founding stallion slots", () => {
  const config = parseChallengeConfig({
    maxStallionSlots: 50,
    foundingStallionSlots: 50,
    uncappedStallions: true,
    founding1Fee: 500,
    founding2Fee: 1500,
    founding3Fee: 2500,
    foundingWaveFee: 500,
  });
  assert.equal(config.pursePoolSplit, 80);
  assert.equal(config.adminReserveSplit, 20);
  assert.equal(config.foundingStallionSlots, 50);
  assert.equal(config.uncappedStallions, true);
  assert.equal(config.earlyFoundingFee, 500);
  assert.equal(config.foundingTier2Fee, 1500);
  assert.equal(config.foundingTier3Fee, 2500);

  const fallback = parseChallengeConfig({ maxStallionSlots: 50 });
  assert.equal(fallback.foundingStallionSlots, 50);
  assert.equal(fallback.uncappedStallions, true);

  const pool = parsePoolSummary({
    quarter: "2027-Q1",
    breeds: { QH: { activeHorses: 2 }, TB: { activeHorses: 3 } },
  });
  assert.equal(pool.pursePoolSplit, 80);
  assert.equal(pool.adminReserveSplit, 20);
  assert.equal(pool.breed, "QH");
  assert.equal(pool.activeNominatedHorses, 2);

  const slots = parseSlotScarcity({
    filled: 0,
    max: null,
    open: null,
    uncapped: true,
    foundingWaveSlots: 50,
    currentWave: "founding_1",
  });
  assert.equal(slots.foundingMax, 50);
  assert.equal(slots.max, 50);
  assert.equal(slots.uncapped, true);
  assert.equal(slots.wave, "early_founding");
});

test("Founding 50 copy stays distinct from uncapped enrollment", () => {
  assert.equal(foundingStallionSlots({ foundingStallionSlots: 50, maxStallionSlots: 50 }), 50);
  assert.equal(foundingStallionSlots({ maxStallionSlots: 50 }), 50);
  assert.equal(foundingStallionSlots(null, { foundingMax: 50 }), 50);
  assert.equal(stallionsAreUncapped({ uncappedStallions: true }, { uncapped: true }), true);
  assert.match(foundingWaveCopy(42, 50, 42, true), /first 50 slots lock the renewal rate/);
  assert.match(foundingWaveCopy(42, 50, 42, true), /enrollment stays open/);
  assert.doesNotMatch(foundingWaveCopy(50, 50, 63, true), /hard cap|stallion cap/i);
});

test("challenge read cache shares in-flight loads and reuses a short-lived value", async () => {
  clearChallengeReadCache();
  let loads = 0;
  const load = async () => {
    loads += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { ok: true, loads };
  };
  const [first, second] = await Promise.all([
    shareChallengeRead("/api/challenge/config", load),
    shareChallengeRead("/api/challenge/config", load),
  ]);
  assert.equal(loads, 1);
  assert.deepEqual(first, second);
  const third = await shareChallengeRead("/api/challenge/config", load);
  assert.equal(loads, 1);
  assert.deepEqual(third, first);
  const fresh = await shareChallengeRead("/api/challenge/config", load, true);
  assert.equal(loads, 2);
  assert.equal(fresh.loads, 2);
  clearChallengeReadCache();
});
