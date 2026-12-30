import assert from "node:assert/strict";
import test from "node:test";
import { isOpenPregnancy, openPregnancyForMare, pregnancyExistsId, pregnancyHasRecords } from "../src/reproduction/openPregnancy.ts";
import type { Pregnancy } from "../src/reproduction/types.ts";

const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function pregnancy(patch: Partial<Pregnancy> = {}): Pregnancy {
  return {
    id: "preg-1",
    carryingHorseId: horseId,
    donorHorseId: null,
    stallionId: null,
    stallionName: "Dash stallion",
    cycleId: null,
    embryoTransferId: null,
    conceptionDate: "2026-02-24",
    expectedFoalingDate: "2027-01-30",
    foalWatchStartDate: "2027-01-10",
    status: "in_foal",
    notes: "",
    createdAt: "2026-02-24T12:00:00.000Z",
    updatedAt: "2026-02-24T12:00:00.000Z",
    ...patch,
  };
}

test("open pregnancies are in foal or on foal watch", () => {
  assert.equal(isOpenPregnancy({ status: "in_foal" }), true);
  assert.equal(isOpenPregnancy({ status: "foal_watch" }), true);
  assert.equal(isOpenPregnancy({ status: "foaled" }), false);
  assert.equal(isOpenPregnancy({ status: "lost" }), false);
});

test("a mare's open pregnancy is found and a foaled one is not", () => {
  const open = pregnancy();
  const foaled = pregnancy({ id: "preg-foaled", status: "foaled", foaledAt: "2027-01-28" });
  assert.equal(openPregnancyForMare([foaled, open], horseId)?.id, "preg-1");
  assert.equal(openPregnancyForMare([foaled], horseId), null);
  assert.equal(openPregnancyForMare([open], "other-mare"), null);
});

test("409 pregnancy_exists returns the existing pregnancy id", () => {
  const error = {
    status: 409,
    code: "pregnancy_exists",
    details: {
      error: "This mare already has an open pregnancy.",
      code: "pregnancy_exists",
      pregnancyId: "preg-1",
    },
  };
  assert.equal(pregnancyExistsId(error), "preg-1");
  assert.equal(pregnancyExistsId({ status: 409, code: "other", details: {} }), "");
  assert.equal(pregnancyHasRecords({ status: 409, code: "pregnancy_has_records", details: { code: "pregnancy_has_records" } }), true);
});
