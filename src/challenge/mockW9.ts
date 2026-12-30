import { ChallengeApiError } from "./errors";
import { mockSignatureById } from "./mockSignatures";
import type { PayoutLedger } from "./types";
import type { ChallengeW9, ChallengeW9List, W9ReviewRequest, W9SubmitRequest } from "./types";
import {
  isW9TinType,
  normalizeW9LlcTaxClass,
  normalizeW9Status,
  normalizeW9TaxClassification,
  w9FormError,
  w9OnFile,
} from "./w9Ui";

const MOCK_USER = "member";
const MOCK_ADMIN = "admin-reviewer";

function nowIso(): string {
  return new Date().toISOString();
}

function seed(): ChallengeW9[] {
  return [
    {
      id: "w9-stallion-lazy-e",
      claimantUserId: "user-stallion",
      legalName: "Lazy E Ranch",
      businessName: "Lazy E Ranch",
      taxClassification: "llc",
      llcTaxClass: "partnership",
      addressLine1: "9600 Lazy E Drive",
      city: "Guthrie",
      state: "OK",
      postalCode: "73044",
      tinType: "ein",
      tinLast4: "4412",
      signatureId: "sig-stallion-w9",
      status: "verified",
      submittedAt: "2026-12-18T16:00:00.000Z",
      reviewerId: MOCK_ADMIN,
      reviewedAt: "2026-12-19T15:00:00.000Z",
      reviewNotes: "EIN last four matches the farm packet.",
    },
    {
      id: "w9-breeder-pending",
      claimantUserId: "user-breeder",
      legalName: "Jess Sass Me Farm",
      businessName: null,
      taxClassification: "individual",
      llcTaxClass: null,
      addressLine1: "120 Farm Road",
      city: "Ada",
      state: "OK",
      postalCode: "74820",
      tinType: "ssn",
      tinLast4: "2291",
      signatureId: "sig-breeder-w9",
      status: "pending_review",
      submittedAt: "2026-12-22T18:00:00.000Z",
      reviewerId: null,
      reviewedAt: null,
      reviewNotes: null,
    },
  ];
}

let store: ChallengeW9[] = seed();

export function resetMockW9(): void {
  store = seed();
}

function clone(row: ChallengeW9): ChallengeW9 {
  return { ...row };
}

export function mockMyW9(): { w9: ChallengeW9 | null } {
  const mine = store.find((row) => row.claimantUserId === MOCK_USER) ?? null;
  return { w9: mine ? clone(mine) : null };
}

export function mockAdminW9(status = "pending_review"): ChallengeW9List {
  const filter = status === "verified" || status === "rejected" || status === "pending_review" ? status : "pending_review";
  return {
    status: filter,
    submissions: store.filter((row) => row.status === filter).map(clone),
  };
}

export function mockSubmitW9(body: W9SubmitRequest): { w9: ChallengeW9 } {
  const taxClassification = normalizeW9TaxClassification(body.taxClassification);
  const llcTaxClass = normalizeW9LlcTaxClass(body.llcTaxClass);
  const error = w9FormError({
    legalName: body.legalName,
    businessName: body.businessName ?? "",
    taxClassification,
    llcTaxClass,
    addressLine1: body.addressLine1,
    city: body.city,
    state: body.state,
    postalCode: body.postalCode,
    tinType: body.tinType,
    tinLast4: body.tinLast4,
  });
  if (error) throw new ChallengeApiError(400, error, "invalid_w9");
  if (!taxClassification || !isW9TinType(body.tinType)) {
    throw new ChallengeApiError(400, "W-9 tax classification or TIN type is invalid.", "invalid_w9");
  }
  if (taxClassification === "llc" && !llcTaxClass) {
    throw new ChallengeApiError(400, "llcTaxClass must be c_corp, s_corp, or partnership.", "invalid_w9");
  }
  const signatureId = String(body.signatureId ?? "").trim();
  if (!signatureId) throw new ChallengeApiError(400, "Sign the W-9 certification before submitting.", "invalid_signature");
  const signature = mockSignatureById(signatureId);
  if (!signature || signature.documentType !== "w9_certification") {
    throw new ChallengeApiError(400, "A signed W-9 certification is required.", "invalid_signature");
  }
  const submittedAt = nowIso();
  const next: ChallengeW9 = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `w9-${Date.now().toString(16)}`,
    claimantUserId: MOCK_USER,
    legalName: body.legalName.trim(),
    businessName: body.businessName?.trim() || null,
    taxClassification,
    llcTaxClass: taxClassification === "llc" ? llcTaxClass || null : null,
    addressLine1: body.addressLine1.trim(),
    city: body.city.trim(),
    state: body.state.trim().toUpperCase(),
    postalCode: body.postalCode.trim(),
    tinType: body.tinType,
    tinLast4: body.tinLast4.trim(),
    signatureId,
    status: "pending_review",
    submittedAt,
    reviewerId: null,
    reviewedAt: null,
    reviewNotes: null,
  };
  store = [next, ...store.filter((row) => row.claimantUserId !== MOCK_USER)];
  return { w9: clone(next) };
}

export function mockReviewW9(id: string, body: W9ReviewRequest): { w9: ChallengeW9 } {
  const notes = String(body.notes ?? "").trim();
  if (body.decision !== "verified" && body.decision !== "rejected") {
    throw new ChallengeApiError(400, "decision must be verified or rejected.", "invalid_review");
  }
  if (!notes) throw new ChallengeApiError(400, "Review notes are required for the audit trail.", "invalid_review");
  const index = store.findIndex((row) => row.id === id);
  if (index < 0) throw new ChallengeApiError(404, "That W-9 submission was not found.", "not_found");
  const reviewedAt = nowIso();
  const current = store[index];
  const next: ChallengeW9 = {
    ...current,
    status: body.decision,
    reviewerId: MOCK_ADMIN,
    reviewedAt,
    reviewNotes: notes,
  };
  store = store.map((row, rowIndex) => (rowIndex === index ? next : row));
  return { w9: clone(next) };
}

function statusForRole(role: PayoutLedger["horses"][number]["stakeholders"][number]["role"], fallback: string): string {
  if (role === "owner") {
    const mine = store.find((row) => row.claimantUserId === MOCK_USER);
    return mine?.status ?? "not_started";
  }
  if (role === "breeder") {
    const breeder = store.find((row) => row.claimantUserId === "user-breeder");
    return breeder?.status ?? fallback;
  }
  if (role === "stallion") {
    const stallion = store.find((row) => row.claimantUserId === "user-stallion");
    return stallion?.status ?? fallback;
  }
  return fallback === "complete" ? "verified" : normalizeW9Status(fallback);
}

export function applyMockW9ToLedger(ledger: PayoutLedger): PayoutLedger {
  return {
    ...ledger,
    horses: ledger.horses.map((horse) => ({
      ...horse,
      stakeholders: horse.stakeholders.map((item) => {
        const w9Status = statusForRole(item.role, item.w9Status);
        const verifiedW9 = w9OnFile(w9Status);
        return {
          ...item,
          w9Status,
          payoutHold:
            item.ownershipStatus === "verified"
              ? item.connectStatus === "ready" && verifiedW9
                ? null
                : "awaiting_w9_or_connect"
              : item.payoutHold,
        };
      }),
    })),
  };
}
