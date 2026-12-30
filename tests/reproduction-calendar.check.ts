import assert from "node:assert/strict";
import test from "node:test";
import {
  breedingCalendarEvents,
  firstFoalingMonth,
  foalingCalendarEvents,
  foalingMasterSchedule,
  nextFoalingDay,
} from "../src/reproduction/calendarEvents.ts";
import type { Check, Cycle, EmbryoTransfer, Mare, Pregnancy, Reminder } from "../src/reproduction/types.ts";

const mare: Mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  horseName: "Silver Mare",
  ownership: "client",
  clientName: "Riley Client",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_foal",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "Quiet overnight",
  inFoalTo: "Dash stallion",
  breedDates: ["2026-03-01"],
  expectedFoalingDate: "2027-02-04",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

const cycle: Cycle = {
  id: "cycle-1",
  memberHorseId: mare.memberHorseId,
  seasonYear: 2026,
  cycleNumber: 1,
  breedingMethod: "cooled_ai",
  stallionId: null,
  stallionName: "Dash stallion",
  stallionFarm: "",
  stallionContact: "",
  breedingDates: ["2026-03-01"],
  inductionAgent: "deslorelin",
  inductionAt: "2026-02-28T18:00:00.000Z",
  ovulationAt: "2026-03-02T16:00:00.000Z",
  status: "pregnant",
  notes: "Bred on the second cover",
  createdAt: "2026-02-20T12:00:00.000Z",
  updatedAt: "2026-03-02T12:00:00.000Z",
};

const check: Check = {
  id: "check-1",
  memberHorseId: mare.memberHorseId,
  cycleId: cycle.id,
  embryoTransferId: null,
  checkedAt: "2026-02-27T17:00:00.000Z",
  checkedBy: null,
  checkType: "ultrasound",
  leftFollicleMm: 38,
  rightFollicleMm: 22,
  uterineEdemaGrade: 3,
  cervixTone: "",
  clPresent: null,
  ovulationDetected: false,
  pregnancyStatus: "unknown",
  gestationalDays: null,
  vesicleSizeMm: null,
  heartbeatDetected: null,
  treatmentGiven: "",
  notes: "Ready for Deslorelin",
  aiAnalysis: null,
  billingChargeId: null,
  createdAt: "2026-02-27T17:00:00.000Z",
  updatedAt: "2026-02-27T17:00:00.000Z",
};

const foalCheck: Check = {
  ...check,
  id: "check-foal",
  checkType: "foal_check",
  checkedAt: "2027-01-30T17:00:00.000Z",
  notes: "Udder filling",
};

const pregnancy: Pregnancy = {
  id: "preg-1",
  carryingHorseId: mare.memberHorseId,
  donorHorseId: null,
  stallionId: null,
  stallionName: "Dash stallion",
  cycleId: cycle.id,
  embryoTransferId: null,
  conceptionDate: "2026-03-02",
  expectedFoalingDate: "2027-02-04",
  foalWatchStartDate: "2027-01-15",
  breedDates: ["2026-03-01"],
  status: "in_foal",
  notes: "Single vesicle",
  createdAt: "2026-03-16T12:00:00.000Z",
  updatedAt: "2026-03-16T12:00:00.000Z",
};

const reminders: Reminder[] = [
  {
    id: "r-breed",
    memberHorseId: mare.memberHorseId,
    cycleId: cycle.id,
    pregnancyId: null,
    reminderType: "preg_check_14",
    title: "14-day pregnancy check",
    dueAt: "2026-03-16T16:00:00.000Z",
    status: "pending",
    notes: "",
    sentAt: null,
    createdAt: "2026-03-02T12:00:00.000Z",
  },
  {
    id: "r-foal",
    memberHorseId: mare.memberHorseId,
    cycleId: null,
    pregnancyId: pregnancy.id,
    reminderType: "foal_watch",
    title: "10 days out",
    dueAt: "2027-01-25T16:00:00.000Z",
    status: "pending",
    notes: "",
    sentAt: null,
    createdAt: "2027-01-01T12:00:00.000Z",
  },
  {
    id: "r-window",
    memberHorseId: mare.memberHorseId,
    cycleId: cycle.id,
    pregnancyId: null,
    reminderType: "deslorelin_window",
    title: "Give Deslorelin",
    dueAt: "2026-02-28T16:00:00.000Z",
    status: "pending",
    notes: "",
    sentAt: null,
    createdAt: "2026-02-27T12:00:00.000Z",
  },
];

const transfer: EmbryoTransfer = {
  id: "et-1",
  donorHorseId: mare.memberHorseId,
  cycleId: cycle.id,
  flushDate: "2026-03-09",
  embryoCount: 1,
  embryoGrade: 1,
  embryoStage: "blastocyst",
  embryoSize: "",
  transferType: "fresh",
  transferDate: "2026-03-10",
  recipHorseId: null,
  outcome: "transferred",
  notes: "",
  billingChargeId: null,
  createdAt: "2026-03-09T12:00:00.000Z",
  updatedAt: "2026-03-10T12:00:00.000Z",
};

test("breeding calendar keeps breeding events and drops foaling dates", () => {
  const events = breedingCalendarEvents({
    mares: [mare],
    cycles: [cycle],
    checks: [check, foalCheck],
    reminders,
    embryoTransfers: [transfer],
  });
  const titles = events.map((item) => item.title);
  assert.ok(titles.includes("Ultrasound"));
  assert.ok(titles.includes("Cooled AI"));
  assert.ok(titles.includes("Deslorelin"));
  assert.ok(titles.includes("Ovulation"));
  assert.ok(titles.includes("14-day pregnancy check"));
  assert.ok(titles.includes("Give Deslorelin"));
  assert.ok(titles.includes("Embryo flush"));
  assert.equal(events.some((item) => item.calendar !== "breeding"), false);
  assert.equal(events.some((item) => /foal/i.test(item.title) || item.kind === "live_foaling"), false);
  assert.equal(events.some((item) => item.id === "check:check-foal"), false);
  assert.equal(events.find((item) => item.kind === "cover")?.stallion, "Dash stallion");
  assert.equal(events.find((item) => item.kind === "cover")?.method, "Cooled AI");
});

test("foaling calendar shows live date, 10-day, 3-day, and completed foalings without breeding checks", () => {
  const events = foalingCalendarEvents({
    mares: [mare],
    pregnancies: [pregnancy],
    reminders,
    today: "2027-01-20",
  });
  assert.equal(events.some((item) => item.calendar !== "foaling"), false);
  assert.equal(events.some((item) => item.title === "Ultrasound" || item.title === "Cooled AI"), false);
  const live = events.find((item) => item.kind === "live_foaling");
  assert.equal(live?.day, "2027-02-04");
  assert.equal(live?.highlight, true);
  assert.equal(live?.stallion, "Dash stallion");
  assert.deepEqual(live?.breedDates, ["2026-03-01"]);
  assert.equal(events.filter((item) => item.kind === "reminder_10").length, 1);
  assert.equal(events.find((item) => item.kind === "reminder_10")?.day, "2027-01-25");
  assert.equal(events.find((item) => item.kind === "reminder_3")?.day, "2027-02-01");
  assert.equal(nextFoalingDay(events, "2027-01-20"), "2027-02-04");
  assert.equal(firstFoalingMonth(events, "2027-01-20"), "2027-02");
  assert.equal(live?.ownership, "client");
});

test("master schedule lists due dates, reminder dates, countdown, and client mares", () => {
  const rows = foalingMasterSchedule({
    mares: [mare],
    pregnancies: [pregnancy],
    today: "2027-01-20",
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.mareName, "Silver Mare");
  assert.equal(rows[0]?.clientMare, true);
  assert.equal(rows[0]?.stallion, "Dash stallion");
  assert.deepEqual(rows[0]?.breedDates, ["2026-03-01"]);
  assert.equal(rows[0]?.dueDate, "2027-02-04");
  assert.equal(rows[0]?.reminder10, "2027-01-25");
  assert.equal(rows[0]?.reminder3, "2027-02-01");
  assert.equal(rows[0]?.countdown, "15 days out");
  assert.equal(rows[0]?.statusKey, "in_foal");
});

test("one pregnancy shows one foal watch with the mare name", () => {
  const events = foalingCalendarEvents({
    mares: [{ ...mare, horseName: "Truge", foalWatchStartDate: "2027-01-04" }],
    pregnancies: [{ ...pregnancy, conceptionDate: "2026-02-18", expectedFoalingDate: "2027-01-24", foalWatchStartDate: "2027-01-04", stallionName: "Rock Your World" }],
    reminders: [{
      id: "r-watch",
      memberHorseId: mare.memberHorseId,
      cycleId: null,
      pregnancyId: pregnancy.id,
      reminderType: "foal_watch",
      title: "Truge: foal watch starts",
      dueAt: "2027-01-04T16:00:00.000Z",
      status: "pending",
      notes: "",
      sentAt: null,
      createdAt: "2026-02-18T12:00:00.000Z",
    }],
    today: "2026-12-30",
  });
  const watches = events.filter((item) => item.kind === "foal_watch");
  assert.equal(watches.length, 1);
  assert.equal(watches[0]?.mareName, "Truge");
  assert.equal(watches[0]?.day, "2027-01-04");
  assert.equal(watches[0]?.title, "Foal watch starts");
});

test("foaling calendar records an actual foaling and handles a missing stallion", () => {
  const events = foalingCalendarEvents({
    mares: [{ ...mare, reproductiveStatus: "foaled", foaledAt: "2027-02-02", inFoalTo: "" }],
    pregnancies: [{ ...pregnancy, status: "foaled", foaledAt: "2027-02-02", stallionName: "" }],
    reminders: [],
    today: "2027-02-03",
  });
  const foaled = events.find((item) => item.kind === "foaled");
  assert.equal(foaled?.day, "2027-02-02");
  assert.equal(foaled?.stallion, "");
  assert.equal(events.some((item) => item.kind === "live_foaling"), false);
});
