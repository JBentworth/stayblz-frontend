import { API_BASE, api } from "../../api";
import type { MediaApi } from "../marketplace/media";
import type {
  BreedingRequest,
  ClaimInput,
  FarmContact,
  FarmPage,
  ImportSummary,
  MareDraft,
  Match,
  MatingReport,
  MyStallion,
  Pedigree,
  RacingHorse,
  SavedMare,
  SearchResult,
  StallionCard,
  StallionClaim,
  StallionProfile,
} from "./types";

/** Same-origin paths (the site proxies /api). Public reads need no sign-in; the rest do. */
const PUBLIC = "/api/public/stallions";
const MINE = "/api/stallions";

/**
 * Uploads go to the signed-in API; files on pages are read from the public one (published = public). File links
 * (img/video src) carry API_BASE: empty in production (same-origin /api), the API host in local development.
 */
const FILES = `${API_BASE}${PUBLIC}`;
export const STALLION_MEDIA: MediaApi = { uploads: MINE, media: FILES };
export const stallionMediaUrl = (id: string) => `${FILES}/media/${id}`;
export const stallionPicture = (m: { id: string; kind: "photo" | "video"; poster?: boolean } | null | undefined) =>
  !m ? null : m.kind === "photo" ? `${FILES}/media/${m.id}` : m.poster ? `${FILES}/media/${m.id}/poster` : null;

/** The form as the API reads it. */
export interface StallionInput {
  name: string;
  breed: string;
  registry: string;
  registration: string;
  foaled: number | null;
  country: string;
  color: string;
  heightIn: number | null;
  farm: string;
  location: string;
  region: string;
  seasonYear: number;
  fee: number | null;
  feeCurrency: string;
  feeTerms: string;
  feeNote: string;
  bookingFee: number | null;
  availability: string;
  methods: string[];
  shippingNote: string;
  firstSeason: number | null;
  programs: string;
  pedigree: Pedigree;
  raceRecord: { starts?: number | null; wins?: number | null; places?: number | null; shows?: number | null; earnings?: number | null; currency?: string };
  highlights: string[];
  genetics: Record<string, number>;
  fertilityRate: number | null;
  fertilityNote: string;
  description: string;
  racingHorseId: string | null;
  inquiriesOpen: boolean;
  confirm?: boolean;
  /** Admin unclaimed listing: these facts come from public farm information. */
  attestPublic?: boolean;
  farmPhone?: string;
  farmEmail?: string;
  farmWebsite?: string;
  source?: string;
  sourceUrl?: string;
  mediaIds: string[];
  documentIds: string[];
  publish?: boolean;
}

export interface BreedingRequestResult {
  conversationId: string | null;
  requestId: string;
  held?: boolean;
  notice?: string;
  farm?: FarmContact | null;
}

export const stallionsApi = {
  search: (query: string, signal?: AbortSignal) => api.get<SearchResult>(`${PUBLIC}${query ? `?${query}` : ""}`, { signal }),
  profile: (id: string, opts: { view?: boolean; signal?: AbortSignal } = {}) =>
    api.get<{ stallion: StallionProfile }>(`${PUBLIC}/${id}${opts.view ? "?view=1" : ""}`, { signal: opts.signal }).then((d) => {
      if (!d?.stallion) throw new Error("This stallion isn't available.");
      return d.stallion;
    }),
  compare: (ids: string[], signal?: AbortSignal) =>
    api.get<{ stallions: StallionProfile[] }>(`${PUBLIC}/compare?ids=${ids.map(encodeURIComponent).join(",")}`, { signal }).then((d) => d.stallions ?? []),
  lookup: (q: string, sex: "female" | "male" | "" = "", signal?: AbortSignal) =>
    api.get<{ horses: RacingHorse[] }>(`${PUBLIC}/lookup?q=${encodeURIComponent(q)}${sex ? `&sex=${sex}` : ""}`, { signal }).then((d) => d.horses ?? []),
  fillPedigree: (body: { name?: string; pedigree: Pedigree; depth: 3 | 4 }) =>
    api.post<{ pedigree: Pedigree; filled: string[]; sources: string[] }>(`${PUBLIC}/pedigree-fill`, body),
  mating: (id: string, mare: { mareId: string } | { mare: MareDraft }) =>
    api.post<{ report: MatingReport }>(`${PUBLIC}/${id}/mating`, mare).then((d) => d.report),
  matches: (body: ({ mareId: string } | { mare: MareDraft }) & { sort?: string; sameBreed?: boolean }) =>
    api.post<{ mare: { name: string; breed: string; sire: string; dam: string }; matches: Match[]; total: number }>(`${PUBLIC}/matches`, body),

  mine: () => api.get<{ stallions: MyStallion[]; access: { allowed: boolean; plan?: string }; writer: boolean }>(`${MINE}/mine`),
  create: (body: StallionInput) => api.post<{ stallion: StallionProfile }>(MINE, body).then((d) => d.stallion),
  /** Admin: a listing with no personal owner. `attestPublic` replaces the ownership checkbox. */
  createUnclaimed: (body: StallionInput) => api.post<{ stallion: StallionProfile }>(`${MINE}/unclaimed`, body).then((d) => d.stallion),
  update: (id: string, body: StallionInput) => api.patch<{ stallion: StallionProfile }>(`${MINE}/${id}`, body).then((d) => d.stallion),
  publish: (id: string, publish: boolean) => api.post<{ stallion: StallionProfile }>(`${MINE}/${id}/publish`, { publish }).then((d) => d.stallion),
  remove: (id: string) => api.post(`${MINE}/${id}/remove`, {}),
  moderate: (id: string, hidden: boolean, reason: string) =>
    api.post<{ stallion: StallionProfile }>(`${MINE}/${id}/moderate`, { hidden, reason }).then((d) => d.stallion),
  save: (id: string, on: boolean) => api.post<{ saved: boolean; saves: number }>(`${MINE}/${id}/save`, { on }),
  request: (id: string, body: { message: string; clientId: string; seasonYear: number | null; method: string; mare: Record<string, unknown> }) =>
    api.post<BreedingRequestResult>(`${MINE}/${id}/request`, body),
  /** Claim the farm this horse stands at, or only this horse when `scope` is `"stallion"`. */
  claimStallion: (id: string, body: ClaimInput) => api.post<{ claim: StallionClaim }>(`${MINE}/${id}/claim`, body).then((d) => d.claim),
  claimFarm: (id: string, body: ClaimInput) => api.post<{ claim: StallionClaim }>(`${MINE}/farms/${id}/claim`, body).then((d) => d.claim),
  myClaims: () => api.get<{ claims: StallionClaim[] }>(`${MINE}/claims/mine`).then((d) => d.claims ?? []),
  withdrawClaim: (id: string) => api.post<{ ok: boolean }>(`${MINE}/claims/${id}/withdraw`, {}),
  farm: (id: string, page = 0, signal?: AbortSignal) =>
    api.get<{ farm: FarmPage }>(`${PUBLIC}/farms/${id}?page=${page}`, { signal }).then((d) => d.farm),
  updateFarm: (id: string, body: { phone?: string; email?: string; website?: string; location?: string; name?: string }) =>
    api.patch<{ farm: FarmPage }>(`${MINE}/farms/${id}`, body).then((d) => d.farm),
  /** Draft and hidden unclaimed listings, 50 a page. */
  unclaimed: (query: { q?: string; page?: number }, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.page) params.set("page", String(query.page));
    const qs = params.toString();
    return api.get<{ stallions: StallionCard[]; total: number; page: number; more: boolean }>(`${MINE}/unclaimed${qs ? `?${qs}` : ""}`, { signal });
  },
  claims: (status = "pending", signal?: AbortSignal) =>
    api.get<{ status: string; claims: StallionClaim[] }>(`${MINE}/claims?status=${encodeURIComponent(status)}`, { signal }),
  decideClaim: (id: string, body: { decision: "approve" | "reject"; note: string }) =>
    api.post<{ claim: StallionClaim; stallionCount: number; requestCount: number }>(`${MINE}/claims/${id}/decide`, body),
  /** Roster import. May run longer than a normal request; the body is JSON, not a file upload. */
  importRoster: (body: {
    attestPublic: true;
    source: string;
    sourceUrl: string;
    csv?: string;
    rows?: unknown[];
    rehostPhotos: boolean;
    overrideStoredPhotos: boolean;
  }) => api.post<ImportSummary>(`${MINE}/import`, body, { timeoutMs: 180_000 }),
  requests: (side: "received" | "sent") => api.get<{ requests: BreedingRequest[] }>(`${MINE}/requests?side=${side}`).then((d) => d.requests ?? []),
  updateRequest: (id: string, change: { status?: string; ownerNote?: string }) =>
    api.patch<{ request: { id: string; status: BreedingRequest["status"]; ownerNote: string } }>(`${MINE}/requests/${id}`, change).then((d) => d.request),
  mares: () => api.get<{ mares: SavedMare[] }>(`${MINE}/mares`).then((d) => d.mares ?? []),
  addMare: (m: MareDraft & { color?: string; notes?: string }) => api.post<{ mare: SavedMare }>(`${MINE}/mares`, m).then((d) => d.mare),
  updateMare: (id: string, m: MareDraft & { color?: string; notes?: string }) =>
    api.patch<{ mare: SavedMare }>(`${MINE}/mares/${id}`, m).then((d) => d.mare),
  removeMare: (id: string) => api.post(`${MINE}/mares/${id}/remove`, {}),
  writeDescription: (form: Partial<StallionInput>) => api.post<{ description: string }>(`${MINE}/write-description`, form).then((d) => d.description),
};

/* ---------- Compare tray (kept in this browser, one list per breed) ---------- */
const COMPARE_KEY = "stayblz.stallions.compare";
export const COMPARE_MAX = 3;
const compareKey = (scope: string) => (scope ? `${COMPARE_KEY}.${scope}` : COMPARE_KEY);
export function readCompare(scope = ""): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(compareKey(scope)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, COMPARE_MAX) : [];
  } catch {
    return [];
  }
}
export function writeCompare(ids: string[], scope = "") {
  try {
    localStorage.setItem(compareKey(scope), JSON.stringify(ids.slice(0, COMPARE_MAX)));
  } catch {
    /* storage blocked: the tray still works for this page */
  }
  window.dispatchEvent(new Event("stallions-compare"));
}
