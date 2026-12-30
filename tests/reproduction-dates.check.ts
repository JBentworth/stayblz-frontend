import assert from "node:assert/strict";
import test from "node:test";
import {
  conceptionFollowsBreedDates,
  expectedFoalingFrom,
  expectedFoalingIsCustom,
  foalWatchFromDue,
  mareCardSummary,
  pregnancyDatesPayload,
} from "../src/reproduction/dates.ts";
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
  assert.equal(expectedFoalingFrom("2026-05-08"), "2027-04-13");
  assert.equal(expectedFoalingFrom("2026-12-25"), "2027-11-30");
  assert.equal(expectedFoalingFrom(""), "");
});

test("calendar-day math stays on the same date across a late-evening UTC instant", () => {
  assert.equal(expectedFoalingFrom("2026-05-08T23:30:00.000Z"), "2027-04-13");
  assert.equal(expectedFoalingFrom("2026-05-08T00:30:00.000Z"), "2027-04-13");
});

test("foal watch is 20 days before the expected foaling date", () => {
  assert.equal(foalWatchFromDue("2027-04-13"), "2027-03-24");
  assert.equal(foalWatchFromDue("2027-02-04"), "2027-01-15");
  assert.equal(foalWatchFromDue(""), "");
});

test("a saved due date is custom only when it differs from the 340-day calculation", () => {
  assert.equal(expectedFoalingIsCustom("2026-05-08", "2027-04-13"), false);
  assert.equal(expectedFoalingIsCustom("2026-05-08", "2027-11-30"), true);
  assert.equal(expectedFoalingIsCustom("2026-05-08", ""), false);
});

test("conception follows breed dates when it is empty or matches the latest breed date", () => {
  assert.equal(conceptionFollowsBreedDates("", ["2026-05-08"]), true);
  assert.equal(conceptionFollowsBreedDates("2026-05-08", ["2026-05-01", "2026-05-08"]), true);
  assert.equal(conceptionFollowsBreedDates("2026-05-12", ["2026-05-08"]), false);
});

test("save payload keeps a custom due date and moves foal watch with it", () => {
  assert.deepEqual(pregnancyDatesPayload("2026-05-08", "2027-04-20"), {
    conceptionDate: "2026-05-08",
    expectedFoalingDate: "2027-04-20",
    foalWatchStartDate: "2027-03-31",
  });
  assert.deepEqual(pregnancyDatesPayload("", "", ["2026-05-08"]), {
    conceptionDate: "2026-05-08",
    expectedFoalingDate: "2027-04-13",
    foalWatchStartDate: "2027-03-24",
  });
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
