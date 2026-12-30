import assert from "node:assert/strict";
import { autoSummary, canRemind, normalizeRecipient, remindedToday, seenLine } from "../src/reproduction/ownerShares";

const pregnancy = {
  id: "p1",
  carryingHorseId: "h1",
  donorHorseId: null,
  stallionId: null,
  stallionName: "Mo Town",
  cycleId: null,
  embryoTransferId: null,
  conceptionDate: "2026-02-24",
  expectedFoalingDate: "2027-01-30",
  foalWatchStartDate: "2027-01-10",
  status: "in_foal" as const,
  notes: "",
  createdAt: "2026-02-24T12:00:00.000Z",
  updatedAt: "2026-02-24T12:00:00.000Z",
};

const summary = autoSummary("Bakers Kait", pregnancy, Date.parse("2026-12-30T18:00:00.000Z"));
assert.match(summary, /Day \d+ of \d+/);
assert.match(summary, /in foal to Mo Town/);
assert.match(summary, /foal watch starts Jan 10/);

const viewed = normalizeRecipient({
  id: "r1",
  name: "Kayson Turner",
  email: "kayson@example.test",
  first_viewed_at: "2026-12-30T13:40:00.000Z",
  view_count: 3,
});
assert.ok(viewed);
assert.equal(seenLine(viewed!), "Seen by Kayson · 6:40 AM");
assert.equal(viewed!.viewCount, 3);

const waiting = normalizeRecipient({
  id: "r2",
  name: "Riley Client",
  sent_at: "2026-12-28T12:00:00.000Z",
})!;
assert.equal(seenLine(waiting), "Not opened yet");
assert.equal(canRemind(waiting, "2026-12-28T12:00:00.000Z", Date.parse("2026-12-30T13:00:00.000Z")), true);
assert.equal(
  canRemind({ ...waiting, sentAt: "2026-12-30T12:00:00.000Z" }, "2026-12-30T12:00:00.000Z", Date.parse("2026-12-30T13:00:00.000Z")),
  false,
);

const reminded = { ...waiting, lastRemindedAt: "2026-12-30T15:00:00.000Z" };
assert.equal(remindedToday(reminded, Date.parse("2026-12-30T18:00:00.000Z")), true);
assert.equal(remindedToday(reminded, Date.parse("2026-12-31T18:00:00.000Z")), false);
