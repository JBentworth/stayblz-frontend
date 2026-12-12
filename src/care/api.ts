/**
 * Care network, phase 1. Matches stayblz-backend docs/care-network-api.md.
 * billingEnabled is always false. Nothing here creates a bill or sends a message.
 */
import { api, apiUpload } from "../api";

export type CareBreed = "quarter_horse" | "thoroughbred";
export type ClaimEvidence = "registration" | "bill_of_sale" | "transfer";
export type ClaimStatus = "unverified" | "claimed_pending" | "held" | "verified" | "rejected";
export type ProviderType = "trainer" | "vet" | "farrier";
export type CareAccess = "view" | "edit_records" | "edit_records_and_bill";
export type DefaultPayer = "owner" | "trainer";
export type RecordKind = "exam" | "procedure" | "xray" | "vaccine" | "coggins" | "health" | "shoeing";

export type Claim = {
  id: string;
  horseId: string;
  status: Exclude<ClaimStatus, "unverified">;
  evidence: ClaimEvidence;
  breed: CareBreed;
  registry: string;
  registrationNumber: string;
  hasFile: boolean;
  createdAt: string;
};

export type StaffClaim = Claim & {
  claimantId: string;
  matchKey: string;
  transferFrom: string | null;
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

const claimQuery = (fields: { evidence: ClaimEvidence; breed: CareBreed; registry: string; registrationNumber: string }) => {
  const q = new URLSearchParams({
    evidence: fields.evidence,
    breed: fields.breed,
    registry: fields.registry,
    registrationNumber: fields.registrationNumber,
  });
  return q.toString();
};

export const care = {
  claim: (horseId: string, body: { evidence: "transfer"; breed: CareBreed; registry: string; registrationNumber: string }) =>
    api.post<{ claim: Claim }>(`/api/my-horses/${horseId}/claim`, body),
  claimFile: (
    horseId: string,
    fields: { evidence: "registration" | "bill_of_sale"; breed: CareBreed; registry: string; registrationNumber: string },
    file: Blob,
    type: string,
  ) => apiUpload<{ claim: Claim }>(`/api/my-horses/${horseId}/claim?${claimQuery(fields)}`, file, { "Content-Type": type }),
  confirmTransfer: (horseId: string) => api.post<{ ok: true }>(`/api/my-horses/${horseId}/claim/confirm`, {}),
  send: (
    horseId: string,
    body: {
      providerType: ProviderType;
      providerId?: string;
      email?: string;
      phone?: string;
      access: CareAccess;
      paperIds: string[];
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
  invites: () => api.get<{ invites: ProviderInvite[] }>("/api/provider-invites"),
  acceptInvite: (id: string) => api.post<{ ok: true; horseId?: string; providerType?: ProviderType }>(`/api/provider-invites/${id}/accept`, {}),
  declineInvite: (id: string) => api.post<{ ok: true }>(`/api/provider-invites/${id}/decline`, {}),
  acceptToken: (token: string) => api.post<{ ok: true; horseId?: string; providerType?: ProviderType }>("/api/provider-invites/accept", { token }),
  preview: (token: string) => api.get<{ invite: PublicInvite }>(`/api/public/invites/${token}`),
  claims: (status: Exclude<ClaimStatus, "unverified">) => api.get<{ claims: StaffClaim[] }>(`/api/admin/care/claims?status=${status}`),
  decide: (id: string, decision: "verify" | "reject", note: string) =>
    api.post<{ claim: { id: string; status: string; breed: CareBreed } }>(`/api/admin/care/claims/${id}`, { decision, note }),
};

export const CLAIM_LABEL: Record<ClaimStatus, string> = {
  unverified: "Unverified",
  claimed_pending: "Claimed (pending)",
  held: "Held for review",
  verified: "Verified owner",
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

/** A community breed string, when it is already Quarter Horse or Thoroughbred. */
export function lockedBreed(breed: string | undefined): CareBreed | null {
  const text = (breed ?? "").toLowerCase();
  if (text.includes("quarter")) return "quarter_horse";
  if (text.includes("thorough")) return "thoroughbred";
  return null;
}

export function claimStatusFromHorse(owned: boolean | undefined, latest?: ClaimStatus | null): ClaimStatus {
  if (owned) return "verified";
  if (latest && latest !== "unverified") return latest;
  return "unverified";
}
