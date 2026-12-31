import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ApiError } from "../src/api.ts";
import {
  canDeletePregnancy,
  duplicatePregnancyId,
  isDuplicatePregnancy,
  uniquePregnancies,
} from "../src/reproduction/pregnancyRecords.ts";
import type { Pregnancy } from "../src/reproduction/types.ts";

const preg = (id: string): Pregnancy =>
  ({
    id,
    carryingHorseId: "mare-1",
    donorHorseId: null,
    stallionId: null,
    stallionName: "Dash",
    cycleId: null,
    embryoTransferId: null,
    conceptionDate: "2026-03-01",
    expectedFoalingDate: "2027-02-04",
    foalWatchStartDate: "2027-01-15",
    status: "in_foal",
    notes: "",
    createdAt: "2026-03-01T12:00:00.000Z",
    updatedAt: "2026-03-01T12:00:00.000Z",
  }) as Pregnancy;

test("pregnancy cards keep one entry per id", () => {
  const rows = uniquePregnancies([preg("a"), preg("b"), preg("a"), preg("")]);
  assert.deepEqual(
    rows.map((item) => item.id),
    ["a", "b"],
  );
});

test("a 409 duplicate_pregnancy points at the existing id", () => {
  const error = new ApiError(409, "Already saved", "duplicate_pregnancy", 0, {
    code: "duplicate_pregnancy",
    existingId: "preg-kait",
  });
  assert.equal(isDuplicatePregnancy(error), true);
  assert.equal(duplicatePregnancyId(error), "preg-kait");
});

test("owners, co-owners, and barn admins can delete; members cannot", () => {
  assert.equal(canDeletePregnancy("owner"), true);
  assert.equal(canDeletePregnancy("manager"), true);
  assert.equal(canDeletePregnancy("member"), false);
  assert.equal(canDeletePregnancy("member", "coowner"), true);
  assert.equal(canDeletePregnancy("co-owner"), true);
});

test("pregnancy delete turns on for boolean true or the exact string on", () => {
  const flags = readFileSync("src/features/flags.ts", "utf8");
  assert.match(flags, /pregnancyDelete/);
  assert.match(flags, /source\.pregnancyDelete === true \|\| source\.pregnancyDelete === "on"/);
  assert.doesNotMatch(flags, /VITE_FLAG_PREGNANCY_DELETE/);
  const api = readFileSync("src/reproduction/api.ts", "utf8");
  assert.match(api, /\/pregnancies\/\$\{encodeURIComponent\(id\)\}/);
  assert.match(api, /\/restore/);
  assert.match(api, /Idempotency-Key/);
});
