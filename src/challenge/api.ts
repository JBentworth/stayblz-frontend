import { api, ApiError } from "../api";
import { challengeApiBase, challengeApiUrl, challengeUsesMock } from "./config";
import { mockBarnStanding, mockHorseProfile, mockLeaderboard, mockPoolSummary } from "./mockData";
import {
  mockNominationCatalog,
  mockNominate,
  mockPayoutLedger,
  mockWaitlist,
} from "./mockStage3";
import {
  parseHorseProfile,
  parseLeaderboard,
  parseNominateResponse,
  parseNominationCatalog,
  parsePayoutLedger,
  parsePoolSummary,
  parseWaitlistResponse,
} from "./parse";
import { currentQuarterId } from "./quarter";
import type {
  ChallengeDivision,
  HorseChallengeProfile,
  LeaderboardResponse,
  MyBarnStanding,
  NominateRequest,
  NominateResponse,
  NominationCatalog,
  PayoutLedger,
  PoolSummary,
  WaitlistRequest,
  WaitlistResponse,
} from "./types";

async function readLive(path: string, signal?: AbortSignal): Promise<unknown> {
  const base = challengeApiBase();
  if (!base) return api.get<unknown>(path, { signal, cache: "no-store" });
  const response = await fetch(challengeApiUrl(path), {
    credentials: "include",
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new ApiError(response.status, "The challenge board could not be loaded.");
  }
  return response.json() as Promise<unknown>;
}

async function writeLive(path: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
  const base = challengeApiBase();
  if (!base) return api.post<unknown>(path, body, { signal });
  const response = await fetch(challengeApiUrl(path), {
    method: "POST",
    credentials: "include",
    signal,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiError(response.status, String(payload.error ?? "The challenge request could not be completed."), String(payload.code ?? ""));
  }
  return payload;
}

export async function fetchPoolSummary(signal?: AbortSignal, quarter = currentQuarterId()): Promise<PoolSummary> {
  if (challengeUsesMock()) return mockPoolSummary();
  const query = new URLSearchParams({ quarter });
  return parsePoolSummary(await readLive(`/api/challenge/pool-summary?${query}`, signal));
}

export async function fetchLeaderboard(
  division: ChallengeDivision,
  quarter = currentQuarterId(),
  signal?: AbortSignal,
): Promise<LeaderboardResponse> {
  if (challengeUsesMock()) return mockLeaderboard(division, quarter);
  const query = new URLSearchParams({ quarter, division });
  return parseLeaderboard(await readLive(`/api/challenge/leaderboard?${query}`, signal), division, quarter);
}

export async function fetchBarnStanding(signal?: AbortSignal): Promise<MyBarnStanding | null> {
  if (challengeUsesMock()) return mockBarnStanding();
  void signal;
  // Backend PR #300 does not send a barn standing. Live mode leaves the pill off.
  return null;
}

export async function fetchHorseProfile(
  horseId: string,
  quarter = currentQuarterId(),
  signal?: AbortSignal,
): Promise<HorseChallengeProfile | null> {
  if (challengeUsesMock()) return mockHorseProfile(horseId, quarter);
  const query = new URLSearchParams({ quarter });
  try {
    return parseHorseProfile(await readLive(`/api/challenge/horses/${encodeURIComponent(horseId)}?${query}`, signal), quarter);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 501)) return null;
    throw error;
  }
}

export async function fetchNominationCatalog(signal?: AbortSignal): Promise<NominationCatalog> {
  if (challengeUsesMock()) return mockNominationCatalog();
  try {
    return parseNominationCatalog(await readLive("/api/challenge/nomination-catalog", signal));
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 501)) {
      const pool = await fetchPoolSummary(signal);
      return {
        fees: parseNominationCatalog({}).fees,
        slots: [],
        horses: [],
        activeStallionSlots: pool.activeStallionSlots,
        maxStallionSlots: pool.maxStallionSlots,
      };
    }
    throw error;
  }
}

export async function submitNomination(body: NominateRequest, signal?: AbortSignal): Promise<NominateResponse> {
  if (challengeUsesMock()) return mockNominate(body);
  return parseNominateResponse(await writeLive("/api/challenge/nominate", body, signal));
}

export async function joinWaitlist(body: WaitlistRequest, signal?: AbortSignal): Promise<WaitlistResponse> {
  if (challengeUsesMock()) return mockWaitlist(body);
  return parseWaitlistResponse(await writeLive("/api/challenge/waitlist", body, signal));
}

export async function fetchPayoutLedger(quarter = currentQuarterId(), signal?: AbortSignal): Promise<PayoutLedger> {
  if (challengeUsesMock()) return mockPayoutLedger(quarter);
  const query = new URLSearchParams({ quarter });
  return parsePayoutLedger(await readLive(`/api/challenge/payouts?${query}`, signal), quarter);
}

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (error instanceof DOMException && error.name === "AbortError");
}
