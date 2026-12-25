import { api, ApiError, friendly } from "../api";
import { DATA_TIMEOUT_MS } from "../components/load/useTimedLoad";
import { challengeApiBase, challengeApiUrl, challengeUsesMock } from "./config";
import { mockHorseProfile, mockLeaderboard, mockMyBarn, mockPoolSummary, mockYearPoolSummary } from "./mockData";
import { mockChallengeConfig, mockNominate, mockNominationCatalog, mockPayoutLedger, mockSlotScarcity } from "./mockStage3";
import {
  mockActivityFeed,
  mockMySlots,
  mockPatchAdminConfig,
  mockPricingQuote,
  mockSwapStallion,
  mockTransferSlot,
} from "./mockWave";
import { mockMySignatures, mockSubmitSignature } from "./mockSignatures";
import { mockAdminVerifications, mockMyVerifications, mockReviewVerification, mockSubmitVerification } from "./mockVerification";
import { mockAdminW9, mockMyW9, mockReviewW9, mockSubmitW9 } from "./mockW9";
import { mockPoolShouldFail, mockPoolShouldHang } from "./mockSeason";
import {
  parseActivityFeed,
  parseChallengeConfig,
  parseChallengeSignatureList,
  parseChallengeSignatureResult,
  parseChallengeW9List,
  parseChallengeW9Me,
  parseChallengeW9Result,
  parseHorseProfile,
  parseLeaderboard,
  parseMyBarn,
  parseMyStallionSlot,
  parseMyStallionSlots,
  parseNominateResponse,
  parseNominationCatalog,
  parsePayoutLedger,
  parsePoolSummary,
  parsePricingQuote,
  parseSlotScarcity,
  parseVerificationList,
  parseVerificationResult,
  parseYearPoolSummary,
} from "./parse";
import { challengeHorseProfilePath, challengeLeaderboardPath, challengePoolSummaryPath } from "./query";
import { currentQuarterId, isQuarterId, resolveActiveQuarter, yearFromQuarter } from "./quarter";
import type {
  AdminFeeConfigPatch,
  ChallengeActivityFeed,
  ChallengeBreedFilter,
  ChallengeConfig,
  ChallengeDivision,
  ChallengeSignature,
  ChallengeSignatureList,
  ChallengeSignatureSubmitRequest,
  ChallengeW9,
  ChallengeW9List,
  HorseChallengeProfile,
  LeaderboardHorse,
  LeaderboardResponse,
  MyBarnResponse,
  MyStallionSlot,
  MyStallionSlotList,
  NominateRequest,
  NominateResponse,
  NominationCatalog,
  OwnershipVerification,
  PayoutLedger,
  PoolSummary,
  PricingQuote,
  SlotScarcity,
  SlotSwapRequest,
  SlotTransferRequest,
  VerificationList,
  VerificationReviewRequest,
  VerificationSubmitRequest,
  W9ReviewRequest,
  W9SubmitRequest,
  YearPoolSummary,
} from "./types";
import { DEFAULT_MARES_BRED } from "./wavePricing";
import { CHALLENGE_DIVISIONS, YTD_PERIOD, isYtdPeriod } from "./types";

function waitUntilAborted(signal?: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    const abort = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}

async function mockPoolGate(signal?: AbortSignal): Promise<void> {
  if (mockPoolShouldFail()) throw new Error("The bonus pool could not be loaded.");
  if (mockPoolShouldHang()) await waitUntilAborted(signal);
}

function challengeReadSignal(signal?: AbortSignal): { signal: AbortSignal; timedOut: () => boolean; clear: () => void } {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, DATA_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", onAbort, { once: true });
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    clear: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

async function readLive(path: string, signal?: AbortSignal): Promise<unknown> {
  const limit = challengeReadSignal(signal);
  try {
    const base = challengeApiBase();
    if (!base) return await api.get<unknown>(path, { signal: limit.signal, cache: "no-store", timeoutMs: DATA_TIMEOUT_MS });
    const response = await fetch(challengeApiUrl(path), {
      credentials: "include",
      signal: limit.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new ApiError(response.status, "The challenge board could not be loaded.");
    }
    return (await response.json()) as unknown;
  } catch (error) {
    if (limit.timedOut()) throw new ApiError(0, friendly.timeout, "timeout");
    throw error;
  } finally {
    limit.clear();
  }
}

async function writeLive(path: string, body: unknown, signal?: AbortSignal, method: "POST" | "PATCH" = "POST"): Promise<unknown> {
  const base = challengeApiBase();
  if (!base) {
    return method === "PATCH" ? api.patch<unknown>(path, body) : api.post<unknown>(path, body, { signal });
  }
  const response = await fetch(challengeApiUrl(path), {
    method,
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

export async function fetchActiveQuarter(signal?: AbortSignal): Promise<string> {
  if (challengeUsesMock()) {
    const config = await fetchChallengeConfig(signal);
    return resolveActiveQuarter(config.activeQuarter);
  }
  try {
    const config = await fetchChallengeConfig(signal);
    if (isQuarterId(config.activeQuarter)) return config.activeQuarter;
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }
  try {
    const pool = parsePoolSummary(await readLive(challengePoolSummaryPath(YTD_PERIOD), signal));
    return resolveActiveQuarter(pool.currentQuarter, pool.quarter);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }
  return currentQuarterId();
}

export async function fetchPoolSummary(signal?: AbortSignal, quarter?: string, breed?: ChallengeBreedFilter): Promise<PoolSummary> {
  const requested = quarter ?? (await fetchActiveQuarter(signal));
  const resolved = isYtdPeriod(requested) ? await fetchActiveQuarter(signal) : requested;
  if (challengeUsesMock()) {
    await mockPoolGate(signal);
    return mockPoolSummary(new Date(), resolved);
  }
  return parsePoolSummary(await readLive(challengePoolSummaryPath(resolved, undefined, breed), signal));
}

export async function fetchLeaderboard(
  division: ChallengeDivision,
  quarter?: string,
  signal?: AbortSignal,
  breed?: ChallengeBreedFilter,
): Promise<LeaderboardResponse> {
  const resolved = quarter ?? (await fetchActiveQuarter(signal));
  if (challengeUsesMock()) return mockLeaderboard(division, resolved, new Date(), breed);
  const fallbackQuarter = isYtdPeriod(resolved) ? YTD_PERIOD : resolved;
  return parseLeaderboard(await readLive(challengeLeaderboardPath(division, resolved, undefined, breed), signal), division, fallbackQuarter);
}

export async function fetchYearPoolSummary(signal?: AbortSignal, period = YTD_PERIOD, breed?: ChallengeBreedFilter): Promise<YearPoolSummary> {
  if (challengeUsesMock()) {
    await mockPoolGate(signal);
    return mockYearPoolSummary(new Date(), period);
  }
  const currentQuarter = await fetchActiveQuarter(signal);
  const year = yearFromQuarter(currentQuarter);
  const ytdPeriod = isYtdPeriod(period) ? period : YTD_PERIOD;
  const ytdBody = await readLive(challengePoolSummaryPath(ytdPeriod, undefined, breed), signal);
  const ytdPool = parsePoolSummary(ytdBody);
  const liveCurrentQuarter = resolveActiveQuarter(ytdPool.currentQuarter, currentQuarter);
  const current = await fetchPoolSummary(signal, liveCurrentQuarter, breed);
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
    const ledger = await fetchPayoutLedger(liveCurrentQuarter, signal);
    projectedBack = ledger.horses.reduce((sum, horse) => sum + horse.projectedAmount, 0);
    paidBack = ledger.horses.reduce((sum, horse) => sum + horse.disbursedAmount, 0);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    projectedBack = current.bonusPool;
  }
  const closedBonus = Math.max(0, ytdPool.bonusPool - current.bonusPool);
  let activeNominatedHorses = 0;
  try {
    const ids = new Set<string>();
    const boards = await Promise.all(CHALLENGE_DIVISIONS.map((division) => fetchLeaderboard(division, liveCurrentQuarter, signal, breed)));
    for (const board of boards) {
      for (const horse of board.horses) ids.add(horse.horseId);
    }
    activeNominatedHorses = ids.size;
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }
  return parseYearPoolSummary(ytdBody, {
    year: ytdPool.year ?? year,
    period: YTD_PERIOD,
    ytdPaidBack: paidBack + closedBonus,
    ytdProjectedBack: projectedBack || current.bonusPool,
    currentQuarter: liveCurrentQuarter,
    current,
    activeNominatedHorses,
    activeStallionSlots: current.activeStallionSlots,
    maxStallionSlots: current.maxStallionSlots,
    daysRemaining: current.daysRemaining,
    quarterStartsOn: current.quarterStartsOn,
    quarterEndsOn: current.quarterEndsOn,
    ...config,
    quartersIncluded: ytdPool.quartersIncluded?.length ? ytdPool.quartersIncluded : undefined,
    pursePoolSplit: current.pursePoolSplit,
    adminReserveSplit: current.adminReserveSplit,
  });
}

export async function fetchPeriodBoards(period: string, signal?: AbortSignal, breed?: ChallengeBreedFilter): Promise<LeaderboardResponse[]> {
  return Promise.all(CHALLENGE_DIVISIONS.map((division) => fetchLeaderboard(division, period, signal, breed)));
}

export function flattenBoards(boards: LeaderboardResponse[]): LeaderboardHorse[] {
  return boards.flatMap((board) => board.horses);
}

export async function fetchChallengeConfig(signal?: AbortSignal): Promise<ChallengeConfig> {
  if (challengeUsesMock()) {
    await mockPoolGate(signal);
    return mockChallengeConfig();
  }
  return parseChallengeConfig(await readLive("/api/challenge/config", signal));
}

export async function fetchNominationCatalog(signal?: AbortSignal): Promise<NominationCatalog> {
  const quarter = await fetchActiveQuarter(signal);
  if (challengeUsesMock()) return mockNominationCatalog(quarter);
  return parseNominationCatalog(await readLive("/api/challenge/nomination-catalog", signal), quarter);
}

export async function fetchMyBarn(quarter?: string, signal?: AbortSignal): Promise<MyBarnResponse> {
  const resolved = quarter && !isYtdPeriod(quarter) ? quarter : await fetchActiveQuarter(signal);
  if (challengeUsesMock()) return mockMyBarn(resolved);
  const query = new URLSearchParams({ quarter: resolved });
  return parseMyBarn(await readLive(`/api/challenge/my-barn?${query}`, signal), resolved);
}

export async function fetchHorseProfile(
  horseId: string,
  quarter?: string,
  signal?: AbortSignal,
  fallbackDivision?: ChallengeDivision,
): Promise<HorseChallengeProfile | null> {
  const resolved = quarter && !isYtdPeriod(quarter) ? quarter : await fetchActiveQuarter(signal);
  if (challengeUsesMock()) return mockHorseProfile(horseId, resolved);
  try {
    return parseHorseProfile(await readLive(challengeHorseProfilePath(horseId, resolved), signal), resolved, fallbackDivision);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function fetchSlotScarcity(signal?: AbortSignal): Promise<SlotScarcity> {
  if (challengeUsesMock()) return mockSlotScarcity();
  return parseSlotScarcity(await readLive("/api/challenge/slots", signal));
}

export async function fetchChallengeActivity(signal?: AbortSignal): Promise<ChallengeActivityFeed> {
  if (challengeUsesMock()) return mockActivityFeed();
  try {
    return parseActivityFeed(await readLive("/api/challenge/activity", signal));
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return { events: [] };
  }
}

export async function fetchPricingQuote(maresBred = DEFAULT_MARES_BRED, signal?: AbortSignal): Promise<PricingQuote> {
  if (challengeUsesMock()) return mockPricingQuote("stallion", maresBred);
  const query = new URLSearchParams({ role: "stallion", maresBred: String(maresBred) });
  return parsePricingQuote(await readLive(`/api/challenge/pricing-quote?${query}`, signal));
}

export async function fetchMySlots(signal?: AbortSignal): Promise<MyStallionSlotList> {
  if (challengeUsesMock()) return mockMySlots();
  try {
    return parseMyStallionSlots(await readLive("/api/challenge/my-slots", signal));
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    const catalog = await fetchNominationCatalog(signal);
    return {
      slots: catalog.slots.map((slot, index) => ({
        slotId: slot.sireSlotId || slot.id,
        slotNumber: index + 1,
        stallionName: slot.stallionName,
        equibaseSireId: slot.equibaseSireId ?? "",
        breed: "",
        wave: "founding_tier3",
        lockedRenewalFee: 0,
        maresBred: 0,
        swapsUsed: 0,
        swapsAllowed: 1,
        status: slot.status,
      })),
    };
  }
}

export async function swapSlotStallion(slotId: string, body: SlotSwapRequest, signal?: AbortSignal): Promise<MyStallionSlot> {
  const payload = challengeUsesMock()
    ? mockSwapStallion(slotId, body)
    : await writeLive(`/api/challenge/slots/${encodeURIComponent(slotId)}/swap-stallion`, body, signal);
  const slot = parseMyStallionSlot(payload);
  if (!slot) throw new Error("The stallion swap could not be saved.");
  return slot;
}

export async function transferSlot(slotId: string, body: SlotTransferRequest, signal?: AbortSignal): Promise<MyStallionSlot> {
  const payload = challengeUsesMock()
    ? mockTransferSlot(slotId, body)
    : await writeLive(`/api/challenge/slots/${encodeURIComponent(slotId)}/transfer`, body, signal);
  const slot = parseMyStallionSlot(payload);
  if (!slot) throw new Error("The slot transfer could not be saved.");
  return slot;
}

export async function patchAdminFeeConfig(body: AdminFeeConfigPatch, signal?: AbortSignal): Promise<ChallengeConfig> {
  if (challengeUsesMock()) {
    mockPatchAdminConfig(body);
    return mockChallengeConfig();
  }
  return parseChallengeConfig(await writeLive("/api/challenge/admin/config", body, signal, "PATCH"));
}

export async function submitNomination(body: NominateRequest, signal?: AbortSignal): Promise<NominateResponse> {
  if (challengeUsesMock()) return mockNominate(body);
  return parseNominateResponse(await writeLive("/api/challenge/nominate", body, signal));
}

export async function fetchPayoutLedger(quarter?: string, signal?: AbortSignal): Promise<PayoutLedger> {
  const resolved = quarter && !isYtdPeriod(quarter) ? quarter : await fetchActiveQuarter(signal);
  if (challengeUsesMock()) return mockPayoutLedger(resolved);
  const query = new URLSearchParams({ quarter: resolved });
  return parsePayoutLedger(await readLive(`/api/challenge/payout-ledger?${query}`, signal), resolved);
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

export async function fetchMySignatures(signal?: AbortSignal): Promise<ChallengeSignatureList> {
  if (challengeUsesMock()) return mockMySignatures();
  return parseChallengeSignatureList(await readLive("/api/challenge/signatures/me", signal));
}

export async function submitChallengeSignature(
  body: ChallengeSignatureSubmitRequest,
  signal?: AbortSignal,
): Promise<ChallengeSignature> {
  const payload = challengeUsesMock() ? mockSubmitSignature(body) : await writeLive("/api/challenge/signatures", body, signal);
  const signature = parseChallengeSignatureResult(payload);
  if (!signature) throw new Error("The electronic signature could not be saved.");
  return signature;
}

export async function fetchMyW9(signal?: AbortSignal): Promise<ChallengeW9 | null> {
  if (challengeUsesMock()) return mockMyW9().w9;
  return parseChallengeW9Me(await readLive("/api/challenge/w9/me", signal));
}

export async function submitChallengeW9(body: W9SubmitRequest, signal?: AbortSignal): Promise<ChallengeW9> {
  const payload = challengeUsesMock() ? mockSubmitW9(body) : await writeLive("/api/challenge/w9", body, signal);
  const w9 = parseChallengeW9Result(payload);
  if (!w9) throw new Error("The W-9 could not be saved.");
  return w9;
}

export async function fetchAdminW9(status = "pending_review", signal?: AbortSignal): Promise<ChallengeW9List> {
  if (challengeUsesMock()) return mockAdminW9(status);
  const query = new URLSearchParams({ status });
  return parseChallengeW9List(await readLive(`/api/challenge/admin/w9?${query}`, signal));
}

export async function reviewChallengeW9(id: string, body: W9ReviewRequest, signal?: AbortSignal): Promise<ChallengeW9> {
  const payload = challengeUsesMock()
    ? mockReviewW9(id, body)
    : await writeLive(`/api/challenge/admin/w9/${encodeURIComponent(id)}/review`, body, signal);
  const w9 = parseChallengeW9Result(payload);
  if (!w9) throw new Error("The W-9 review could not be saved.");
  return w9;
}

export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (error instanceof DOMException && error.name === "AbortError");
}
