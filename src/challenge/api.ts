import { api, ApiError } from "../api";
import { challengeApiBase, challengeApiUrl, challengeUsesMock } from "./config";
import { mockHorseProfile, mockLeaderboard, mockPoolSummary } from "./mockData";
import { parseHorseProfile, parseLeaderboard, parsePoolSummary } from "./parse";
import { currentQuarterId } from "./quarter";
import type { ChallengeDivision, HorseChallengeProfile, LeaderboardResponse, PoolSummary } from "./types";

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

export async function fetchPoolSummary(signal?: AbortSignal): Promise<PoolSummary> {
  if (challengeUsesMock()) return mockPoolSummary();
  return parsePoolSummary(await readLive("/api/challenge/pool-summary", signal));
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

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (error instanceof DOMException && error.name === "AbortError");
}
