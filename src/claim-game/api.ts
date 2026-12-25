import { ApiError, api, apiRaw } from "../api";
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
import { emptyWeekly, parseWeeklyPicks, rankBoardPicks, type PickWindow, type WeeklyPicks } from "./picks";
import { raceEntriesQuery, type RaceEntriesQuery } from "./raceEntryRules";
import {
  DEFAULT_SCOUT_RULES,
  normalizeScoutRules,
  rulesBody,
  rulesQuery,
  scoutRulesActive,
  type ScoutRules,
} from "./scoutRules";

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
  status: async (signal?: AbortSignal): Promise<ClaimStatus | null> =>
    parseStatus(await api.get<unknown>("/api/claim-game/status", { background: true, signal })),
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
  /** One page of the 14-day race window. Never walks days=60 across a page loop. */
  raceEntries: async (query: RaceEntriesQuery, signal?: AbortSignal): Promise<ClaimBoard | null> =>
    parseBoard(await api.get<unknown>(`/api/claim-game/board?${raceEntriesQuery(query)}`, { signal })),
  /** Weekly picks. Optional scout rules ride as query params when customized. */
  picks: async (limit = 20, rules: ScoutRules = DEFAULT_SCOUT_RULES, signal?: AbortSignal, window?: PickWindow): Promise<WeeklyPicks | null> => {
    const query = rulesQuery(rules, limit);
    const withWindow = window ? `${query}&window=${encodeURIComponent(window)}` : query;
    let parsed: WeeklyPicks | null = null;
    try {
      parsed = parseWeeklyPicks(await api.get<unknown>(`/api/claim-game/picks?${withWindow}`, { signal }), parseEntry);
    } catch (error) {
      if (signal?.aborted) throw error;
      const rejectedWindow = window && error instanceof ApiError && error.status === 400;
      if (rejectedWindow) {
        try {
          parsed = parseWeeklyPicks(await api.get<unknown>(`/api/claim-game/picks?${query}`, { signal }), parseEntry);
        } catch (retryError) {
          if (signal?.aborted) throw retryError;
          if (!isMissingRoute(retryError)) throw retryError;
        }
      } else if (!isMissingRoute(error)) {
        throw error;
      }
    }
    const hasServerMatch = Boolean(
      parsed?.picks.some((pick) => pick.matchType === "exact" || pick.matchType === "closest") || parsed?.nearMisses.length,
    );
    const needsPool = scoutRulesActive(rules) && !hasServerMatch && !(parsed?.pool.length);
    let pool = parsed?.pool ?? [];
    if (!parsed || needsPool) {
      try {
        const board = parseBoard(await api.get<unknown>("/api/claim-game/board?limit=60&offset=0", { signal }));
        if (board) {
          const ranked = rankBoardPicks(board, 60);
          pool = ranked;
          if (!parsed) {
            return emptyWeekly({
              picks: ranked.slice(0, limit),
              emptyReason: board.emptyReason,
              pool: ranked,
            });
          }
        }
      } catch (error) {
        if (signal?.aborted) throw error;
        if (!parsed) throw error;
      }
    }
    if (!parsed) return null;
    return {
      ...parsed,
      picks: parsed.picks.slice(0, limit),
      nearMisses: parsed.nearMisses.slice(0, limit),
      pool: pool.length ? pool : parsed.picks,
    };
  },
  preferences: async (): Promise<ScoutRules | null> => {
    try {
      return normalizeScoutRules(await api.get<unknown>("/api/claim-game/preferences"));
    } catch (error) {
      if (isMissingRoute(error)) return null;
      throw error;
    }
  },
  savePreferences: async (rules: ScoutRules): Promise<ScoutRules | null> => {
    try {
      return normalizeScoutRules(await api.put<unknown>("/api/claim-game/preferences", rulesBody(rules)));
    } catch (error) {
      if (isMissingRoute(error)) return null;
      throw error;
    }
  },
  trackTrainers: async (track: string) => {
    const name = track.trim();
    if (!name) return null;
    try {
      return await api.get<unknown>(`/api/claim-game/track-trainers?track=${encodeURIComponent(name)}`);
    } catch (error) {
      if (isMissingRoute(error)) return null;
      throw error;
    }
  },
  trainerCard: async (trainer: string, track: string, signal?: AbortSignal) => {
    const name = trainer.trim();
    const place = track.trim();
    if (name.length < 2 || place.length < 2) return null;
    try {
      return await api.get<unknown>(
        `/api/claim-game/trainer-card?trainer=${encodeURIComponent(name)}&track=${encodeURIComponent(place)}`,
        { signal },
      );
    } catch (error) {
      if (isMissingRoute(error)) return null;
      throw error;
    }
  },
  profile: async (): Promise<ScoutingProfile | null> => parseProfile(await api.get<unknown>("/api/claim-game/profile")),
  saveProfile: async (filters: Filters): Promise<ScoutingProfile | null> => parseProfile(await api.put<unknown>("/api/claim-game/profile", profileBody(filters))),
  watchlist: async (): Promise<WatchItem[] | null> => parseWatchlist(await api.get<unknown>("/api/claim-game/watchlist")),
  addWatch: async (body: Record<string, unknown>): Promise<WatchItem | null> => parseWatchItem(await api.post<unknown>("/api/claim-game/watchlist", body)),
  patchWatch: async (id: string, body: Record<string, unknown>): Promise<WatchItem | null> =>
    parseWatchItem(await api.patch<unknown>(`/api/claim-game/watchlist/${encodeURIComponent(id)}`, body)),
  removeWatch: async (id: string) => {
    const response = await apiRaw(`/api/claim-game/watchlist/${encodeURIComponent(id)}`, { method: "DELETE" });
    const text = await response.text();
    if (!text.trim()) return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  },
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
