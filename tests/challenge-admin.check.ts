import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canOpenChallengeAdmin,
  canSeeRacingChallenge,
  racingChallengeAllowedUserIds,
  RACING_CHALLENGE_DEFAULT_ALLOWED_USER_IDS,
} from "../src/challenge/adminAccess.ts";
import { parseAdminAuditLog, parseAdminNominations, parseAdminOverview, parseAdminSlots } from "../src/challenge/adminParse.ts";
import { lockConfirmPhrase, parseAdminBreed } from "../src/challenge/adminTypes.ts";

const JASON = RACING_CHALLENGE_DEFAULT_ALLOWED_USER_IDS;

test("challenge admin allowlist defaults to the preview account and accepts *", () => {
  assert.deepEqual(racingChallengeAllowedUserIds(""), [JASON]);
  assert.deepEqual(racingChallengeAllowedUserIds(" aaa,bbb ,aaa "), ["aaa", "bbb"]);
  assert.deepEqual(racingChallengeAllowedUserIds("*"), ["*"]);
  assert.equal(canSeeRacingChallenge({ id: JASON }), true);
  assert.equal(canSeeRacingChallenge({ id: "member" }), false);
  assert.equal(canSeeRacingChallenge({ id: "anyone" }, ["*"]), true);
});

test("challenge admin console requires admin role and the allowlist", () => {
  assert.equal(canOpenChallengeAdmin({ id: JASON, role: "admin" }), true);
  assert.equal(canOpenChallengeAdmin({ id: JASON, role: "member" }), false);
  assert.equal(canOpenChallengeAdmin({ id: "other-admin", role: "admin" }), false);
  assert.equal(canOpenChallengeAdmin(null), false);
});

test("admin parsers read overview, slots, nominations, and audit log", () => {
  const overview = parseAdminOverview(
    {
      slotsFilled: 12,
      slotsCap: 50,
      foundingRemaining: 38,
      waitlist: 2,
      renewalsDue: 4,
      foalsByStage: { weanling: 1, yearling: 2, twoYo: 3, threeYo: 4, older: 5 },
      payments: { onTime: 9, late: 1, missing: 2 },
      cashCollected: 12000,
      adminReserve: 2400,
      pool: 9600,
      nextDeadlines: [{ label: "Quarter close", at: "2027-03-31" }],
      syncHealth: "ok",
    },
    "QH",
  );
  assert.equal(overview.slotsFilled, 12);
  assert.equal(overview.payments.late, 1);
  assert.equal(overview.nextDeadlines[0]?.label, "Quarter close");

  const slots = parseAdminSlots(
    {
      slots: [{ slotId: "s1", slotNumber: 12, stallionName: "First Moonflash", status: "active" }],
      waitlist: [{ slotId: "w1", stallionName: "Favorite Cartel", status: "waitlisted" }],
    },
    "TB",
  );
  assert.equal(slots.breed, "TB");
  assert.equal(slots.slots[0]?.stallionName, "First Moonflash");
  assert.equal(slots.waitlist[0]?.waitlisted, true);

  const nominations = parseAdminNominations(
    { nominations: [{ id: "n1", horseName: "Moonflash Jewel", cropYear: 2025, stage: "yearling", status: "eligible" }] },
    "QH",
  );
  assert.equal(nominations.nominations[0]?.horseName, "Moonflash Jewel");

  const log = parseAdminAuditLog({ events: [{ id: "e1", action: "sync.completed", actor: "system" }], total: 1 }, "QH", 1, 20);
  assert.equal(log.events[0]?.action, "sync.completed");
});

test("lock confirmation names breed and quarter", () => {
  assert.equal(parseAdminBreed("tb"), "TB");
  assert.equal(parseAdminBreed(""), "QH");
  assert.equal(lockConfirmPhrase("QH", "2027-Q1"), "LOCK QH Q1 2027");
  assert.equal(lockConfirmPhrase("TB", "2027-Q2"), "LOCK TB Q2 2027");
});
