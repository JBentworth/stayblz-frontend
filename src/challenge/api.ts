import { api, ApiError } from "../api";
import { challengeApiBase, challengeApiUrl, challengeUsesMock } from "./config";
import { mockHorseProfile, mockLeaderboard, mockMyBarn, mockPoolSummary } from "./mockData";
import { mockChallengeConfig, mockNominate, mockNominationCatalog, mockPayoutLedger, mockSlotScarcity } from "./mockStage3";
import {
  parseChallengeConfig,
  parseHorseProfile,
  parseLeaderboard,
  parseMyBarn,
  parseNominateResponse,
  parseNominationCatalog,
  parsePayoutLedger,
  parsePoolSummary,
  parseSlotScarcity,
} from "./parse";
import { currentQuarterId } from "./quarter";
import type {
  ChallengeConfig,
  ChallengeDivision,
  HorseChallengeProfile,
  LeaderboardResponse,
  MyBarnResponse,
  NominateRequest,
  NominateResponse,
  NominationCatalog,
  PayoutLedger,
  PoolSummary,
  SlotScarcity,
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

export async function fetchChallengeConfig(signal?: AbortSignal): Promise<ChallengeConfig> {
  if (challengeUsesMock()) return mockChallengeConfig();
  return parseChallengeConfig(await readLive("/api/challenge/config", signal));
}

export async function fetchNominationCatalog(signal?: AbortSignal): Promise<NominationCatalog> {
  if (challengeUsesMock()) return mockNominationCatalog();
  return parseNominationCatalog(await readLive("/api/challenge/nomination-catalog", signal), currentQuarterId());
}

export async function fetchMyBarn(quarter = currentQuarterId(), signal?: AbortSignal): Promise<MyBarnResponse> {
  if (challengeUsesMock()) return mockMyBarn(quarter);
  const query = new URLSearchParams({ quarter });
  return parseMyBarn(await readLive(`/api/challenge/my-barn?${query}`, signal), quarter);
}

export async function fetchHorseProfile(
  horseId: string,
  quarter = currentQuarterId(),
  signal?: AbortSignal,
  fallbackDivision?: ChallengeDivision,
): Promise<HorseChallengeProfile | null> {
  if (challengeUsesMock()) return mockHorseProfile(horseId, quarter);
  const query = new URLSearchParams({ quarter });
  return parseHorseProfile(
    await readLive(`/api/challenge/horses/${encodeURIComponent(horseId)}?${query}`, signal),
    quarter,
    fallbackDivision,
  );
}

export async function fetchSlotScarcity(signal?: AbortSignal): Promise<SlotScarcity> {
  if (challengeUsesMock()) return mockSlotScarcity();
  return parseSlotScarcity(await readLive("/api/challenge/slots", signal));
}

export async function submitNomination(body: NominateRequest, signal?: AbortSignal): Promise<NominateResponse> {
  if (challengeUsesMock()) return mockNominate(body);
  return parseNominateResponse(await writeLive("/api/challenge/nominate", body, signal));
}

export async function fetchPayoutLedger(quarter = currentQuarterId(), signal?: AbortSignal): Promise<PayoutLedger> {
  if (challengeUsesMock()) return mockPayoutLedger(quarter);
  const query = new URLSearchParams({ quarter });
  return parsePayoutLedger(await readLive(`/api/challenge/payout-ledger?${query}`, signal), quarter);
}

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (error instanceof DOMException && error.name === "AbortError");
}
