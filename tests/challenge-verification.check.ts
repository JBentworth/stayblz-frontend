import assert from "node:assert/strict";
import { test } from "node:test";
import { ChallengeApiError } from "../src/challenge/errors.ts";
import { mockChallengeConfig, mockNominate, mockPayoutLedger } from "../src/challenge/mockStage3.ts";
import {
  mockAdminVerifications,
  mockMyVerifications,
  mockReviewVerification,
  mockSubmitVerification,
  resetMockVerifications,
} from "../src/challenge/mockVerification.ts";
import { ownershipPill } from "../src/challenge/ownershipUi.ts";
import {
  parseChallengeConfig,
  parseOwnershipVerification,
  parsePayoutLedger,
  parseVerificationList,
} from "../src/challenge/parse.ts";
import { isExcludedState, normalizeParticipantState, stateExcludedMessage } from "../src/challenge/states.ts";

test("payout ledger parser reads ownershipStatus and pending_verification payouts", () => {
  const ledger = parsePayoutLedger(
    {
      quarter: "2026-Q4",
      horses: [
        {
          payoutId: "p1",
          horseId: "f1111111-1111-4111-8111-111111111111",
          horseName: "Flashin The Moon",
          division: "2YO_CG",
          rank: 1,
          totalAward: 100,
          payoutStatus: "pending_verification",
          stakeholders: [
            {
              role: "owner",
              amount: 80,
              connectStatus: "ready",
              w9Status: "verified",
              ownershipStatus: "verified",
              payoutHold: null,
            },
            {
              role: "breeder",
              amount: 10,
              ownership_status: "rejected",
            },
            {
              role: "stallion",
              amount: 10,
              ownershipStatus: "pending_verification",
              payoutHold: "pending_verification",
            },
          ],
        },
      ],
    },
    "2026-Q4",
  );
  assert.equal(ledger.horses[0].payoutStatus, "pending_verification");
  assert.equal(ledger.horses[0].stakeholders[0].ownershipStatus, "verified");
  assert.equal(ledger.horses[0].stakeholders[1].ownershipStatus, "rejected");
  assert.equal(ledger.horses[0].stakeholders[2].payoutHold, "pending_verification");
});

test("verification parsers accept camelCase and snake_case packets", () => {
  const row = parseOwnershipVerification({
    id: "a1111111-1111-4111-8111-111111111111",
    claimant_user_id: "user-1",
    horse_id: "f1111111-1111-4111-8111-111111111111",
    role: "owner",
    proof_document_type: "aqha_registration",
    document_reference: "Q-4412098",
    legal_entity_name: "Moonflash Racing LLC",
    race_record_match_status: "matched",
    verification_status: "pending_verification",
    audit_trail: [{ at: "2026-12-20T18:00:00.000Z", actorUserId: "user-1", action: "submitted" }],
  });
  assert.equal(row?.legalEntityName, "Moonflash Racing LLC");
  assert.equal(row?.proofDocumentType, "aqha_registration");
  const list = parseVerificationList({
    status: "pending_verification",
    verifications: [
      {
        id: "a1111111-1111-4111-8111-111111111111",
        role: "trainer",
        proofDocumentType: "trainer_license",
        documentReference: "OK-TR-1",
        verificationStatus: "verified",
      },
    ],
  });
  assert.equal(list.verifications[0].verificationStatus, "verified");
  assert.equal(parseOwnershipVerification({ id: "x", role: "owner" }), null);
});

test("config parser reads excluded states and the active rules version", () => {
  const config = parseChallengeConfig({
    activeQuarter: "2026-Q4",
    excludedStates: ["wa", "NV", "nope"],
    activeRulesVersion: "2026-v1",
  });
  assert.deepEqual(config.excludedStates, ["WA", "NV"]);
  assert.equal(config.activeRulesVersion, "2026-v1");
  assert.equal(normalizeParticipantState("ok"), "OK");
  assert.equal(isExcludedState("WA", ["NV", "WA"]), true);
  assert.match(stateExcludedMessage("WA"), /Washington/);
});

test("ownership pills stay short and readable", () => {
  assert.deepEqual(ownershipPill("verified"), { text: "Verified", tone: "ok" });
  assert.deepEqual(ownershipPill("pending_verification"), { text: "Held · verification", tone: "warn" });
  assert.deepEqual(ownershipPill("unverified"), { text: "Held · verification", tone: "warn" });
  assert.deepEqual(ownershipPill("rejected"), { text: "Rejected", tone: "bad" });
});

test("mock verification submit and admin review update the payout ledger", () => {
  resetMockVerifications();
  const before = mockPayoutLedger("2026-Q4");
  assert.equal(before.horses[0].stakeholders.find((row) => row.role === "owner")?.ownershipStatus, "pending_verification");
  assert.equal(before.horses[0].stakeholders.find((row) => row.role === "breeder")?.ownershipStatus, "rejected");
  assert.equal(before.horses[0].stakeholders.find((row) => row.role === "stallion")?.ownershipStatus, "verified");

  const submitted = mockSubmitVerification({
    role: "owner",
    horseId: "f1111111-1111-4111-8111-111111111111",
    proofDocumentType: "aqha_registration",
    documentReference: "Q-998877",
    legalEntityName: "Moonflash Racing LLC",
  });
  assert.equal(submitted.verification.verificationStatus, "pending_verification");
  assert.equal(mockMyVerifications().verifications[0].documentReference, "Q-998877");

  const pending = mockAdminVerifications("pending_verification");
  assert.ok(pending.verifications.some((row) => row.role === "trainer"));
  const reviewed = mockReviewVerification(submitted.verification.id, {
    decision: "verified",
    notes: "AQHA papers match the horse on file.",
  });
  assert.equal(reviewed.verification.verificationStatus, "verified");
  const after = mockPayoutLedger("2026-Q4");
  assert.equal(after.horses[0].stakeholders.find((row) => row.role === "owner")?.ownershipStatus, "verified");
  resetMockVerifications();
});

test("mock nominate refuses excluded participant states", () => {
  assert.deepEqual(mockChallengeConfig().excludedStates, ["NV", "WA"]);
  assert.throws(
    () =>
      mockNominate({
        kind: "offspring",
        horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        sireSlotId: "11111111-1111-4111-8111-111111111111",
        damName: "Jess Sass Me",
        foalYear: 2026,
        ageCategory: "weanling",
        participantState: "WA",
        rulesVersion: "2026-v1",
        rulesAcceptedAt: "2026-12-24T12:00:00.000Z",
      }),
    (error: unknown) => error instanceof ChallengeApiError && error.status === 403 && error.code === "state_excluded",
  );
  const ok = mockNominate({
    kind: "offspring",
    horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    sireSlotId: "11111111-1111-4111-8111-111111111111",
    damName: "Jess Sass Me",
    foalYear: 2026,
    ageCategory: "weanling",
    participantState: "OK",
    rulesVersion: "2026-v1",
    rulesAcceptedAt: "2026-12-24T12:00:00.000Z",
  });
  assert.equal("waitlisted" in ok, false);
});
