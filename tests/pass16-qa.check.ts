import assert from "node:assert/strict";
import { test } from "node:test";
import { barnStatus, isInTraining, withBarnStatus } from "../src/barnStatus";
import { displayBreed } from "../src/displayBreed";
import { calendarDay, timelineWithToday } from "../src/nominations/format";
import { displayHorseName } from "../src/nominations/horseName";
import { mergeHorseNominations } from "../src/nominations/nominationsFromSchedule";
import { maskSecrets } from "../src/notifications/maskSecrets";
import type { HorseNomination, ScheduleItem } from "../src/nominations/api";
import type { InventoryItem, TrackedHorse } from "../src/types";

test("placeholder horse names use the dam and foal year", () => {
  assert.equal(displayHorseName("Pending", { damName: "Monicas Favorite", foalYear: 2026 }), "Name pending · Unregistered · Monicas Favorite · 2026");
  assert.equal(displayHorseName("B Grateful"), "B Grateful");
});

test("breed labels keep Quarter Horse casing", () => {
  assert.equal(displayBreed("Quarter horse"), "Quarter Horse");
  assert.equal(displayBreed("qh"), "Quarter Horse");
});

test("chat previews mask secret-like tokens", () => {
  assert.match(maskSecrets("here is sk_live_abc123XYZ and keep the rest"), /••••/);
  assert.doesNotMatch(maskSecrets("here is sk_live_abc123XYZ and keep the rest"), /sk_live_/);
  assert.equal(maskSecrets("postgres://user:pass@host/db"), "••••");
  assert.equal(maskSecrets("See you at the barn"), "See you at the barn");
});

test("a passed Nov 1 deadline is not treated as today", () => {
  const rows = timelineWithToday(
    [
      { id: "nov", kind: "deadline" as const, on: "2026-11-01T00:00:00.000Z" },
      { id: "jan", kind: "deadline" as const, on: "2027-01-01" },
    ],
    "2026-12-21",
  );
  assert.equal(calendarDay("2026-11-01T00:00:00.000Z"), "2026-11-01");
  assert.deepEqual(rows.map((row) => (row.marker === "today" ? "today" : row.step.id)), ["nov", "today", "jan"]);
});

test("schedule nominations fill an empty horse nominations list", () => {
  const schedule = [{
    horseId: "",
    horseName: "",
    expectedFoal: false,
    damName: "",
    foalYear: null,
    ageBand: "",
    raceId: "nm",
    raceName: "New Mexican Spring Futurity",
    trackName: "Sunland Park",
    breed: "quarter_horse",
    deadlineId: "d1",
    label: "Payment",
    eventKind: "deadline",
    dueOn: "2026-12-21",
    amountCents: 80000,
    payeeName: "",
    paymentUrl: null,
    howToPay: "",
    paymentStatus: "unpaid",
    seedOnly: false,
    formUrl: "",
    payable: true,
    closedLabel: "",
    grouped: true,
    passed: false,
    eligibleHorses: [{ id: "bg", name: "B Grateful", status: "nominated" }],
    horseCount: 1,
    pointed: true,
    documentCount: 0,
  }] as ScheduleItem[];
  const merged = mergeHorseNominations("bg", [] as HorseNomination[], schedule);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.raceName, "New Mexican Spring Futurity");
});

test("tracker status follows barn inventory", () => {
  const horses = [{ id: "h1", status: "Resting" }] as TrackedHorse[];
  const inventory = [{ id: "h1", status: "In training" }] as InventoryItem[];
  assert.equal(withBarnStatus(horses, inventory)[0]?.status, "In training");
  assert.equal(isInTraining(barnStatus("In training", "Resting")), true);
});
