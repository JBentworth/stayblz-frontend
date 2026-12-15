/**
 * Care network, phase 1. Matches stayblz-backend docs/care-network-api.md
 * on cursor/care-network-3aca. billingEnabled is always false.
 * Nothing here creates a bill or sends a message.
 */
import { ApiError, api, apiUpload } from "../api";

export type CareBreed = "quarter_horse" | "thoroughbred";
export type ClaimEvidence = "registration" | "jc_transfer" | "aqha_transfer" | "bill_of_sale" | "transfer";
export type ClaimStatus = "unverified" | "claim_pending" | "held" | "registry_documented" | "rejected";
export type ProviderType = "trainer" | "vet" | "farrier";
export type CareAccess = "view" | "edit_records" | "edit_records_and_bill";
export type DefaultPayer = "owner" | "trainer";
export type RecordKind = "exam" | "procedure" | "xray" | "vaccine" | "coggins" | "health" | "shoeing";
export type TransferStatus =
  | "owner_started"
  | "buyer_requested"
  | "both_confirmed"
  | "staff_approved"
  | "disputed"
  | "completed"
  | "rejected"
  | "cancelled";

export const OWNERSHIP_DISCLAIMER =
  "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).";

export type Claim = {
  id: string;
  horseId: string;
  status: Exclude<ClaimStatus, "unverified">;
  evidence: ClaimEvidence;
  breed: CareBreed;
  registry: string;
  registrationNumber: string;
  documentType?: string | null;
  documentName?: string;
  hasFile: boolean;
  createdAt: string;
};

export type StaffClaim = Claim & {
  claimantId: string;
  matchKey: string;
  transferFrom: string | null;
};

export type OwnershipTransfer = {
  id: string;
  horseId: string;
  sellerId: string;
  buyerId: string;
  status: TransferStatus;
  documentType: string | null;
  registry: string;
  registrationNumber: string;
  documentName: string;
  hasFile: boolean;
  sellerConfirmedAt: string | null;
  buyerConfirmedAt: string | null;
  holdUntil: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type RegistryEvidenceRow = {
  id: string;
  registry: string;
  registrationNumber: string;
  ownerNameOnRecord: string;
  event: string;
  source: string;
  matchConfidence: number;
  ownerHorseId: string | null;
  createdAt: string;
  /** Staff queue: a certificate upload or a forwarded confirmation email. */
  itemType?: "certificate" | "email";
  needsReview?: boolean;
  ownerMismatch?: boolean;
  authentication?: "strong" | "unverified";
};

export type CareProvider = {
  id: string;
  providerType: ProviderType;
  accountId?: string | null;
  access: CareAccess;
  defaultPayer: DefaultPayer;
  status: string;
  canBill: boolean;
  billingEnabled: false;
  createdAt: string;
  acceptedAt?: string | null;
  endedAt?: string | null;
};

export type CareActivity = {
  id: string;
  actorId: string | null;
  action: string;
  summary: string;
  createdAt: string;
};

export type CareRecord = {
  id: string;
  horseId: string;
  providerId: string | null;
  authorId: string;
  kind: RecordKind;
  recordOn: string;
  notes: string;
  expiresOn: string | null;
  shoeType: string | null;
  front: string | null;
  hind: string | null;
  nextDue: string | null;
  createdAt: string;
};

export type ProviderInvite = {
  id: string;
  horseId: string;
  horseName: string;
  breed: string;
  providerType: ProviderType;
  access: CareAccess;
  createdAt: string;
};

export type PublicInvite = { horseName: string; breed: string; senderFirstName: string };

export type FilingFields = {
  evidence: "registration" | "jc_transfer" | "aqha_transfer" | "bill_of_sale";
  breed: CareBreed;
  registry: string;
  registrationNumber: string;
  documentName: string;
};

const claimQuery = (fields: FilingFields) => {
  const q = new URLSearchParams({
    evidence: fields.evidence,
    breed: fields.breed,
    registry: fields.registry,
    registrationNumber: fields.registrationNumber,
    documentName: fields.documentName,
  });
  return q.toString();
};

const proofQuery = (fields: {
  horseId?: string;
  documentType: string;
  registry: string;
  registrationNumber: string;
  documentName: string;
  aqhaId?: string;
}) => {
  const q = new URLSearchParams({
    documentType: fields.documentType,
    registry: fields.registry,
    registrationNumber: fields.registrationNumber,
    documentName: fields.documentName,
  });
  if (fields.horseId) q.set("horseId", fields.horseId);
  if (fields.aqhaId) q.set("aqhaId", fields.aqhaId);
  return q.toString();
};

const missing = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 405);

export const care = {
  /** A note that is not a registry filing. It stays claim_pending. */
  claimNote: (horseId: string, body: { evidence: "transfer"; breed: CareBreed }) =>
    api.post<{ claim: Claim; disclaimer: string }>(`/api/my-horses/${horseId}/claim`, body),
  claimFile: (horseId: string, fields: FilingFields, file: Blob, type: string) =>
    apiUpload<{ claim: Claim; disclaimer: string }>(`/api/my-horses/${horseId}/claim?${claimQuery(fields)}`, file, {
      "Content-Type": type,
    }),
  confirmTransfer: (horseId: string) =>
    api.post<{ ok: true; documentsOwnership: false; disclaimer: string }>(`/api/my-horses/${horseId}/claim/confirm`, {}),
  /** The owner's open transfer. A 404, or an empty list, means none is open yet. */
  openTransfer: async (horseId: string) => {
    try {
      const body = await api.get<{ transfer?: OwnershipTransfer | null; transfers?: OwnershipTransfer[] | null; disclaimer?: string }>(
        `/api/my-horses/${horseId}/transfers`,
      );
      const open = (body.transfers ?? []).find((row) => row && row.status !== "completed" && row.status !== "cancelled" && row.status !== "rejected");
      return { transfer: body.transfer ?? open ?? null, disclaimer: body.disclaimer };
    } catch (error) {
      if (missing(error)) return { transfer: null as OwnershipTransfer | null };
      throw error;
    }
  },
  startTransfer: (horseId: string, buyerId: string) =>
    api.post<{ transfer: OwnershipTransfer; disclaimer: string }>(`/api/my-horses/${horseId}/transfers`, { buyerId }),
  requestTransfer: (
    horseId: string,
    fields: { documentType: string; registry: string; registrationNumber: string; documentName: string; aqhaId?: string },
    file: Blob,
    type: string,
  ) =>
    apiUpload<{ transfer: OwnershipTransfer; disclaimer: string }>(
      `/api/ownership-transfers?${proofQuery({ ...fields, horseId })}`,
      file,
      { "Content-Type": type },
    ),
  confirmTransferParty: (
    id: string,
    proof?: { fields: { documentType: string; registry: string; registrationNumber: string; documentName: string; aqhaId?: string }; file: Blob; type: string },
  ) =>
    proof
      ? apiUpload<{ transfer: OwnershipTransfer; disclaimer: string }>(
          `/api/ownership-transfers/${id}/confirm?${proofQuery(proof.fields)}`,
          proof.file,
          { "Content-Type": proof.type },
        )
      : api.post<{ transfer: OwnershipTransfer; disclaimer: string }>(`/api/ownership-transfers/${id}/confirm`, {}),
  disputeTransfer: (id: string, note: string) =>
    api.post<{ ok: true; status: "disputed"; disclaimer: string }>(`/api/ownership-transfers/${id}/dispute`, { note }),
  settleTransfer: (id: string) =>
    api.post<{ transfer: OwnershipTransfer; disclaimer: string }>(`/api/ownership-transfers/${id}/settle`, {}),
  send: (
    horseId: string,
    body: {
      providerType: ProviderType;
      providerId?: string;
      email?: string;
      phone?: string;
      access: CareAccess;
      paperIds: string[];
      recordIds?: string[];
      defaultPayer: DefaultPayer;
    },
  ) =>
    api.post<{ provider: CareProvider; link: string | null; suggestedText: string | null }>(`/api/my-horses/${horseId}/send`, {
      providerType: body.providerType,
      providerId: body.providerId ?? "",
      email: body.email ?? "",
      phone: body.phone ?? "",
      access: body.access,
      paperIds: body.paperIds,
      recordIds: body.recordIds ?? [],
      defaultPayer: body.defaultPayer,
    }),
  providers: (horseId: string) => api.get<{ providers: CareProvider[] }>(`/api/my-horses/${horseId}/providers`),
  updateProvider: (horseId: string, providerId: string, body: { access?: CareAccess; end?: boolean }) =>
    api.patch<{ provider: CareProvider }>(`/api/my-horses/${horseId}/providers/${providerId}`, body),
  activity: (horseId: string) => api.get<{ activity: CareActivity[] }>(`/api/my-horses/${horseId}/activity`),
  records: (horseId: string) => api.get<{ records: CareRecord[] }>(`/api/horses/${horseId}/records`),
  addRecord: (horseId: string, body: Record<string, unknown>) => api.post<{ record: CareRecord }>(`/api/horses/${horseId}/records`, body),
  addRecordFile: (horseId: string, recordId: string, file: Blob, type: string) =>
    apiUpload<{ file: { id: string; name: string; type: string; size: number } }>(
      `/api/horses/${horseId}/records/${recordId}/files`,
      file,
      { "Content-Type": type },
    ),
  door: (horseId: string) =>
    api.get<{
      role: "lead" | "coowner" | "provider";
      access: "owner" | CareAccess;
      canWrite: boolean;
      canTransfer: boolean;
      canSend: boolean;
      canClaim: boolean;
      horse: { id: string; name: string; breed: string };
    }>(`/api/horses/${horseId}/care`),
  caring: () =>
    api.get<{ horses: { horseId: string; name: string; breed: string; providerType: ProviderType; access: CareAccess }[] }>(
      "/api/provider-invites/horses",
    ),
  invites: () => api.get<{ invites: ProviderInvite[] }>("/api/provider-invites"),
  acceptInvite: (id: string) => api.post<{ ok: true; horseId?: string; providerType?: ProviderType }>(`/api/provider-invites/${id}/accept`, {}),
  declineInvite: (id: string) => api.post<{ ok: true }>(`/api/provider-invites/${id}/decline`, {}),
  acceptToken: (token: string) => api.post<{ ok: true; horseId?: string; providerType?: ProviderType }>("/api/provider-invites/accept", { token }),
  preview: (token: string) => api.get<{ invite: PublicInvite }>(`/api/public/invites/${token}`),
  claims: (status: Exclude<ClaimStatus, "unverified">) =>
    api.get<{ claims: StaffClaim[]; disclaimer?: string }>(`/api/admin/care/claims?status=${status}`),
  decide: (id: string, decision: "document" | "reject", note: string) =>
    api.post<{ claim: { id: string; status: string; breed: CareBreed }; disclaimer?: string }>(`/api/admin/care/claims/${id}`, {
      decision,
      note,
    }),
  transfers: (status: TransferStatus) =>
    api.get<{ transfers: OwnershipTransfer[]; disclaimer?: string }>(`/api/admin/care/transfers?status=${status}`),
  decideTransfer: (id: string, decision: "approve" | "reject" | "cancel" | "dispute") =>
    api.post<{ transfer?: OwnershipTransfer; ok?: true; status?: string; disclaimer?: string }>(`/api/admin/care/transfers/${id}`, {
      decision,
    }),
  evidence: () => api.get<{ evidence: RegistryEvidenceRow[]; disclaimer?: string }>("/api/admin/care/evidence"),
};

export const CLAIM_LABEL: Record<ClaimStatus, string> = {
  unverified: "Unverified",
  claim_pending: "Claim pending",
  held: "Held for review",
  registry_documented: "Registry papers on file",
  rejected: "Rejected",
};

export const ACCESS_LABEL: Record<CareAccess, string> = {
  view: "View only",
  edit_records: "Edit records",
  edit_records_and_bill: "Edit records and bill",
};

export const PROVIDER_LABEL: Record<ProviderType, string> = {
  trainer: "Trainer",
  vet: "Vet",
  farrier: "Farrier",
};

export const RECORD_LABEL: Record<RecordKind, string> = {
  exam: "Exam",
  procedure: "Procedure",
  xray: "X-rays",
  vaccine: "Vaccines",
  coggins: "Coggins",
  health: "Health certificate",
  shoeing: "Shoeing",
};

export const TRANSFER_STATUS_LABEL: Record<TransferStatus, string> = {
  owner_started: "Waiting for the other party",
  buyer_requested: "Waiting for the other party",
  both_confirmed: "Staff review",
  staff_approved: "72-hour hold",
  disputed: "Frozen",
  completed: "Complete",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

/** A community breed string, when it is already Quarter Horse or Thoroughbred. */
export function lockedBreed(breed: string | undefined): CareBreed | null {
  const text = (breed ?? "").toLowerCase();
  if (text.includes("quarter")) return "quarter_horse";
  if (text.includes("thorough")) return "thoroughbred";
  return null;
}

export function registryForBreed(breed: CareBreed): "JC" | "AQHA" {
  return breed === "thoroughbred" ? "JC" : "AQHA";
}

export function registryCode(value: string | undefined): "JC" | "AQHA" | "" {
  const text = (value ?? "").trim().toLowerCase();
  if (!text) return "";
  if (text === "jc" || text.includes("jockey")) return "JC";
  if (text === "aqha" || text.includes("quarter")) return "AQHA";
  return "";
}

/** Papers on file, plus the registry and number when the horse payload includes them. */
export function papersOnFile(registry: string | undefined, number: string | undefined): string {
  const code = registryCode(registry) || registry?.trim() || "";
  const reg = (number ?? "").trim();
  if (code && reg) return `${code} · ${reg}`;
  return code || reg;
}

export function claimStatusFromHorse(horse: {
  owned?: boolean;
  registryDocumented?: boolean;
  ownershipStatus?: string | null;
}): ClaimStatus {
  const known: ClaimStatus[] = ["unverified", "claim_pending", "held", "registry_documented", "rejected"];
  if (horse.ownershipStatus && known.includes(horse.ownershipStatus as ClaimStatus)) return horse.ownershipStatus as ClaimStatus;
  if (horse.registryDocumented || horse.owned) return "registry_documented";
  return "unverified";
}

/** Barn-office wording. Older `verified` / `claimed_pending` values use the same labels. */
export function ownerClaimLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value === "registry_documented" || value === "verified") return CLAIM_LABEL.registry_documented;
  if (value === "claim_pending" || value === "claimed_pending") return CLAIM_LABEL.claim_pending;
  if (value === "held") return CLAIM_LABEL.held;
  if (value === "rejected") return CLAIM_LABEL.rejected;
  if (value === "unverified") return CLAIM_LABEL.unverified;
  return null;
}

export function badgeClass(status: ClaimStatus): string {
  if (status === "registry_documented") return "care-badge";
  if (status === "rejected") return "care-badge is-bad";
  if (status === "held") return "care-badge is-held";
  if (status === "claim_pending") return "care-badge is-pending";
  return "care-badge is-muted";
}

/** What the send sheet may offer. Edit access needs registry papers. A pending claim is view only. */
export function sendAccess(status: ClaimStatus, frozen: boolean): { allowed: CareAccess[]; note: string } {
  if (frozen && status !== "unverified") {
    return {
      allowed: status === "claim_pending" || status === "registry_documented" ? ["view"] : [],
      note: "This horse is frozen while an ownership transfer is disputed. New edit access waits until that ends.",
    };
  }
  if (status === "registry_documented") return { allowed: ["view", "edit_records", "edit_records_and_bill"], note: "" };
  if (status === "claim_pending") {
    return {
      allowed: ["view"],
      note: "A pending claim can share View only. Edit access waits until registry papers are on file.",
    };
  }
  if (status === "held") {
    return {
      allowed: [],
      note: "This claim is held because another claim matches this horse. Sending waits until one filing is matched.",
    };
  }
  if (status === "rejected") {
    return {
      allowed: [],
      note: "This claim was rejected. Open Claim ownership and submit a registry filing before sending this horse.",
    };
  }
  return {
    allowed: [],
    note: "Open Claim ownership and submit a claim before sending this horse. A pending claim can share View only.",
  };
}

export type ShareRole = "trainer" | "vet" | "farrier";
export type SharePermission = "view" | "add_records";
export type ShareStatus = "invited" | "active" | "ended";

export type ShareEvent = {
  id: string;
  field: string;
  from: string;
  to: string;
  changedBy: string;
  changedAt: string;
  needsConfirm: boolean;
  confirmedBy: string | null;
  confirmedAt: string | null;
  canConfirm: boolean;
};

export type ShareCharge = { id: string; description: string; date: string; amountCents: number; createdAt: string };

export type CareShare = {
  id: string;
  horseId: string;
  role: ShareRole;
  permission: SharePermission;
  name: string;
  email: string;
  phone: string;
  accountId: string | null;
  status: ShareStatus;
  arrivedAt: string | null;
  leftAt: string | null;
  accessAfterLeave: "view" | "end";
  dayRateCents: number | null;
  createdAt: string;
  endedAt: string | null;
  bill: { days: number; dayRateCents: number | null; subtotalCents: number; extrasCents: number; totalCents: number; rule: string };
  events: ShareEvent[];
  charges: ShareCharge[];
  horseName?: string;
  breed?: string;
  ownerName?: string;
};

export const SHARE_ROLE: Record<ShareRole, string> = { trainer: "Trainer", vet: "Vet", farrier: "Farrier" };
export const SHARE_PERMISSION: Record<SharePermission, string> = { view: "View only", add_records: "Can add records" };
export const SHARE_STATUS: Record<ShareStatus, string> = { invited: "Invited", active: "Active", ended: "Ended" };

export function money(cents: number | null | undefined) {
  if (cents == null) return "—";
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export const careShare = {
  list: (horseId: string) => api.get<{ shares: CareShare[]; canInvite: boolean; rule: string }>(`/api/horses/${horseId}/shares`),
  create: (horseId: string, body: Record<string, unknown>) =>
    api.post<{ share: CareShare; link: string | null; suggestedText: string | null }>(`/api/horses/${horseId}/shares`, body),
  remove: (horseId: string, shareId: string) => api.delete<{ ok: true }>(`/api/horses/${horseId}/shares/${shareId}`),
  stay: (horseId: string, shareId: string, body: Record<string, unknown>) =>
    api.patch<{ share: CareShare }>(`/api/horses/${horseId}/shares/${shareId}`, body),
  confirm: (horseId: string, shareId: string) => api.post<{ share: CareShare; confirmed: number }>(`/api/horses/${horseId}/shares/${shareId}/confirm`, {}),
  charge: (horseId: string, shareId: string, body: { description: string; date: string; amountCents: number }) =>
    api.post<{ share: CareShare }>(`/api/horses/${horseId}/shares/${shareId}/charges`, body),
  accept: (horseId: string, shareId: string) => api.post<{ share: CareShare }>(`/api/horses/${horseId}/shares/${shareId}/accept`, {}),
  acceptToken: (token: string) => api.post<{ share: CareShare }>(`/api/care-shares/accept`, { token }),
  assigned: () => api.get<{ horses: CareShare[]; rule: string }>(`/api/care-shares/assigned`),
};
