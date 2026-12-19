import { ApiError, api } from "../api";
import {
  billingHref,
  boardQuery,
  matchTracked,
  parseBoard,
  parseEntry,
  parseProfile,
  parseReports,
  parseStatus,
  parseVirtualList,
  parseWatchItem,
  parseWatchlist,
  profileBody,
  virtualAddBody,
  virtualHorseId,
  virtualStateQuery,
  type BoardPage,
  type ClaimBoard,
  type ClaimEntry,
  type ClaimStatus,
  type Filters,
  type ScoutingProfile,
  type TrackedHorse,
  type WatchItem,
} from "./parse";
import { parseWeeklyPicks, rankBoardPicks, type WeeklyPicks } from "./picks";

export function paymentRequired(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 402) return null;
  const code = String(error.code ?? error.details.code ?? "").toUpperCase();
  if (code !== "PAYMENT_METHOD_REQUIRED") return null;
  const ret = typeof error.details.returnTo === "string" ? error.details.returnTo : "";
  return billingHref(ret);
}

export function isMissingRoute(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 501);
}

function alreadyAdded(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return String(error.code ?? "").toLowerCase() === "already_added" || error.status === 409;
}

async function existingVirtualId(entry: ClaimEntry): Promise<string> {
  const query = virtualStateQuery(entry);
  if (query) {
    try {
      const body = await api.get<unknown>(`/api/my-racing/virtual/state?${query}`);
      const id = virtualHorseId(body) || (body && typeof body === "object" && "id" in body ? String((body as { id?: string }).id ?? "") : "");
      if (id) return id;
    } catch {
      /* The list below is the fallback. */
    }
  }
  try {
    const horses = parseVirtualList(await api.get<unknown>("/api/my-racing/virtual")) ?? [];
    return matchTracked(entry, horses);
  } catch {
    return "";
  }
}

export const claimApi = {
  status: async (): Promise<ClaimStatus | null> => parseStatus(await api.get<unknown>("/api/claim-game/status", { background: true })),
  consent: async (consentVersion = ""): Promise<ClaimStatus | null> =>
    parseStatus(await api.post<unknown>("/api/claim-game/consent", consentVersion ? { accepted: true, consentVersion } : { accepted: true })),
  reports: async () => {
    try {
      return parseReports(await api.get<unknown>("/api/claim-game/reports"));
    } catch (error) {
      if (isMissingRoute(error)) return [];
      throw error;
    }
  },
  patchBrief: (id: string, body: Record<string, unknown>) => api.patch<unknown>(`/api/claim-game/scout-briefs/${encodeURIComponent(id)}`, body),
  board: async (filters: Filters, reportId = "", page: BoardPage = {}): Promise<ClaimBoard | null> => {
    const query = boardQuery(filters, reportId, page);
    return parseBoard(await api.get<unknown>(query ? `/api/claim-game/board?${query}` : "/api/claim-game/board"));
  },
  /** Weekly picks. A missing picks route falls back to the top ranked board horses. */
  picks: async (limit = 20): Promise<WeeklyPicks | null> => {
    try {
      const parsed = parseWeeklyPicks(await api.get<unknown>(`/api/claim-game/picks?limit=${limit}`), parseEntry);
      if (parsed) return { ...parsed, picks: parsed.picks.slice(0, limit) };
    } catch (error) {
      if (!isMissingRoute(error)) throw error;
    }
    const board = parseBoard(await api.get<unknown>("/api/claim-game/board?limit=60&offset=0"));
    if (!board) return null;
    return {
      picks: rankBoardPicks(board, limit),
      weekStart: "",
      weekEnd: "",
      updatedAt: "",
      emptyReason: board.emptyReason,
    };
  },
  profile: async (): Promise<ScoutingProfile | null> => parseProfile(await api.get<unknown>("/api/claim-game/profile")),
  saveProfile: async (filters: Filters): Promise<ScoutingProfile | null> => parseProfile(await api.put<unknown>("/api/claim-game/profile", profileBody(filters))),
  watchlist: async (): Promise<WatchItem[] | null> => parseWatchlist(await api.get<unknown>("/api/claim-game/watchlist")),
  addWatch: async (body: Record<string, unknown>): Promise<WatchItem | null> => parseWatchItem(await api.post<unknown>("/api/claim-game/watchlist", body)),
  patchWatch: async (id: string, body: Record<string, unknown>): Promise<WatchItem | null> =>
    parseWatchItem(await api.patch<unknown>(`/api/claim-game/watchlist/${encodeURIComponent(id)}`, body)),
  removeWatch: (id: string) => api.delete<unknown>(`/api/claim-game/watchlist/${encodeURIComponent(id)}`),
  virtualList: async (): Promise<TrackedHorse[] | null> => parseVirtualList(await api.get<unknown>("/api/my-racing/virtual")),
  track: async (entry: ClaimEntry): Promise<{ id: string; alertsOn: boolean }> => {
    const body = virtualAddBody(entry);
    if (!body) throw new Error("This entry has no horse name to track.");
    let id = "";
    try {
      id = virtualHorseId(await api.post<unknown>("/api/my-racing/virtual", body));
    } catch (error) {
      if (!alreadyAdded(error)) throw error;
    }
    if (!id) id = await existingVirtualId(entry);
    if (!id) throw new Error("Virtual Stayblz did not confirm this horse.");
    let alertsOn = false;
    try {
      const res = await api.post<{ alertsOn?: boolean }>(`/api/my-racing/virtual/${encodeURIComponent(id)}/alerts`, { on: true });
      alertsOn = res.alertsOn !== false;
    } catch {
      alertsOn = false;
    }
    return { id, alertsOn };
  },
};
