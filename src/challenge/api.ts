import { api, ApiError, friendly } from "../api";
import { DATA_TIMEOUT_MS } from "../components/load/useTimedLoad";
import { onAccountChange } from "../accountMemory";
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
import { toLiveChallengeSignatureBody } from "./signatureLive";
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
import { mySlotsFromLiveRead } from "./mySlots";
import { breedQueryValue, withBreedQuery } from "./breed";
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

/** Share identical Challenge GETs and keep a short last-good answer for remounts. */
export const CHALLENGE_READ_FRESH_MS = 15_000;

type ChallengeRead = { at: number; value: unknown };
const challengeReads = new Map<string, ChallengeRead>();
const challengeInflight = new Map<string, Promise<unknown>>();

export function clearChallengeReadCache(): void {
  challengeReads.clear();
  challengeInflight.clear();
}

onAccountChange(clearChallengeReadCache);

/** Mock pool/config failure or hang. Playwright sets these to cover the Bonus Pool error and timeout paths. */
async function mockPoolGate(): Promise<void> {
  if (mockPoolShouldFail()) throw new Error("The bonus pool could not be loaded.");
  if (mockPoolShouldHang()) {
    await new Promise((_, reject) => {
      setTimeout(() => reject(new ApiError(0, "This is taking too long to load.", "timeout")), DATA_TIMEOUT_MS);
    });
  }
}

/** Live Challenge reads give up after the 8s DATA_TIMEOUT_MS so the Bonus Pool never stays on Loading. */
async function fetchLive(path: string): Promise<unknown> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, DATA_TIMEOUT_MS);
  try {
    const base = challengeApiBase();
    if (!base) return await api.get<unknown>(path, { signal: controller.signal, cache: "no-store", timeoutMs: DATA_TIMEOUT_MS });
    const response = await fetch(challengeApiUrl(path), {
      credentials: "include",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new ApiError(response.status, "The challenge board could not be loaded.");
    }
    return (await response.json()) as unknown;
  } catch (error) {
    if (timedOut || (error instanceof ApiError && error.code === "timeout")) {
      throw new ApiError(0, friendly.timeout, "timeout");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function readLive(path: string, signal?: AbortSignal, reload = false): Promise<unknown> {
  if (!reload) {
    const hit = challengeReads.get(path);
    if (hit && Date.now() - hit.at <= CHALLENGE_READ_FRESH_MS) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      return hit.value;
    }
  }
  let pending = reload ? undefined : challengeInflight.get(path);
  if (!pending) {
    pending = fetchLive(path)
      .then((value) => {
        challengeReads.set(path, { at: Date.now(), value });
        return value;
      })
      .finally(() => {
        if (challengeInflight.get(path) === pending) challengeInflight.delete(path);
      });
    challengeInflight.set(path, pending);
  }
  const value = await pending;
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return value;
}

async function writeLive(path: string, body: unknown, signal?: AbortSignal, method: "POST" | "PATCH" = "POST"): Promise<unknown> {
  const base = challengeApiBase();
  if (!base) {
    const payload = method === "PATCH" ? await api.patch<unknown>(path, body) : await api.post<unknown>(path, body, { signal });
    clearChallengeReadCache();
    return payload;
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
  clearChallengeReadCache();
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
    const pool = parsePoolSummary(await readLive(challengePoolSummaryPath(YTD_PERIOD, undefined, "QH"), signal), "QH");
    return resolveActiveQuarter(pool.currentQuarter, pool.quarter);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
  }
  return currentQuarterId();
}

export async function fetchPoolSummary(signal?: AbortSignal, quarter?: string, breed?: ChallengeBreedFilter): Promise<PoolSummary> {
  const requested = quarter ?? (await fetchActiveQuarter(signal));
  if (isYtdPeriod(requested) && !challengeUsesMock()) {
    return parsePoolSummary(await readLive(challengePoolSummaryPath(requested, undefined, breed), signal), breedQueryValue(breed));
  }
  const resolved = isYtdPeriod(requested) ? await fetchActiveQuarter(signal) : requested;
  if (challengeUsesMock()) {
    await mockPoolGate();
    return mockPoolSummary(new Date(), resolved, breedQueryValue(breed));
  }
  return parsePoolSummary(await readLive(challengePoolSummaryPath(resolved, undefined, breed), signal), breedQueryValue(breed));
}

export async function fetchLeaderboard(
  division: ChallengeDivision,
  quarter?: string,
  signal?: AbortSignal,
  breed?: ChallengeBreedFilter,
): Promise<LeaderboardResponse> {
  const resolved = quarter ?? (await fetchActiveQuarter(signal));
  if (challengeUsesMock()) return mockLeaderboard(division, resolved, new Date(), breedQueryValue(breed));
  const fallbackQuarter = isYtdPeriod(resolved) ? YTD_PERIOD : resolved;
  return parseLeaderboard(
    await readLive(challengeLeaderboardPath(division, resolved, undefined, breed), signal),
    division,
    fallbackQuarter,
    breedQueryValue(breed),
  );
}

const DEFAULT_PAYOUT_SPLIT = {
  ownerPayoutPct: 80,
  breederPayoutPct: 10,
  stallionPayoutPct: 10,
  trainerPayoutPct: 0,
  jockeyPayoutPct: 0,
};

export async function fetchYearPoolSummary(signal?: AbortSignal, period = YTD_PERIOD, breed?: ChallengeBreedFilter): Promise<YearPoolSummary> {
  if (challengeUsesMock()) {
    await mockPoolGate();
    return mockYearPoolSummary(new Date(), period, breedQueryValue(breed));
  }
  const ytdPeriod = isYtdPeriod(period) ? period : YTD_PERIOD;
  const selected = breedQueryValue(breed);
  // First paint uses the YTD pool only. The current-quarter pool is a follow-up read.
  const ytdBody = await readLive(challengePoolSummaryPath(ytdPeriod, undefined, selected), signal);
  const ytdPool = parsePoolSummary(ytdBody, selected);
  const liveCurrentQuarter = resolveActiveQuarter(ytdPool.currentQuarter, undefined, currentQuarterId());
  const year = yearFromQuarter(liveCurrentQuarter);
  return parseYearPoolSummary(ytdBody, {
    breed: selected,
    year: ytdPool.year ?? year,
    period: YTD_PERIOD,
    ytdPaidBack: 0,
    ytdProjectedBack: ytdPool.bonusPool,
    currentQuarter: liveCurrentQuarter,
    currentQuarterBonusPool: 0,
    activeStallionSlots: ytdPool.activeStallionSlots,
    maxStallionSlots: ytdPool.maxStallionSlots,
    daysRemaining: ytdPool.daysRemaining,
    quarterStartsOn: ytdPool.quarterStartsOn,
    quarterEndsOn: ytdPool.quarterEndsOn,
    ...DEFAULT_PAYOUT_SPLIT,
    quartersIncluded: ytdPool.quartersIncluded?.length ? ytdPool.quartersIncluded : undefined,
    pursePoolSplit: ytdPool.pursePoolSplit,
    adminReserveSplit: ytdPool.adminReserveSplit,
  });
}

/** Fill current-quarter clock, slots, and projected share after the YTD pool has painted. */
export async function fillYearPoolCurrentQuarter(
  yearPool: YearPoolSummary,
  signal?: AbortSignal,
  breed?: ChallengeBreedFilter,
): Promise<YearPoolSummary> {
  if (challengeUsesMock()) return yearPool;
  const current = await fetchPoolSummary(signal, yearPool.currentQuarter, breed);
  const closedBonus = Math.max(0, yearPool.ytdBonusPool - current.bonusPool);
  return {
    ...yearPool,
    ytdPaidBack: yearPool.ytdPaidBack || closedBonus,
    ytdProjectedBack: current.bonusPool || yearPool.ytdProjectedBack,
    currentQuarterBonusPool: current.bonusPool,
    currentQuarterGrossInflows: current.grossInflows,
    currentQuarterAdminReserve: current.adminReserve,
    activeStallionSlots: current.activeStallionSlots || yearPool.activeStallionSlots,
    maxStallionSlots: current.maxStallionSlots || yearPool.maxStallionSlots,
    daysRemaining: current.daysRemaining || yearPool.daysRemaining,
    quarterStartsOn: current.quarterStartsOn || yearPool.quarterStartsOn,
    quarterEndsOn: current.quarterEndsOn || yearPool.quarterEndsOn,
    pursePoolSplit: current.pursePoolSplit || yearPool.pursePoolSplit,
    adminReserveSplit: current.adminReserveSplit || yearPool.adminReserveSplit,
  };
}

/** Paid and projected industry totals from the payout ledger. Call after first paint. */
export async function fetchYearPoolPayouts(
  yearPool: YearPoolSummary,
  signal?: AbortSignal,
): Promise<Pick<YearPoolSummary, "ytdPaidBack" | "ytdProjectedBack">> {
  const closedBonus = Math.max(0, yearPool.ytdBonusPool - yearPool.currentQuarterBonusPool);
  try {
    const ledger = await fetchPayoutLedger(yearPool.currentQuarter, signal, yearPool.breed);
    const projectedBack = ledger.horses.reduce((sum, horse) => sum + horse.projectedAmount, 0);
    const paidBack = ledger.horses.reduce((sum, horse) => sum + horse.disbursedAmount, 0);
    return {
      ytdPaidBack: paidBack + closedBonus,
      ytdProjectedBack: projectedBack || yearPool.currentQuarterBonusPool,
    };
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return { ytdPaidBack: yearPool.ytdPaidBack, ytdProjectedBack: yearPool.ytdProjectedBack };
  }
}

export async function fetchPeriodBoards(period: string, signal?: AbortSignal, breed?: ChallengeBreedFilter): Promise<LeaderboardResponse[]> {
  return Promise.all(CHALLENGE_DIVISIONS.map((division) => fetchLeaderboard(division, period, signal, breed)));
}

export function mergeBoards(current: LeaderboardResponse[], incoming: LeaderboardResponse[]): LeaderboardResponse[] {
  const byDivision = new Map(current.map((board) => [board.division, board]));
  for (const board of incoming) byDivision.set(board.division, board);
  return CHALLENGE_DIVISIONS.map((division) => byDivision.get(division)).filter((board): board is LeaderboardResponse => !!board);
}

export function flattenBoards(boards: LeaderboardResponse[]): LeaderboardHorse[] {
  return boards.flatMap((board) => board.horses);
}

export async function fetchChallengeConfig(signal?: AbortSignal, breed?: ChallengeBreedFilter): Promise<ChallengeConfig> {
  const selected = breedQueryValue(breed);
  if (challengeUsesMock()) {
    await mockPoolGate();
    return mockChallengeConfig(undefined, selected);
  }
  return parseChallengeConfig(await readLive(withBreedQuery("/api/challenge/config", selected), signal), selected);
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

export async function fetchSlotScarcity(signal?: AbortSignal, breed?: ChallengeBreedFilter): Promise<SlotScarcity> {
  const selected = breedQueryValue(breed);
  if (challengeUsesMock()) return mockSlotScarcity(selected);
  return parseSlotScarcity(await readLive(withBreedQuery("/api/challenge/slots", selected), signal), selected);
}

export async function fetchChallengeActivity(signal?: AbortSignal, breed?: ChallengeBreedFilter): Promise<ChallengeActivityFeed> {
  const selected = breedQueryValue(breed);
  if (challengeUsesMock()) return mockActivityFeed(selected);
  try {
    return parseActivityFeed(await readLive(withBreedQuery("/api/challenge/activity", selected), signal), selected);
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return { breed: selected, events: [] };
  }
}

export async function fetchPricingQuote(maresBred = DEFAULT_MARES_BRED, signal?: AbortSignal, breed?: ChallengeBreedFilter): Promise<PricingQuote> {
  const selected = breedQueryValue(breed);
  if (challengeUsesMock()) return mockPricingQuote("stallion", maresBred, undefined, selected);
  const query = new URLSearchParams({ role: "stallion", maresBred: String(maresBred), breed: selected });
  return parsePricingQuote(await readLive(`/api/challenge/pricing-quote?${query}`, signal));
}

export async function fetchMySlots(signal?: AbortSignal): Promise<MyStallionSlotList> {
  if (challengeUsesMock()) return mockMySlots();
  try {
    return mySlotsFromLiveRead({ ok: true, body: await readLive("/api/challenge/my-slots", signal) });
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return mySlotsFromLiveRead({ ok: false });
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

export async function fetchPayoutLedger(quarter?: string, signal?: AbortSignal, breed?: ChallengeBreedFilter): Promise<PayoutLedger> {
  const resolved = quarter && !isYtdPeriod(quarter) ? quarter : await fetchActiveQuarter(signal);
  const selected = breedQueryValue(breed);
  if (challengeUsesMock()) return mockPayoutLedger(resolved, selected);
  const query = new URLSearchParams({ quarter: resolved, breed: selected });
  return parsePayoutLedger(await readLive(`/api/challenge/payout-ledger?${query}`, signal), resolved, selected);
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
  const payload = challengeUsesMock()
    ? mockSubmitSignature(body)
    : await writeLive("/api/challenge/signatures", toLiveChallengeSignatureBody(body), signal);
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
