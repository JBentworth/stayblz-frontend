import assert from "node:assert/strict";
import { test } from "node:test";
import { connectStatusLabel } from "../src/challenge/ownershipUi.ts";
import { isPlaceholderHorseName, verifyHorseOptions } from "../src/challenge/verifyHorses.ts";

test("verify horse list drops Pending placeholders, dedupes case, and sorts A to Z", () => {
  const horses = verifyHorseOptions(
    [
      { horseId: "ledger-1", horseName: "SB Hoonagain" },
      { horseId: "ledger-2", horseName: "Pending" },
      { horseId: "ledger-3", horseName: "  " },
    ],
    [
      { horseId: "catalog-1", horseName: "Sb Hoonagain" },
      { horseId: "catalog-2", horseName: "pending" },
      { horseId: "catalog-3", horseName: "Jess A Cartel" },
      { horseId: "catalog-4", horseName: "Moonflash Jewel" },
      { horseId: "catalog-5", horseName: "Unnamed" },
    ],
  );

  assert.deepEqual(
    horses.map((horse) => horse.horseName),
    ["Jess A Cartel", "Moonflash Jewel", "SB Hoonagain"],
  );
  assert.equal(horses.find((horse) => horse.horseName === "SB Hoonagain")?.horseId, "ledger-1");
  assert.equal(isPlaceholderHorseName("Pending"), true);
  assert.equal(isPlaceholderHorseName("Flashin The Moon"), false);
});

test("Challenge Connect copy stays pending for Challenge payouts instead of Connect not configured", () => {
  assert.equal(connectStatusLabel("not_configured"), "Challenge Connect onboarding pending");
  assert.equal(connectStatusLabel("ready"), "Connect ready");
  assert.equal(connectStatusLabel("pending"), "Challenge Connect setup pending");
  assert.notEqual(connectStatusLabel("not_configured"), "Connect not configured");
});
