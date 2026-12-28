import assert from "node:assert/strict";
import test from "node:test";
import { expectedFoalingFrom, mareCardSummary } from "../src/reproduction/dates.ts";
import type { Mare } from "../src/reproduction/types.ts";

const base: Mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  horseName: "Silver Mare",
  ownership: "stable",
  clientName: "",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "open",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

test("expected foaling is 340 days after the conception or breed date", () => {
  assert.equal(expectedFoalingFrom("2026-03-01"), "2027-02-04");
  assert.equal(expectedFoalingFrom("2026-03-01T12:00:00.000Z"), "2027-02-04");
  assert.equal(expectedFoalingFrom(""), "");
});

test("in-foal mare cards show stallion, breed dates, and due date", () => {
  assert.deepEqual(
    mareCardSummary({
      ...base,
      reproductiveStatus: "in_foal",
      inFoalTo: "Dash stallion",
      breedDates: ["2026-03-01", "2026-03-03"],
      expectedFoalingDate: "2027-02-04",
    }),
    ["In foal to Dash stallion", "Bred Mar 1, 2026, Mar 3, 2026", "Due Feb 4, 2027"],
  );
});

test("foaled mare cards show the foaling date", () => {
  assert.deepEqual(
    mareCardSummary({
      ...base,
      reproductiveStatus: "foaled",
      foaledAt: "2027-02-02",
      inFoalTo: "Dash stallion",
    }),
    ["Foaled Feb 2, 2027 · Dash stallion"],
  );
});

test("open mare cards show no pregnancy summary", () => {
  assert.deepEqual(mareCardSummary({ ...base, reproductiveStatus: "open" }), []);
});

test("in-foal cards fall back to pregnancy and cycle dates when mare summary fields are absent", () => {
  assert.deepEqual(
    mareCardSummary(
      { ...base, reproductiveStatus: "in_foal" },
      {
        pregnancies: [{
          id: "preg-1",
          carryingHorseId: base.memberHorseId,
          donorHorseId: null,
          stallionId: null,
          stallionName: "Cycle sire",
          cycleId: null,
          embryoTransferId: null,
          conceptionDate: "2026-03-02",
          expectedFoalingDate: "2027-02-05",
          foalWatchStartDate: "2027-01-16",
          status: "in_foal",
          notes: "",
          createdAt: "2026-03-02T12:00:00.000Z",
          updatedAt: "2026-03-02T12:00:00.000Z",
        }],
        cycles: [{
          id: "cycle-1",
          memberHorseId: base.memberHorseId,
          seasonYear: 2026,
          cycleNumber: 1,
          breedingMethod: "cooled_ai",
          stallionId: null,
          stallionName: "Cycle sire",
          stallionFarm: "",
          stallionContact: "",
          breedingDates: ["2026-03-01"],
          inductionAgent: "none",
          inductionAt: null,
          ovulationAt: null,
          status: "pregnant",
          notes: "",
          createdAt: "2026-03-01T12:00:00.000Z",
          updatedAt: "2026-03-01T12:00:00.000Z",
        }],
      },
    ),
    ["In foal to Cycle sire", "Bred Mar 1, 2026", "Due Feb 5, 2027"],
  );
});
