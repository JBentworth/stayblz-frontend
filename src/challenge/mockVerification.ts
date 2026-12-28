import { ChallengeApiError } from "./errors";
export const MOCK_PAYOUT_HORSE_ID = "f1111111-1111-4111-8111-111111111111";
export const MOCK_PAYOUT_HORSE_ID_2 = "f2222222-2222-4222-8222-222222222222";
import type {
  OwnershipRole,
  OwnershipStatus,
  OwnershipVerification,
  PayoutLedger,
  ProofDocumentType,
  StakeholderRole,
  VerificationList,
  VerificationReviewRequest,
  VerificationSubmitRequest,
} from "./types";
import { ROLE_PROOF_DOCUMENTS, isOwnershipRole, isProofDocumentType } from "./types";

const MOCK_USER = "member";
const MOCK_ADMIN = "admin-reviewer";
const SLOT_ID = "11111111-1111-4111-8111-111111111111";

function nowIso(): string {
  return new Date().toISOString();
}

function seed(): OwnershipVerification[] {
  const created = "2026-12-20T18:00:00.000Z";
  return [
    {
      id: "a1111111-1111-4111-8111-111111111111",
      claimantUserId: MOCK_USER,
      horseId: MOCK_PAYOUT_HORSE_ID,
      stallionSlotId: null,
      role: "owner",
      proofDocumentType: "aqha_registration",
      documentReference: "Q-4412098",
      legalEntityName: "Moonflash Racing LLC",
      raceRecordMatchStatus: "matched",
      verificationStatus: "pending_verification",
      reviewerId: null,
      reviewedAt: null,
      reviewNotes: null,
      auditTrail: [{ at: created, actorUserId: MOCK_USER, action: "submitted", notes: null }],
      createdAt: created,
      updatedAt: created,
    },
    {
      id: "a2222222-2222-4222-8222-222222222222",
      claimantUserId: MOCK_USER,
      horseId: MOCK_PAYOUT_HORSE_ID,
      stallionSlotId: null,
      role: "breeder",
      proofDocumentType: "transfer_papers",
      documentReference: "https://docs.example.test/breeder-transfer.pdf",
      legalEntityName: "Jess Sass Me Farm",
      raceRecordMatchStatus: "mismatch",
      verificationStatus: "rejected",
      reviewerId: MOCK_ADMIN,
      reviewedAt: "2026-12-21T16:00:00.000Z",
      reviewNotes: "Transfer papers do not name this horse.",
      auditTrail: [
        { at: created, actorUserId: MOCK_USER, action: "submitted", notes: null },
        { at: "2026-12-21T16:00:00.000Z", actorUserId: MOCK_ADMIN, action: "rejected", notes: "Transfer papers do not name this horse." },
      ],
      createdAt: created,
      updatedAt: "2026-12-21T16:00:00.000Z",
    },
    {
      id: "a3333333-3333-4333-8333-333333333333",
      claimantUserId: MOCK_USER,
      horseId: MOCK_PAYOUT_HORSE_ID,
      stallionSlotId: SLOT_ID,
      role: "stallion_owner",
      proofDocumentType: "stallion_farm_agreement",
      documentReference: "farm-agreement-first-moonflash",
      legalEntityName: "Lazy E Ranch",
      raceRecordMatchStatus: "unmatched",
      verificationStatus: "verified",
      reviewerId: MOCK_ADMIN,
      reviewedAt: "2026-12-21T17:00:00.000Z",
      reviewNotes: "Farm agreement matches the enrolled stallion slot.",
      auditTrail: [
        { at: created, actorUserId: MOCK_USER, action: "submitted", notes: null },
        { at: "2026-12-21T17:00:00.000Z", actorUserId: MOCK_ADMIN, action: "verified", notes: "Farm agreement matches the enrolled stallion slot." },
      ],
      createdAt: created,
      updatedAt: "2026-12-21T17:00:00.000Z",
    },
    {
      id: "a4444444-4444-4444-8444-444444444444",
      claimantUserId: "trainer-claimant",
      horseId: MOCK_PAYOUT_HORSE_ID,
      stallionSlotId: null,
      role: "trainer",
      proofDocumentType: "trainer_license",
      documentReference: "OK-TR-90881",
      legalEntityName: "Pat Trainer",
      raceRecordMatchStatus: "unmatched",
      verificationStatus: "pending_verification",
      reviewerId: null,
      reviewedAt: null,
      reviewNotes: null,
      auditTrail: [{ at: "2026-12-22T15:00:00.000Z", actorUserId: "trainer-claimant", action: "submitted", notes: null }],
      createdAt: "2026-12-22T15:00:00.000Z",
      updatedAt: "2026-12-22T15:00:00.000Z",
    },
    {
      id: "a5555555-5555-4555-8555-555555555555",
      claimantUserId: "jockey-claimant",
      horseId: MOCK_PAYOUT_HORSE_ID_2,
      stallionSlotId: null,
      role: "jockey",
      proofDocumentType: "jockey_license",
      documentReference: "OK-JK-22014",
      legalEntityName: "Riley Jockey",
      raceRecordMatchStatus: "unmatched",
      verificationStatus: "pending_verification",
      reviewerId: null,
      reviewedAt: null,
      reviewNotes: null,
      auditTrail: [{ at: "2026-12-22T16:30:00.000Z", actorUserId: "jockey-claimant", action: "submitted", notes: null }],
      createdAt: "2026-12-22T16:30:00.000Z",
      updatedAt: "2026-12-22T16:30:00.000Z",
    },
  ];
}

let store: OwnershipVerification[] = seed();

export function resetMockVerifications(): void {
  store = seed();
}

function clone(row: OwnershipVerification): OwnershipVerification {
  return { ...row, auditTrail: row.auditTrail.map((event) => ({ ...event })) };
}

function rolesForStakeholder(role: StakeholderRole): OwnershipRole[] {
  if (role === "stallion") return ["stallion_owner", "stallion_farm"];
  return [role];
}

function statusFor(horseId: string, role: StakeholderRole): OwnershipStatus | null {
  const roles = rolesForStakeholder(role);
  const matches = store.filter(
    (row) => roles.includes(row.role) && (row.horseId === horseId || (role === "stallion" && Boolean(row.stallionSlotId))),
  );
  if (matches.some((row) => row.verificationStatus === "verified")) return "verified";
  if (matches.some((row) => row.verificationStatus === "pending_verification")) return "pending_verification";
  if (matches.some((row) => row.verificationStatus === "rejected")) return "rejected";
  return null;
}

export function applyMockOwnershipToLedger(ledger: PayoutLedger): PayoutLedger {
  return {
    ...ledger,
    horses: ledger.horses.map((horse) => ({
      ...horse,
      stakeholders: horse.stakeholders.map((item) => {
        const next = statusFor(horse.horseId, item.role) ?? item.ownershipStatus;
        return {
          ...item,
          ownershipStatus: next,
          payoutHold:
            next === "verified"
              ? item.connectStatus === "ready" && item.w9Status === "verified"
                ? null
                : "awaiting_w9_or_connect"
              : "pending_verification",
        };
      }),
    })),
  };
}

export function mockMyVerifications(): VerificationList {
  return {
    verifications: store.filter((row) => row.claimantUserId === MOCK_USER).map(clone),
  };
}

export function mockAdminVerifications(status = "pending_verification"): VerificationList {
  const filter = status === "verified" || status === "rejected" || status === "pending_verification" ? status : "pending_verification";
  return {
    status: filter,
    verifications: store.filter((row) => row.verificationStatus === filter).map(clone),
  };
}

export function mockSubmitVerification(body: VerificationSubmitRequest): { verification: OwnershipVerification } {
  if (!isOwnershipRole(body.role)) {
    throw new ChallengeApiError(400, "role must be owner, stallion_owner, stallion_farm, breeder, trainer, or jockey.", "invalid_role");
  }
  if (!isProofDocumentType(body.proofDocumentType) || !ROLE_PROOF_DOCUMENTS[body.role].includes(body.proofDocumentType)) {
    throw new ChallengeApiError(400, "proofDocumentType is not accepted for this role.", "invalid_document");
  }
  const documentReference = String(body.documentReference ?? "").trim();
  if (!documentReference) throw new ChallengeApiError(400, "documentReference is required.", "invalid_document");
  const horseId = body.horseId?.trim() || null;
  const stallionSlotId = body.stallionSlotId?.trim() || null;
  if (!horseId && !stallionSlotId) throw new ChallengeApiError(400, "horseId or stallionSlotId is required.", "invalid_reference");
  if ((body.role === "owner" || body.role === "breeder" || body.role === "trainer" || body.role === "jockey") && !horseId) {
    throw new ChallengeApiError(400, "horseId is required for this role.", "invalid_reference");
  }
  const created = nowIso();
  const verification: OwnershipVerification = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `b1111111-1111-4111-8111-${Date.now().toString(16).padStart(12, "0")}`,
    claimantUserId: MOCK_USER,
    horseId,
    stallionSlotId,
    role: body.role,
    proofDocumentType: body.proofDocumentType as ProofDocumentType,
    documentReference,
    legalEntityName: body.legalEntityName?.trim() || null,
    raceRecordMatchStatus: documentReference.toUpperCase().includes("Q-") ? "matched" : "unmatched",
    verificationStatus: "pending_verification",
    reviewerId: null,
    reviewedAt: null,
    reviewNotes: null,
    auditTrail: [{ at: created, actorUserId: MOCK_USER, action: "submitted", notes: null }],
    createdAt: created,
    updatedAt: created,
  };
  store = [verification, ...store];
  return { verification: clone(verification) };
}

export function mockReviewVerification(id: string, body: VerificationReviewRequest): { verification: OwnershipVerification } {
  const notes = String(body.notes ?? "").trim();
  if (body.decision !== "verified" && body.decision !== "rejected") {
    throw new ChallengeApiError(400, "decision must be verified or rejected.", "invalid_review");
  }
  if (!notes) throw new ChallengeApiError(400, "Review notes are required for the audit trail.", "invalid_review");
  const index = store.findIndex((row) => row.id === id);
  if (index < 0) throw new ChallengeApiError(404, "That verification was not found.", "not_found");
  const reviewedAt = nowIso();
  const current = store[index];
  const next: OwnershipVerification = {
    ...current,
    verificationStatus: body.decision,
    reviewerId: MOCK_ADMIN,
    reviewedAt,
    reviewNotes: notes,
    updatedAt: reviewedAt,
    auditTrail: [...current.auditTrail, { at: reviewedAt, actorUserId: MOCK_ADMIN, action: body.decision, notes }],
  };
  store = store.map((row, rowIndex) => (rowIndex === index ? next : row));
  return { verification: clone(next) };
}
