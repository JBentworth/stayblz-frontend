import { ApiError, api, apiRaw, apiUpload, clearApiGetCache, getToken } from "../api";
import { API_BASE } from "../api";
import type { PrefillPayload } from "./filingPayload";

export type FilingStatus = "draft" | "downloaded" | "signed_uploaded" | "submitted" | "accepted" | "returned";
export type FilingMethod = "online" | "mail" | "fax" | "email";

export type RegistryFee = {
  label: string;
  amountUsd: number;
  memberOrNot?: string | null;
  sourceUrl?: string | null;
  verifiedOn?: string | null;
};

export type RegistryFiling = {
  status: FilingStatus;
  method?: FilingMethod | null;
  submittedOn?: string | null;
  trackingNumber?: string | null;
  emailedAt?: string | null;
  emailedTo?: string | null;
  papersReceivedAt?: string | null;
  paperId?: string | null;
  updatedAt?: string | null;
};

export type SubmissionChannel = {
  type: string;
  to?: string | null;
  address?: string | null;
  notes?: string | null;
  sourceUrl?: string | null;
  verifiedOn?: string | null;
  steps?: string[];
  mailto?: string | null;
};

export type RegistryForm = {
  key: string;
  title: string;
  category?: string;
  officialPageUrl?: string | null;
  officialFormUrl?: string | null;
  onlineUrl?: string | null;
  pdfUrl?: string | null;
  fillable?: boolean;
  whoSigns?: string | null;
  notarizationRequired?: boolean;
  submission?: {
    steps?: string[];
    methods?: Array<string | SubmissionChannel>;
    methodTypes?: string[];
    mailAddress?: string | null;
    mailUsps?: string | null;
    mailOvernight?: string | null;
    fax?: string | null;
    email?: string | null;
    maxAttachmentBytes?: number | null;
  } | null;
  fees?: RegistryFee[] | null;
  feeNote?: string | null;
  rush?: { amountUsd?: number; label?: string } | null;
  cardSurcharge?: string | null;
  prefill?: { total: number; filled: number; missing?: string[] } | null;
  questions?: { label?: string; kind?: string; type?: string; input?: string; options?: Array<string | { value?: string; label?: string }>; choices?: Array<string | { value?: string; label?: string }>; multiple?: boolean }[];
  fields?: { label?: string; kind?: string; type?: string; input?: string; options?: Array<string | { value?: string; label?: string }>; choices?: Array<string | { value?: string; label?: string }>; multiple?: boolean }[];
  mailOnly?: boolean;
  paymentRequired?: boolean;
  ownerEmail?: string | null;
  replyToEmail?: string | null;
  filing?: RegistryFiling | null;
  foaledYear?: number | null;
  originalCertificateRequired?: boolean;
  originalCertificateHint?: string | null;
  originalCertificateRule?: string | null;
  signaturesRequired?: number;
  signatureSpots?: { id?: string; who?: string; owner?: boolean; page?: number; x?: number; y?: number; width?: number; height?: number; field?: string }[];
};

export type RegistryGroup = { category: string; documents: RegistryForm[] };

export type RegistryList = {
  breed: string;
  registry: string;
  groups: RegistryGroup[];
};

export type PrefillValue = { label: string; value: string; source?: string };
export type PrefillValues = {
  mode: "values";
  officialUrl?: string | null;
  pdfUrl?: string | null;
  values: PrefillValue[];
  missing?: string[];
  submission?: { steps?: string[] } | null;
};

export type SavedSignature = {
  method: "typed" | "drawn";
  typedName: string | null;
  pngBase64: string | null;
  updatedAt: string;
};

export type SignatureLoad = {
  signature: SavedSignature | null;
  pending: boolean;
};

export type EmailAqhaResult = {
  ok: true;
  emailedTo: string;
  cc: string | null;
  replyTo: string | null;
  filename: string;
  sentAt: string;
  savedToHorse: boolean;
  savedCopy?: { id: string; kind: string; label: string } | null;
  filing?: RegistryFiling | null;
  originalCertificateRequired?: boolean;
  originalCertificateHint?: string | null;
};

export type ReturnedPaperResult = {
  paper: { id: string; kind: string; label: string; number?: string; file?: { name?: string; type?: string; size?: number } | null };
  filing?: RegistryFiling | null;
  papersPath?: string;
};

export type VaultType =
  | "registration_certificate"
  | "coggins"
  | "health_certificate"
  | "vet_record"
  | "bill_of_sale"
  | "lease"
  | "insurance"
  | "other";

export type VaultFile = {
  id: string;
  type: VaultType;
  title: string;
  documentOn?: string | null;
  expiresOn?: string | null;
  expiring?: boolean;
  expired?: boolean;
  notes?: string;
  visibility?: string;
  file?: { name?: string; type?: string; size?: number } | null;
};

export const VAULT_TYPES: { value: VaultType; label: string }[] = [
  { value: "coggins", label: "Coggins" },
  { value: "health_certificate", label: "Health certificate" },
  { value: "vet_record", label: "Vet record" },
  { value: "bill_of_sale", label: "Bill of sale" },
  { value: "registration_certificate", label: "Registration certificate" },
  { value: "lease", label: "Lease" },
  { value: "insurance", label: "Insurance" },
  { value: "other", label: "Other" },
];

export const STATUS_STEPS: { status: FilingStatus; label: string }[] = [
  { status: "draft", label: "Draft" },
  { status: "downloaded", label: "Downloaded" },
  { status: "signed_uploaded", label: "Signed and uploaded" },
  { status: "submitted", label: "Submitted" },
  { status: "accepted", label: "Accepted" },
  { status: "returned", label: "Returned" },
];

const SMALL_WORDS = new Set(["of", "and", "the", "a", "an", "for", "to", "on"]);

export function titleCase(title: string) {
  return String(title ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => (index > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

export function feeLine(doc: RegistryForm) {
  if (doc.feeNote) return doc.feeNote;
  const fees = (Array.isArray(doc.fees) ? doc.fees : []).filter((fee) => fee && typeof fee.amountUsd === "number");
  if (!fees.length) return "Check current fee";
  const first = fees[0];
  const who = first.memberOrNot && first.memberOrNot !== "all" ? ` ${first.memberOrNot}` : "";
  return `${first.label}: $${first.amountUsd}${who}`;
}

/** Email and mail only. Email is listed first whenever the form allows it. Nothing is selected until the owner picks one. */
export function sendChannels(doc: RegistryForm): SubmissionChannel[] {
  const listed = doc.submission?.methods ?? doc.submission?.methodTypes ?? [];
  return listed
    .map((item) => (typeof item === "string" ? { type: item } : item))
    .filter((item) => item.type === "email" || item.type === "mail")
    .map((item) => ({
      ...item,
      to: item.to ?? (item.type === "email" ? doc.submission?.email : null) ?? null,
      address: item.address ?? (item.type === "mail" ? (doc.submission?.mailUsps || doc.submission?.mailAddress) : null) ?? null,
    }))
    .sort((a, b) => (a.type === "email" ? 0 : 1) - (b.type === "email" ? 0 : 1));
}

export function progressLine(doc: RegistryForm) {
  const prefill = doc.prefill;
  if (!prefill || !prefill.total) return "";
  return `${prefill.filled} of ${prefill.total} filled from Stayblz`;
}

const root = (horseId: string) => `/api/my-horses/${horseId}`;

const DEFAULT_PREFILL: PrefillPayload = {
  proposedNames: [],
  choices: { rush: false, overnight: null, membership: null },
  speed: "standard",
  answers: {},
  confirmDate: false,
  owners: [],
  paymentMethod: null,
  card: { number: "", exp: "", name: "", zip: "", brand: "visa" },
  applySignature: false,
};

async function signatureFetch(method: string, body?: unknown): Promise<SignatureLoad> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/registry-documents/signature`, {
      method,
      credentials: "include",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "We can't reach Stayblz right now. Check your internet connection and try again.", "network");
  }
  let details: Record<string, unknown> = {};
  try {
    details = (await res.json()) as Record<string, unknown>;
  } catch {
    details = {};
  }
  if (res.status === 503 && details.code === "schema_pending") return { signature: null, pending: true };
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof details.error === "string" && details.error.trim() ? details.error : "The saved signature could not be loaded.",
      typeof details.code === "string" ? details.code : undefined,
      0,
      details,
    );
  }
  const signature = details.signature && typeof details.signature === "object" ? (details.signature as SavedSignature) : null;
  return { signature, pending: false };
}

export const documentCenterApi = {
  list: (horseId: string) => api.get<RegistryList>(`${root(horseId)}/registry-documents`),
  prefill: (horseId: string, key: string, payload: PrefillPayload = DEFAULT_PREFILL, signal?: AbortSignal) =>
    apiRaw(`${root(horseId)}/registry-documents/${encodeURIComponent(key)}/prefill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    }),
  emailAqha: (horseId: string, key: string, payload: PrefillPayload) =>
    api.post<EmailAqhaResult>(`${root(horseId)}/registry-documents/${encodeURIComponent(key)}/email-aqha`, payload, { timeoutMs: 60_000 }),
  uploadPapers: async (horseId: string, key: string, file: File) => {
    const res = await apiRaw(`${root(horseId)}/registry-documents/${encodeURIComponent(key)}/papers?name=${encodeURIComponent(file.name)}`, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    clearApiGetCache();
    return (await res.json()) as ReturnedPaperResult;
  },
  getSignature: () => signatureFetch("GET"),
  saveSignature: (body: { method: "typed"; typedName: string } | { method: "drawn"; pngBase64: string }) => signatureFetch("PUT", body),
  clearSignature: () => signatureFetch("DELETE"),
  setStatus: (horseId: string, key: string, body: { status: FilingStatus; method?: FilingMethod; submittedOn?: string; trackingNumber?: string }) =>
    api.post<{ filing: RegistryFiling }>(`${root(horseId)}/registry-documents/${encodeURIComponent(key)}/status`, body),
  vault: (horseId: string) => api.get<{ documents: VaultFile[] }>(`${root(horseId)}/documents`),
  upload: (horseId: string, file: File, fields: { type: VaultType; title: string; expiresOn?: string }) => {
    const query = new URLSearchParams({ type: fields.type, title: fields.title, visibility: "owner" });
    if (fields.expiresOn) query.set("expiresOn", fields.expiresOn);
    return apiUpload<{ document: VaultFile }>(`${root(horseId)}/documents?${query}`, file, {
      "Content-Type": file.type || "application/octet-stream",
    });
  },
  filePath: (horseId: string, id: string) => `${root(horseId)}/documents/${id}/file`,
};

export function isBreedRequired(error: unknown) {
  return error instanceof ApiError && (error.code === "breed_required" || error.status === 422);
}
