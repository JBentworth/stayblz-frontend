import { api, ApiError } from "../api";
import { challengeApiBase, challengeApiUrl, challengeUsesMock } from "./config";
import { mockHorseProfile, mockLeaderboard, mockMyBarn, mockPoolSummary, mockYearPoolSummary } from "./mockData";
import { mockChallengeConfig, mockNominate, mockNominationCatalog, mockPayoutLedger, mockSlotScarcity } from "./mockStage3";
import { mockAdminVerifications, mockMyVerifications, mockReviewVerification, mockSubmitVerification } from "./mockVerification";
import { aggregateHorseBoards } from "./standings";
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
  parseVerificationList,
  parseVerificationResult,
} from "./parse";
import { currentQuarterId, quarterNumber, quartersInYear, yearFromQuarter } from "./quarter";
import type {
  ChallengeConfig,
  ChallengeDivision,
  HorseChallengeProfile,
  LeaderboardHorse,
  LeaderboardResponse,
  MyBarnResponse,
  NominateRequest,
  NominateResponse,
  NominationCatalog,
  OwnershipVerification,
  PayoutLedger,
  PoolSummary,
  SlotScarcity,
  VerificationList,
  VerificationReviewRequest,
  VerificationSubmitRequest,
  YearPoolSummary,
} from "./types";
import { CHALLENGE_DIVISIONS, YTD_PERIOD, isYtdPeriod } from "./types";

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
  const resolved = isYtdPeriod(quarter) ? currentQuarterId() : quarter;
  if (challengeUsesMock()) return mockPoolSummary(new Date(), resolved);
  const query = new URLSearchParams({ quarter: resolved });
  return parsePoolSummary(await readLive(`/api/challenge/pool-summary?${query}`, signal));
}

export async function fetchLeaderboard(
  division: ChallengeDivision,
  quarter = currentQuarterId(),
  signal?: AbortSignal,
): Promise<LeaderboardResponse> {
  if (challengeUsesMock()) return mockLeaderboard(division, quarter);
  if (isYtdPeriod(quarter)) {
    const boards = await fetchYearDivisionBoards(division, signal);
    const horses = aggregateHorseBoards(boards.map((board) => board.horses));
    return {
      quarter: YTD_PERIOD,
      division,
      bonusPool: boards.reduce((sum, board) => sum + board.bonusPool, 0),
      horses,
    };
  }
  const query = new URLSearchParams({ quarter, division });
  return parseLeaderboard(await readLive(`/api/challenge/leaderboard?${query}`, signal), division, quarter);
}

async function fetchQuarterBoard(
  division: ChallengeDivision,
  quarter: string,
  signal?: AbortSignal,
): Promise<LeaderboardResponse | null> {
  try {
    const query = new URLSearchParams({ quarter, division });
    return parseLeaderboard(await readLive(`/api/challenge/leaderboard?${query}`, signal), division, quarter);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return null;
  }
}

async function fetchYearDivisionBoards(division: ChallengeDivision, signal?: AbortSignal): Promise<LeaderboardResponse[]> {
  const current = currentQuarterId();
  const quarters = quartersInYear(yearFromQuarter(current), quarterNumber(current));
  const boards: LeaderboardResponse[] = [];
  for (const quarter of quarters) {
    if (quarter === current) {
      boards.push(await fetchLeaderboard(division, quarter, signal));
      continue;
    }
    const board = await fetchQuarterBoard(division, quarter, signal);
    if (board) boards.push(board);
  }
  return boards;
}

async function fetchQuarterPool(quarter: string, signal?: AbortSignal): Promise<PoolSummary | null> {
  try {
    return await fetchPoolSummary(signal, quarter);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return null;
  }
}

export async function fetchYearPoolSummary(signal?: AbortSignal, period = YTD_PERIOD): Promise<YearPoolSummary> {
  if (challengeUsesMock()) return mockYearPoolSummary(new Date(), period);
  const currentQuarter = currentQuarterId();
  const year = yearFromQuarter(currentQuarter);
  const quarters = quartersInYear(year, quarterNumber(currentQuarter));
  const current = await fetchPoolSummary(signal, currentQuarter);
  const pools: PoolSummary[] = [];
  for (const quarter of quarters) {
    if (quarter === currentQuarter) {
      pools.push(current);
      continue;
    }
    const pool = await fetchQuarterPool(quarter, signal);
    if (pool) pools.push(pool);
  }
  let config = {
    ownerPayoutPct: 80,
    breederPayoutPct: 10,
    stallionPayoutPct: 10,
    trainerPayoutPct: 0,
    jockeyPayoutPct: 0,
  };
  try {
    const liveConfig = await fetchChallengeConfig(signal);
    config = {
      ownerPayoutPct: liveConfig.ownerPayoutPct,
      breederPayoutPct: liveConfig.breederPayoutPct,
      stallionPayoutPct: liveConfig.stallionPayoutPct,
      trainerPayoutPct: liveConfig.trainerPayoutPct,
      jockeyPayoutPct: liveConfig.jockeyPayoutPct,
    };
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }
  let paidBack = 0;
  let projectedBack = 0;
  try {
    const ledger = await fetchPayoutLedger(currentQuarter, signal);
    projectedBack = ledger.horses.reduce((sum, horse) => sum + horse.projectedAmount, 0);
    paidBack = ledger.horses.reduce((sum, horse) => sum + horse.disbursedAmount, 0);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    projectedBack = current.bonusPool;
  }
  const closedBonus = pools.filter((pool) => pool.quarter !== currentQuarter).reduce((sum, pool) => sum + pool.bonusPool, 0);
  const ytdBonusPool = pools.reduce((sum, pool) => sum + pool.bonusPool, 0);
  let activeNominatedHorses = 0;
  try {
    const ids = new Set<string>();
    for (const division of CHALLENGE_DIVISIONS) {
      const board = await fetchLeaderboard(division, currentQuarter, signal);
      for (const horse of board.horses) ids.add(horse.horseId);
    }
    activeNominatedHorses = ids.size;
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }
  return {
    year,
    period: isYtdPeriod(period) ? YTD_PERIOD : period,
    ytdGrossInflows: pools.reduce((sum, pool) => sum + pool.grossInflows, 0),
    ytdBonusPool,
    ytdPaidBack: paidBack + closedBonus,
    ytdProjectedBack: projectedBack || current.bonusPool,
    currentQuarter,
    currentQuarterBonusPool: current.bonusPool,
    currentQuarterGrossInflows: current.grossInflows,
    currentQuarterAdminReserve: current.adminReserve,
    activeNominatedHorses,
    activeStallionSlots: current.activeStallionSlots,
    maxStallionSlots: current.maxStallionSlots,
    daysRemaining: current.daysRemaining,
    quarterStartsOn: current.quarterStartsOn,
    quarterEndsOn: current.quarterEndsOn,
    ...config,
    quartersIncluded: isYtdPeriod(period) ? pools.map((pool) => pool.quarter) : [period],
    pursePoolSplit: current.pursePoolSplit,
    adminReserveSplit: current.adminReserveSplit,
  };
}

export async function fetchPeriodBoards(period: string, signal?: AbortSignal): Promise<LeaderboardResponse[]> {
  return Promise.all(CHALLENGE_DIVISIONS.map((division) => fetchLeaderboard(division, period, signal)));
}

export function flattenBoards(boards: LeaderboardResponse[]): LeaderboardHorse[] {
  return boards.flatMap((board) => board.horses);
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
  if (isYtdPeriod(quarter)) {
    return fetchHorseProfile(horseId, currentQuarterId(), signal, fallbackDivision);
  }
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

export async function fetchMyVerifications(signal?: AbortSignal): Promise<VerificationList> {
  if (challengeUsesMock()) return mockMyVerifications();
  return parseVerificationList(await readLive("/api/challenge/verifications/mine", signal));
}

export async function submitOwnershipVerification(
  body: VerificationSubmitRequest,
  signal?: AbortSignal,
): Promise<OwnershipVerification> {
  const payload = challengeUsesMock() ? mockSubmitVerification(body) : await writeLive("/api/challenge/verifications", body, signal);
  const verification = parseVerificationResult(payload);
  if (!verification) throw new Error("The ownership verification could not be saved.");
  return verification;
}

export async function fetchAdminVerifications(status = "pending_verification", signal?: AbortSignal): Promise<VerificationList> {
  if (challengeUsesMock()) return mockAdminVerifications(status);
  const query = new URLSearchParams({ status });
  return parseVerificationList(await readLive(`/api/challenge/admin/verifications?${query}`, signal));
}

export async function reviewOwnershipVerification(
  id: string,
  body: VerificationReviewRequest,
  signal?: AbortSignal,
): Promise<OwnershipVerification> {
  const payload = challengeUsesMock()
    ? mockReviewVerification(id, body)
    : await writeLive(`/api/challenge/admin/verifications/${encodeURIComponent(id)}/review`, body, signal);
  const verification = parseVerificationResult(payload);
  if (!verification) throw new Error("The verification review could not be saved.");
  return verification;
}

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (error instanceof DOMException && error.name === "AbortError");
}
