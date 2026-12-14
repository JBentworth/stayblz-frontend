import { ApiError, api, apiRaw, apiUpload } from "../../api";
import type { FilingMethod, FilingStatus, PrefillValues, RegistryFee, RegistryFiling, SubmissionChannel } from "../../registry/documentCenterApi";

export type BreedingMethod = string;

export type BreedingMare = {
  name: string;
  registrationNumber: string;
  ownerOfRecord: string;
  method: string;
  confirmed?: boolean;
  datesConfirmed?: boolean;
  coverStart: string | null;
  coverEnd: string | null;
  inquiryId?: string | null;
  catalog?: boolean;
  sire?: string;
  dam?: string;
  foaled?: number | null;
};

export type BreedingCandidate = {
  inquiryId: string;
  name: string;
  registrationNumber: string;
  ownerOfRecord: string;
  method: string;
  coverStart: string | null;
  coverEnd: string | null;
  included: boolean;
};

export type BreedingView = {
  access: "owner" | "agent";
  stallion: { id: string; name: string; breed: string };
  seasonYear: number;
  registry: "AQHA" | "JC" | string;
  documentKey: string;
  form: string;
  deadline: string;
  deadlineSource: string;
  onlineUrl: string | null;
  fillable: boolean;
  breedingMethods: BreedingMethod[];
  fees: RegistryFee[];
  feeNote: string | null;
  submission: {
    methods: SubmissionChannel[];
    steps?: string[];
    mailAddress?: string | null;
    email?: string | null;
  } | null;
  candidates: BreedingCandidate[];
  report: {
    id: string;
    status: FilingStatus;
    method?: FilingMethod | null;
    submittedOn?: string | null;
    trackingNumber?: string | null;
    mares: BreedingMare[];
  } | null;
};

export type MareDraft = {
  key: string;
  inquiryId: string | null;
  name: string;
  registrationNumber: string;
  ownerOfRecord: string;
  method: string;
  confirmed: boolean;
  datesConfirmed: boolean;
  coverStart: string;
  coverEnd: string;
  fromStayblz: boolean;
  catalog?: boolean;
  sire?: string;
  dam?: string;
  foaled?: number | null;
};

const root = (id: string) => `/api/stallions/${id}/breeding-reports`;

export const breedingReportApi = {
  load: (id: string, season: number, signal?: AbortSignal) =>
    api.get<BreedingView>(`${root(id)}?season=${season}`, { signal }),
  exists: (id: string, season: number, signal?: AbortSignal) =>
    api.get<{ exists: boolean }>(`/api/public/stallions/${id}/breeding-report?season=${season}`, { signal }),
  save: (id: string, seasonYear: number, mares: MareDraft[]) =>
    api.post<{ report: { id: string; seasonYear: number; status: FilingStatus; mares: BreedingMare[] } }>(root(id), {
      seasonYear,
      mares: mares
        .filter((mare) => mare.name.trim())
        .map((mare) => ({
          name: mare.name.trim(),
          registrationNumber: mare.registrationNumber.trim(),
          ownerOfRecord: mare.ownerOfRecord.trim(),
          method: mare.method,
          confirmed: mare.confirmed,
          datesConfirmed: mare.datesConfirmed && !!mare.coverStart && !!mare.coverEnd,
          coverStart: mare.coverStart || null,
          coverEnd: mare.coverEnd || null,
          inquiryId: mare.inquiryId,
        })),
    }),
  prefill: (id: string, seasonYear: number) =>
    apiRaw(`${root(id)}/prefill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seasonYear }),
    }),
  setStatus: (id: string, body: { seasonYear: number; status: FilingStatus; method?: FilingMethod; submittedOn?: string; trackingNumber?: string }) =>
    api.post<{ filing: RegistryFiling }>(`${root(id)}/status`, body),
  requestAgent: (id: string, file: File) =>
    apiUpload<{ agent: { id: string; status: string } }>(`/api/stallions/${id}/breeding-agents`, file, {
      "Content-Type": file.type || "application/octet-stream",
    }),
  listAgents: (status = "pending", signal?: AbortSignal) =>
    api.get<unknown>(`/api/admin/breeding-report-agents?status=${encodeURIComponent(status)}`, { signal }).then(readAgentList),
  decideAgent: (agentId: string, decision: "approve" | "revoke") =>
    api.post<{ agent: { id: string; status: string } }>(`/api/stallions/breeding-agents/${agentId}`, { decision }),
};

export type AgentParty = { id: string; name: string };

export type AgentRequest = {
  id: string;
  status: string;
  requestedAt: string;
  requester: AgentParty;
  stallion: AgentParty | null;
  farm: AgentParty | null;
  proofUrl: string | null;
};

function textOf(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function partyOf(value: unknown): AgentParty | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = textOf(row.id);
  const name = textOf(row.name);
  if (!id && !name) return null;
  return { id, name };
}

/** GET /api/admin/breeding-report-agents returns { agents: [{ id, status, requestedAt, requester, stallion, farm, proofUrl }] }. */
export function readAgentList(body: unknown): AgentRequest[] {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const rows = Array.isArray(raw.agents) ? raw.agents : [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const id = textOf(item.id);
    if (!id) return [];
    const requester = partyOf(item.requester) ?? { id: "", name: "Stayblz member" };
    return [{
      id,
      status: textOf(item.status) || "pending",
      requestedAt: textOf(item.requestedAt),
      requester,
      stallion: partyOf(item.stallion),
      farm: partyOf(item.farm),
      proofUrl: textOf(item.proofUrl) || null,
    }];
  });
}

export function isDenied(error: unknown) {
  return error instanceof ApiError && error.status === 403;
}

export function isHidden(error: unknown) {
  return error instanceof ApiError && (error.status === 404 || error.code === "route_not_found");
}

export function draftsFrom(view: BreedingView): MareDraft[] {
  const saved = view.report?.mares ?? [];
  const used = new Set<string>();
  const allowed = (method: string) => (view.breedingMethods.includes(method) ? method : view.breedingMethods[0] || "live_cover");
  const candidates = (view.candidates ?? []).map((candidate) => {
    const match = saved.find(
      (mare) => (candidate.inquiryId && mare.inquiryId === candidate.inquiryId) || mare.name.trim().toLowerCase() === candidate.name.trim().toLowerCase(),
    );
    if (match) used.add(match.name.trim().toLowerCase());
    return {
      key: candidate.inquiryId || candidate.name,
      inquiryId: candidate.inquiryId,
      name: match?.name || candidate.name,
      registrationNumber: match?.registrationNumber || candidate.registrationNumber || "",
      ownerOfRecord: match?.ownerOfRecord || candidate.ownerOfRecord || "",
      method: allowed(match?.method || candidate.method || ""),
      confirmed: !!match,
      datesConfirmed: !!(match?.coverStart && match?.coverEnd),
      coverStart: match?.coverStart || "",
      coverEnd: match?.coverEnd || "",
      fromStayblz: true,
      catalog: match?.catalog,
      sire: match?.sire,
      dam: match?.dam,
      foaled: match?.foaled,
    };
  });
  const extras = saved
    .filter((mare) => !used.has(mare.name.trim().toLowerCase()))
    .map((mare, index) => ({
      key: `saved-${index}-${mare.name}`,
      inquiryId: mare.inquiryId ?? null,
      name: mare.name,
      registrationNumber: mare.registrationNumber || "",
      ownerOfRecord: mare.ownerOfRecord || "",
      method: allowed(mare.method),
      confirmed: true,
      datesConfirmed: !!(mare.coverStart && mare.coverEnd),
      coverStart: mare.coverStart || "",
      coverEnd: mare.coverEnd || "",
      fromStayblz: false,
      catalog: mare.catalog,
      sire: mare.sire,
      dam: mare.dam,
      foaled: mare.foaled,
    }));
  return [...candidates, ...extras];
}

export async function readPrefill(response: Response): Promise<{ pdf: Blob | null; values: PrefillValues | null }> {
  const type = response.headers.get("content-type") || "";
  if (type.includes("pdf")) return { pdf: await response.blob(), values: null };
  const body = (await response.json()) as PrefillValues & { onlineUrl?: string | null };
  if (body.mode !== "values") return { pdf: null, values: null };
  return { pdf: null, values: { ...body, officialUrl: body.officialUrl || body.onlineUrl || null } };
}
