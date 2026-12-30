import { asRaceClass, pointBreakdown } from "./points";
import type {
  AgeCategory,
  BarnDivisionStanding,
  ChallengeBadge,
  ChallengeConfig,
  ChallengeDivision,
  HorseChallengeProfile,
  LastRace,
  LeaderboardHorse,
  LeaderboardResponse,
  MyBarnResponse,
  NominateCheckout,
  NominateResponse,
  NominationCatalog,
  NominationCatalogHorse,
  NominationCatalogSlot,
  OwnershipStatus,
  OwnershipVerification,
  PayoutHorseRow,
  PayoutLedger,
  PayoutStakeholder,
  PoolSummary,
  ProofDocumentType,
  RaceLogEntry,
  SlotScarcity,
  VerificationAuditEvent,
  VerificationList,
  YearPoolSummary,
  ChallengeActivityEvent,
  ChallengeActivityFeed,
  MyStallionSlot,
  MyStallionSlotList,
  PricingQuote,
} from "./types";
import { ACTIVITY_KINDS, breedFromLabel, isChallengeBreed, isChallengeDivision, isOwnershipRole, isOwnershipStatus, isProofDocumentType, isYtdPeriod, YTD_PERIOD } from "./types";
import type { ChallengeActivityKind } from "./types";
import { DEFAULT_WAVE_FEES, bookSizeFromMares, earlyFoundingSlotsLeft, isSlotWaveId, waveForFilledCount, waveLabel, type BookSizeId, type SlotWaveId } from "./wavePricing";
import type { ChallengeBreed } from "./types";
import { CHALLENGE_BADGES } from "./types";
import { MAX_STALLION_SLOTS } from "./stallionCap";
import { isSignatureMethod } from "./signatureUi";
import { liveSignatureMethod, uiSignatureDocumentType } from "./signatureLive";
import { isW9LlcTaxClass, isW9TaxClassification, isW9TinType, normalizeW9Status } from "./w9Ui";
import type { ChallengeSignature, ChallengeSignatureList, ChallengeW9, ChallengeW9List } from "./types";

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  return fallback;
}

function nominatedHorsesFromPool(src: Record<string, unknown>): number | undefined {
  if (src.activeNominatedHorses != null || src.active_nominated_horses != null) {
    return num(src.activeNominatedHorses ?? src.active_nominated_horses);
  }
  const breeds = rec(src.breeds);
  if (!Object.keys(breeds).length) return undefined;
  const qh = rec(breeds.QH ?? breeds.qh);
  const tb = rec(breeds.TB ?? breeds.tb);
  return num(qh.activeHorses ?? qh.active_horses) + num(tb.activeHorses ?? tb.active_horses);
}

function parseWaveId(value: unknown, filled: number): SlotWaveId {
  const raw = str(value).trim();
  if (isSlotWaveId(raw)) return raw;
  if (raw === "founding_1" || raw === "earlyFounding") return "early_founding";
  if (raw === "founding_2") return "founding_tier2";
  if (raw === "founding_3" || raw === "founding") return "founding_tier3";
  if (raw === "growth_wave") return "growth";
  if (raw === "open_wave") return "open";
  return waveForFilledCount(filled);
}

function parseLastRace(value: unknown): LastRace | null {
  if (!value || typeof value !== "object") return null;
  const row = rec(value);
  const trackName = str(row.trackName) || null;
  const trackCode = str(row.trackCode);
  if (!trackName && !trackCode) return null;
  return {
    date: str(row.date),
    trackCode,
    trackName,
    finishPosition: num(row.finishPosition),
    raceClass: str(row.raceClass) || null,
  };
}

function parseBadges(value: unknown): ChallengeBadge[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item))
    .filter((item): item is ChallengeBadge => (CHALLENGE_BADGES as readonly string[]).includes(item));
}

export function parseQuartersIncluded(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => str(item).trim()).filter((item) => /^\d{4}-Q[1-4]$/.test(item));
}

export function parsePeriodMeta(body: unknown): { period?: string; year?: number; quartersIncluded?: string[] } {
  const src = rec(body);
  const period = str(src.period).trim();
  const year = src.year == null || src.year === "" ? undefined : num(src.year);
  const quartersIncluded = parseQuartersIncluded(src.quartersIncluded ?? src.quarters_included);
  return {
    ...(period ? { period } : {}),
    ...(year && Number.isInteger(year) ? { year } : {}),
    ...(quartersIncluded.length ? { quartersIncluded } : {}),
  };
}

export function parsePoolSummary(body: unknown): PoolSummary {
  const src = rec(body);
  const currentQuarter = str(src.currentQuarter ?? src.current_quarter).trim();
  return {
    quarter: str(src.quarter),
    grossInflows: num(src.grossInflows ?? src.ytdGrossInflows),
    bonusPool: num(src.bonusPool ?? src.ytdBonusPool),
    adminReserve: num(src.adminReserve),
    pursePoolSplit: num(src.pursePoolSplit ?? src.bonusPoolPct ?? src.bonus_pool_pct, 80),
    adminReserveSplit: num(src.adminReserveSplit ?? src.adminReservePct ?? src.admin_reserve_pct, 20),
    activeStallionSlots: num(src.activeStallionSlots),
    maxStallionSlots: num(src.maxStallionSlots, MAX_STALLION_SLOTS),
    foundingStallionSlots: num(src.foundingStallionSlots ?? src.foundingWaveSlots ?? src.foundingMax, MAX_STALLION_SLOTS),
    uncappedStallions: src.uncappedStallions == null && src.uncapped == null ? true : bool(src.uncappedStallions ?? src.uncapped, true),
    ...(nominatedHorsesFromPool(src) != null ? { activeNominatedHorses: nominatedHorsesFromPool(src) } : {}),
    daysRemaining: num(src.daysRemaining),
    quarterStartsOn: str(src.quarterStartsOn),
    quarterEndsOn: str(src.quarterEndsOn),
    ...(currentQuarter ? { currentQuarter } : {}),
    ...parsePeriodMeta(src),
  };
}

export function parseYearPoolSummary(
  body: unknown,
  extras: Partial<YearPoolSummary> & { current?: PoolSummary } = {},
): YearPoolSummary {
  const src = rec(body);
  const pool = parsePoolSummary(body);
  const current = extras.current;
  const year = extras.year ?? pool.year ?? (Number(String(pool.quarter).slice(0, 4)) || new Date().getFullYear());
  const currentQuarter = extras.currentQuarter ?? pool.currentQuarter ?? current?.quarter ?? "";
  const ytdBonusPool = extras.ytdBonusPool ?? num(src.ytdBonusPool, pool.bonusPool);
  const currentBonus = extras.currentQuarterBonusPool ?? current?.bonusPool ?? 0;
  return {
    year,
    period: extras.period ?? (isYtdPeriod(pool.period) || isYtdPeriod(pool.quarter) || pool.period === "ytd" ? YTD_PERIOD : pool.period || pool.quarter),
    ytdGrossInflows: extras.ytdGrossInflows ?? num(src.ytdGrossInflows, pool.grossInflows),
    ytdBonusPool,
    ytdPaidBack: extras.ytdPaidBack ?? num(src.ytdPaidBack),
    ytdProjectedBack: extras.ytdProjectedBack ?? num(src.ytdProjectedBack, currentBonus || ytdBonusPool),
    currentQuarter,
    currentQuarterBonusPool: currentBonus,
    currentQuarterGrossInflows: extras.currentQuarterGrossInflows ?? current?.grossInflows ?? 0,
    currentQuarterAdminReserve: extras.currentQuarterAdminReserve ?? current?.adminReserve ?? 0,
    activeNominatedHorses: extras.activeNominatedHorses ?? pool.activeNominatedHorses ?? num(src.activeNominatedHorses),
    activeStallionSlots: extras.activeStallionSlots ?? pool.activeStallionSlots,
    maxStallionSlots: extras.maxStallionSlots ?? pool.maxStallionSlots,
    foundingStallionSlots: extras.foundingStallionSlots ?? pool.foundingStallionSlots,
    uncappedStallions: extras.uncappedStallions ?? pool.uncappedStallions,
    daysRemaining: extras.daysRemaining ?? current?.daysRemaining ?? pool.daysRemaining,
    quarterStartsOn: extras.quarterStartsOn ?? current?.quarterStartsOn ?? pool.quarterStartsOn,
    quarterEndsOn: extras.quarterEndsOn ?? current?.quarterEndsOn ?? pool.quarterEndsOn,
    ownerPayoutPct: extras.ownerPayoutPct ?? num(src.ownerPayoutPct, 80),
    breederPayoutPct: extras.breederPayoutPct ?? num(src.breederPayoutPct, 10),
    stallionPayoutPct: extras.stallionPayoutPct ?? num(src.stallionPayoutPct, 10),
    trainerPayoutPct: extras.trainerPayoutPct ?? num(src.trainerPayoutPct),
    jockeyPayoutPct: extras.jockeyPayoutPct ?? num(src.jockeyPayoutPct),
    quartersIncluded: extras.quartersIncluded ?? pool.quartersIncluded ?? [],
    pursePoolSplit: extras.pursePoolSplit ?? pool.pursePoolSplit,
    adminReserveSplit: extras.adminReserveSplit ?? pool.adminReserveSplit,
  };
}

function firstStr(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = str(row[key]).trim();
    if (value) return value;
  }
  return "";
}

function parseHorseBreed(row: Record<string, unknown>): ChallengeBreed | "" {
  const raw = firstStr(row, ["breed", "breedCode", "breed_code", "horseBreed"]);
  if (isChallengeBreed(raw.toUpperCase())) return raw.toUpperCase() as ChallengeBreed;
  return breedFromLabel(raw);
}

function parseHorse(value: unknown, index: number): LeaderboardHorse | null {
  const row = rec(value);
  const horseId = str(row.horseId);
  const horseName = str(row.horseName);
  if (!horseId || !horseName) return null;
  return {
    rank: num(row.rank, index + 1),
    rankDelta: num(row.rankDelta),
    horseId,
    horseName,
    sireName: str(row.sireName),
    damName: str(row.damName),
    damSire: firstStr(row, ["damSire", "damSireName", "dam_sire", "broodmareSire", "broodmare_sire", "damsire"]),
    sex: str(row.sex),
    foalYear: num(row.foalYear),
    breed: parseHorseBreed(row),
    totalPoints: num(row.totalPoints),
    starts: num(row.starts),
    wins: num(row.wins),
    lastRace: parseLastRace(row.lastRace),
    badges: parseBadges(row.badges),
    projectedPayout: num(row.projectedPayout),
    pointsToNextTier: num(row.pointsToNextTier),
    eligible: bool(row.eligible),
    qtrSustainingPaid: bool(row.qtrSustainingPaid),
    ownerName: firstStr(row, ["ownerName", "owner", "owner_name"]),
    breederName: firstStr(row, ["breederName", "breeder", "breeder_name"]),
    stallionFarmName: firstStr(row, ["stallionFarmName", "farmName", "farm", "stallionFarm", "farm_name"]),
    trainerName: firstStr(row, ["trainerName", "trainer", "trainer_name"]),
    jockeyName: firstStr(row, ["jockeyName", "jockey", "jockey_name"]),
    earnedPayout: num(row.earnedPayout ?? row.disbursedAmount),
  };
}

export function parseLeaderboard(body: unknown, fallbackDivision: ChallengeDivision, fallbackQuarter: string): LeaderboardResponse {
  const src = rec(body);
  const divisionRaw = str(src.division, fallbackDivision);
  const horses = Array.isArray(src.horses) ? src.horses.map(parseHorse).filter((horse): horse is LeaderboardHorse => !!horse) : [];
  const meta = parsePeriodMeta(src);
  const quarterRaw = str(src.quarter, fallbackQuarter);
  return {
    quarter: isYtdPeriod(quarterRaw) || meta.period === "ytd" ? YTD_PERIOD : quarterRaw,
    division: isChallengeDivision(divisionRaw) ? divisionRaw : fallbackDivision,
    bonusPool: num(src.bonusPool),
    horses,
    ...meta,
  };
}

function parseRace(value: unknown, index: number): RaceLogEntry | null {
  const row = rec(value);
  const trackName = str(row.trackName);
  const date = str(row.date);
  if (!trackName && !date) return null;
  const finishPosition = num(row.finishPosition);
  const fieldSize = num(row.fieldSize, 10);
  const raceClass = asRaceClass(str(row.raceClass, "Maiden"));
  const pointsAwarded = row.pointsAwarded == null ? num(row.totalPoints) : num(row.pointsAwarded);
  const totalPoints = row.totalPoints == null ? pointsAwarded : num(row.totalPoints);
  return {
    id: str(row.id, `race-${index + 1}`),
    trackCode: str(row.trackCode),
    trackName: trackName || str(row.trackCode),
    date,
    raceClass,
    finishPosition,
    fieldSize,
    officialEarnings: num(row.officialEarnings),
    speedIndex: row.speedIndex == null ? null : num(row.speedIndex),
    pointsAwarded,
    totalPoints,
    basePoints: num(row.basePoints),
    classMultiplier: num(row.classMultiplier, 1),
    fieldBonus: num(row.fieldBonus),
    breakdown: str(row.breakdown) || pointBreakdown({ finish: finishPosition, raceClass, fieldSize, awarded: pointsAwarded }),
    chartPdfUrl: str(row.chartPdfUrl) || null,
    replayUrl: str(row.replayUrl) || null,
    isDisqualified: bool(row.isDisqualified),
    counted: bool(row.counted, pointsAwarded > 0),
  };
}

export function parseHorseProfile(
  body: unknown,
  fallbackQuarter: string,
  fallbackDivision?: ChallengeDivision,
): HorseChallengeProfile | null {
  const src = rec(body);
  if (src.nominated === false || src.nominated === "false" || src.nominated === 0 || src.nominated === "0") return null;
  const horseId = str(src.horseId);
  const horseName = str(src.horseName);
  const divisionRaw = str(src.division);
  const division = isChallengeDivision(divisionRaw) ? divisionRaw : fallbackDivision;
  if (!horseId || !horseName || !division) return null;
  const races = Array.isArray(src.races) ? src.races.map(parseRace).filter((race): race is RaceLogEntry => !!race) : [];
  const status = str(src.nominationStatus, "eligible");
  return {
    horseId,
    horseName,
    sireName: str(src.sireName),
    damName: str(src.damName),
    damSire: firstStr(src, ["damSire", "damSireName", "dam_sire", "broodmareSire", "broodmare_sire", "damsire"]),
    quarter: str(src.quarter, fallbackQuarter),
    division,
    rank: src.rank == null ? null : num(src.rank),
    totalPoints: num(src.totalPoints),
    starts: num(src.starts, races.length),
    wins: num(src.wins),
    badges: parseBadges(src.badges),
    projectedPayout: num(src.projectedPayout),
    pointsToNextTier: num(src.pointsToNextTier),
    eligible: bool(src.eligible),
    nominationFeePaid: bool(src.nominationFeePaid, true),
    qtrSustainingPaid: bool(src.qtrSustainingPaid, true),
    nominationStatus: status === "pending_reg" || status === "lapsed" || status === "late_buy_in" ? status : "eligible",
    races,
    ownerName: firstStr(src, ["ownerName", "owner", "owner_name"]),
    breederName: firstStr(src, ["breederName", "breeder", "breeder_name"]),
    stallionFarmName: firstStr(src, ["stallionFarmName", "farmName", "farm", "stallionFarm", "farm_name"]),
  };
}

export function parseSlotScarcity(body: unknown): SlotScarcity {
  const src = rec(body);
  const filled = num(src.filled);
  const foundingMax = num(src.foundingMax ?? src.foundingStallionSlots ?? src.foundingWaveSlots, MAX_STALLION_SLOTS);
  return {
    filled,
    max: src.max == null ? foundingMax : num(src.max, foundingMax),
    open: src.open == null ? Math.max(0, foundingMax - Math.min(filled, foundingMax)) : num(src.open, Math.max(0, foundingMax - filled)),
    waitlistCount: num(src.waitlistCount),
    uncapped: src.uncapped == null && src.uncappedStallions == null ? true : bool(src.uncapped ?? src.uncappedStallions, true),
    wave: parseWaveId(src.wave ?? src.currentWave, filled),
    foundingFilled: num(src.foundingFilled, Math.min(filled, foundingMax)),
    foundingMax,
  };
}

function parseCheckout(body: unknown): NominateCheckout {
  const src = rec(body);
  const kind = src.kind === "stallion_slot" || src.kind === "sustaining" ? src.kind : "offspring";
  return {
    stub: bool(src.stub, true),
    kind,
    slotId: str(src.slotId) || undefined,
    applicationId: str(src.applicationId) || undefined,
    nominationId: str(src.nominationId) || undefined,
    paymentId: str(src.paymentId),
    paymentIntentId: str(src.paymentIntentId),
    checkoutUrl: src.checkoutUrl == null || src.checkoutUrl === "" ? null : str(src.checkoutUrl),
    eSignUrl: str(src.eSignUrl),
    envelopeId: str(src.envelopeId),
    amount: num(src.amount),
    maxStallionSlots: src.maxStallionSlots == null ? undefined : num(src.maxStallionSlots),
    sustainingFee: src.sustainingFee == null ? undefined : num(src.sustainingFee),
    sustaining: src.sustaining && typeof src.sustaining === "object" ? parseCheckout(src.sustaining) : null,
    pendingRegistration: src.pendingRegistration == null ? undefined : bool(src.pendingRegistration),
    subscription: src.subscription == null ? undefined : bool(src.subscription),
    status: str(src.status, "pending_payment"),
  };
}

export function parseNominateResponse(body: unknown): NominateResponse {
  const src = rec(body);
  if (bool(src.waitlisted)) {
    return {
      waitlisted: true,
      kind: "stallion_slot",
      waitlistId: str(src.waitlistId),
      filled: num(src.filled),
      max: num(src.max, MAX_STALLION_SLOTS),
      waitlistCount: num(src.waitlistCount),
      status: "waitlisted",
    };
  }
  return parseCheckout(body);
}

export function parseOwnershipStatus(value: unknown, fallback: OwnershipStatus = "pending_verification"): OwnershipStatus {
  const raw = str(value);
  return isOwnershipStatus(raw) ? raw : fallback;
}

function parsePayoutStatus(value: unknown): PayoutHorseRow["payoutStatus"] {
  if (value === "locked" || value === "disbursed" || value === "pending_verification") return value;
  return "provisional";
}

function parseStakeholder(value: unknown): PayoutStakeholder | null {
  const row = rec(value);
  const role = str(row.role);
  if (role !== "owner" && role !== "breeder" && role !== "stallion" && role !== "trainer" && role !== "jockey") return null;
  const amount = num(row.amount);
  return {
    role,
    amount,
    projectedAmount: row.projectedAmount == null ? amount : num(row.projectedAmount),
    disbursedAmount: num(row.disbursedAmount),
    userId: str(row.userId) || null,
    connectStatus: str(row.connectStatus, "not_configured"),
    w9Status: str(row.w9Status, "not_started"),
    stripeAccountId: str(row.stripeAccountId) || null,
    ownershipStatus: parseOwnershipStatus(row.ownershipStatus ?? row.ownership_status),
    payoutHold: str(row.payoutHold ?? row.payout_hold) || null,
  };
}

export function parsePayoutLedger(body: unknown, fallbackQuarter: string): PayoutLedger {
  const src = rec(body);
  const horses: PayoutHorseRow[] = Array.isArray(src.horses)
    ? src.horses
        .map((item) => {
          const row = rec(item);
          const divisionRaw = str(row.division);
          return {
            payoutId: str(row.payoutId),
            quarter: str(row.quarter, fallbackQuarter),
            division: isChallengeDivision(divisionRaw) ? divisionRaw : "2YO_CG",
            horseId: str(row.horseId),
            horseName: str(row.horseName),
            rank: num(row.rank),
            totalAward: num(row.totalAward),
            projectedAmount: row.projectedAmount == null ? num(row.totalAward) : num(row.projectedAmount),
            disbursedAmount: num(row.disbursedAmount),
            payoutStatus: parsePayoutStatus(row.payoutStatus),
            stakeholders: Array.isArray(row.stakeholders)
              ? row.stakeholders.map(parseStakeholder).filter((card): card is PayoutStakeholder => !!card)
              : [],
          } satisfies PayoutHorseRow;
        })
        .filter((row) => row.horseId && row.horseName)
    : [];
  return {
    quarter: str(src.quarter, fallbackQuarter),
    horses,
  };
}

export function parseChallengeConfig(body: unknown): ChallengeConfig {
  const src = rec(body);
  return {
    maxStallionSlots: num(src.maxStallionSlots, MAX_STALLION_SLOTS),
    foundingStallionSlots: num(src.foundingStallionSlots ?? src.foundingWaveSlots ?? src.maxStallionSlots, MAX_STALLION_SLOTS),
    uncappedStallions: src.uncappedStallions == null ? true : bool(src.uncappedStallions, true),
    stallionAnnualFee: num(src.stallionAnnualFee, DEFAULT_WAVE_FEES.foundingTier3Fee),
    earlyFoundingFee: num(src.earlyFoundingFee ?? src.founding1Fee ?? src.foundingWaveFee ?? src.early_founding_fee, DEFAULT_WAVE_FEES.earlyFoundingFee),
    foundingTier2Fee: num(src.foundingTier2Fee ?? src.founding2Fee ?? src.founding_tier2_fee, DEFAULT_WAVE_FEES.foundingTier2Fee),
    foundingTier3Fee: num(src.foundingTier3Fee ?? src.founding3Fee ?? src.founding_tier3_fee, DEFAULT_WAVE_FEES.foundingTier3Fee),
    growthWaveFee: num(src.growthWaveFee ?? src.growth_wave_fee, DEFAULT_WAVE_FEES.growthWaveFee),
    openWaveFee: num(src.openWaveFee ?? src.open_wave_fee, DEFAULT_WAVE_FEES.openWaveFee),
    smallBookMultiplier: num(src.smallBookMultiplier, DEFAULT_WAVE_FEES.smallBookMultiplier),
    midBookMultiplier: num(src.midBookMultiplier, DEFAULT_WAVE_FEES.midBookMultiplier),
    commercialBookMultiplier: num(src.commercialBookMultiplier, DEFAULT_WAVE_FEES.commercialBookMultiplier),
    weanlingFee: num(src.weanlingFee, 700),
    yearlingFee: num(src.yearlingFee, 700),
    twoYoEntryFee: num(src.twoYoEntryFee, 1000),
    quarterlySustainingFee: num(src.quarterlySustainingFee, 500),
    pursePoolSplit: num(src.pursePoolSplit ?? src.bonusPoolPct ?? src.bonus_pool_pct, 80),
    adminReserveSplit: num(src.adminReserveSplit ?? src.adminReservePct ?? src.admin_reserve_pct, 20),
    ownerPayoutPct: num(src.ownerPayoutPct, 80),
    breederPayoutPct: num(src.breederPayoutPct, 10),
    stallionPayoutPct: num(src.stallionPayoutPct, 10),
    trainerPayoutPct: num(src.trainerPayoutPct),
    jockeyPayoutPct: num(src.jockeyPayoutPct),
    activeQuarter: str(src.activeQuarter),
    excludedStates: parseExcludedStates(src.excludedStates ?? src.excluded_states),
    activeRulesVersion: str(src.activeRulesVersion ?? src.active_rules_version, "2026-v1").trim() || "2026-v1",
  };
}

export function parseExcludedStates(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const states = new Set<string>();
  for (const item of value) {
    const code = str(item).trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code)) states.add(code);
  }
  return [...states];
}

function parseAuditEvent(value: unknown): VerificationAuditEvent | null {
  const row = rec(value);
  const action = str(row.action);
  if (!action) return null;
  return {
    at: str(row.at),
    actorUserId: str(row.actorUserId ?? row.actor_user_id) || null,
    action,
    notes: str(row.notes) || null,
  };
}

export function parseOwnershipVerification(value: unknown): OwnershipVerification | null {
  const row = rec(value);
  const id = str(row.id);
  const role = str(row.role);
  const proof = str(row.proofDocumentType ?? row.proof_document_type);
  if (!id || !isOwnershipRole(role) || !isProofDocumentType(proof)) return null;
  const statusRaw = str(row.verificationStatus ?? row.verification_status, "pending_verification");
  const verificationStatus: OwnershipStatus =
    statusRaw === "verified" || statusRaw === "rejected" ? statusRaw : "pending_verification";
  return {
    id,
    claimantUserId: str(row.claimantUserId ?? row.claimant_user_id),
    horseId: str(row.horseId ?? row.horse_id) || null,
    stallionSlotId: str(row.stallionSlotId ?? row.stallion_slot_id) || null,
    role,
    proofDocumentType: proof as ProofDocumentType,
    documentReference: str(row.documentReference ?? row.document_reference),
    legalEntityName: str(row.legalEntityName ?? row.legal_entity_name) || null,
    raceRecordMatchStatus: str(row.raceRecordMatchStatus ?? row.race_record_match_status, "unmatched"),
    verificationStatus,
    reviewerId: str(row.reviewerId ?? row.reviewer_id) || null,
    reviewedAt: str(row.reviewedAt ?? row.reviewed_at) || null,
    reviewNotes: str(row.reviewNotes ?? row.review_notes) || null,
    auditTrail: Array.isArray(row.auditTrail ?? row.audit_trail)
      ? ((row.auditTrail ?? row.audit_trail) as unknown[]).map(parseAuditEvent).filter((item): item is VerificationAuditEvent => !!item)
      : [],
    createdAt: str(row.createdAt ?? row.created_at),
    updatedAt: str(row.updatedAt ?? row.updated_at),
  };
}

export function parseVerificationList(body: unknown): VerificationList {
  const src = rec(body);
  const rows = Array.isArray(src.verifications) ? src.verifications : Array.isArray(body) ? body : [];
  return {
    status: str(src.status) || undefined,
    verifications: rows.map(parseOwnershipVerification).filter((row): row is OwnershipVerification => !!row),
  };
}

export function parseVerificationResult(body: unknown): OwnershipVerification | null {
  const src = rec(body);
  return parseOwnershipVerification(src.verification ?? body);
}

function parseAgeCategory(value: unknown): AgeCategory | null {
  const raw = str(value);
  if (raw === "weanling" || raw === "yearling" || raw === "2yo" || raw === "3yo" || raw === "4yo_plus") return raw;
  return null;
}

function parseCatalogHorse(value: unknown): NominationCatalogHorse | null {
  const row = rec(value);
  const horseId = str(row.horseId);
  const horseName = str(row.horseName);
  if (!horseId || !horseName) return null;
  return {
    horseId,
    horseName,
    foalYear: row.foalYear == null ? null : num(row.foalYear),
    sex: str(row.sex) || null,
    breed: parseHorseBreed(row),
    registrationNumber: str(row.registrationNumber) || null,
    damName: str(row.damName) || null,
    sireName: str(row.sireName) || null,
    damSire: firstStr(row, ["damSire", "damSireName", "dam_sire", "broodmareSire", "damsire"]) || null,
    ageCategory: parseAgeCategory(row.ageCategory),
    alreadyNominated: bool(row.alreadyNominated),
    eligibleToNominate: bool(row.eligibleToNominate, !bool(row.alreadyNominated)),
  };
}

function parseCatalogSlot(value: unknown): NominationCatalogSlot | null {
  const row = rec(value);
  const sireSlotId = str(row.sireSlotId) || str(row.id);
  const stallionName = str(row.stallionName);
  if (!sireSlotId || !stallionName) return null;
  return {
    id: str(row.id, sireSlotId),
    sireSlotId,
    stallionName,
    equibaseSireId: str(row.equibaseSireId) || null,
    sireId: str(row.sireId) || str(row.equibaseSireId) || null,
    status: str(row.status, "active"),
  };
}

export function parseNominationCatalog(body: unknown, fallbackQuarter: string): NominationCatalog {
  const src = rec(body);
  return {
    quarter: str(src.quarter, fallbackQuarter),
    horses: Array.isArray(src.horses)
      ? src.horses.map(parseCatalogHorse).filter((horse): horse is NominationCatalogHorse => !!horse)
      : [],
    slots: Array.isArray(src.slots)
      ? src.slots.map(parseCatalogSlot).filter((slot): slot is NominationCatalogSlot => !!slot)
      : [],
  };
}

function parseBarnRow(value: unknown, fallbackDivision?: ChallengeDivision): BarnDivisionStanding | null {
  if (!value || typeof value !== "object") return null;
  const row = rec(value);
  const divisionRaw = str(row.division, fallbackDivision);
  if (!isChallengeDivision(divisionRaw)) return null;
  return {
    division: divisionRaw,
    horseId: str(row.horseId) || null,
    horseName: str(row.horseName) || null,
    rank: row.rank == null ? null : num(row.rank),
    totalPoints: num(row.totalPoints),
    pointsNeededForTop10: row.pointsNeededForTop10 == null ? null : num(row.pointsNeededForTop10),
    pointsToNextTier: row.pointsToNextTier == null ? null : num(row.pointsToNextTier),
  };
}

export function parseMyBarn(body: unknown, fallbackQuarter: string): MyBarnResponse {
  const src = rec(body);
  const divisions = Array.isArray(src.divisions)
    ? src.divisions.map((item) => parseBarnRow(item)).filter((row): row is BarnDivisionStanding => !!row)
    : [];
  return {
    quarter: str(src.quarter, fallbackQuarter),
    top: parseBarnRow(src.top),
    divisions,
  };
}

export function parseChallengeSignature(value: unknown): ChallengeSignature | null {
  const row = rec(value);
  const id = str(row.id);
  const documentType = uiSignatureDocumentType(str(row.documentType ?? row.document_type));
  const method = liveSignatureMethod(row.method ?? row.signatureMethod ?? row.signature_method);
  const signerLegalName = str(row.signerLegalName ?? row.signer_legal_name ?? row.signerName ?? row.signer_name);
  if (!id || !documentType || !method || !isSignatureMethod(method) || !signerLegalName) return null;
  return {
    id,
    documentType,
    documentVersion: str(row.documentVersion ?? row.document_version, "2026-v1"),
    documentHash: str(row.documentHash ?? row.document_hash) || null,
    signerLegalName,
    method,
    signedAt: str(row.signedAt ?? row.signed_at),
    esignConsent: bool(row.esignConsent ?? row.esign_consent ?? row.consentAccepted ?? row.consent_accepted, true),
  };
}

export function parseChallengeSignatureList(body: unknown): ChallengeSignatureList {
  const src = rec(body);
  const rows = Array.isArray(src.signatures) ? src.signatures : Array.isArray(body) ? body : [];
  return {
    signatures: rows.map(parseChallengeSignature).filter((row): row is ChallengeSignature => !!row),
  };
}

export function parseChallengeSignatureResult(body: unknown): ChallengeSignature | null {
  const src = rec(body);
  return parseChallengeSignature(src.signature ?? body);
}

export function parseChallengeW9(value: unknown): ChallengeW9 | null {
  const row = rec(value);
  const id = str(row.id);
  const legalName = str(row.legalName ?? row.legal_name);
  const taxClassification = str(row.taxClassification ?? row.tax_classification);
  const tinType = str(row.tinType ?? row.tin_type);
  const tinLast4 = str(row.tinLast4 ?? row.tin_last4);
  if (!id || !legalName || !isW9TaxClassification(taxClassification) || !isW9TinType(tinType) || !/^\d{4}$/.test(tinLast4)) {
    return null;
  }
  const llcRaw = str(row.llcTaxClass ?? row.llc_tax_class);
  return {
    id,
    claimantUserId: str(row.claimantUserId ?? row.claimant_user_id),
    legalName,
    businessName: str(row.businessName ?? row.business_name) || null,
    taxClassification,
    llcTaxClass: isW9LlcTaxClass(llcRaw) ? llcRaw : null,
    addressLine1: str(row.addressLine1 ?? row.address_line1),
    city: str(row.city),
    state: str(row.state).toUpperCase(),
    postalCode: str(row.postalCode ?? row.postal_code),
    tinType,
    tinLast4,
    signatureId: str(row.signatureId ?? row.signature_id) || null,
    status: normalizeW9Status(str(row.status, "pending_review")),
    submittedAt: str(row.submittedAt ?? row.submitted_at) || null,
    reviewerId: str(row.reviewerId ?? row.reviewer_id) || null,
    reviewedAt: str(row.reviewedAt ?? row.reviewed_at) || null,
    reviewNotes: str(row.reviewNotes ?? row.review_notes) || null,
  };
}

export function parseChallengeW9Me(body: unknown): ChallengeW9 | null {
  const src = rec(body);
  if (src.w9 == null && !str(src.id)) return null;
  return parseChallengeW9(src.w9 ?? body);
}

export function parseChallengeW9List(body: unknown): ChallengeW9List {
  const src = rec(body);
  const rows = Array.isArray(src.submissions) ? src.submissions : Array.isArray(src.w9s) ? src.w9s : Array.isArray(body) ? body : [];
  return {
    status: str(src.status) || undefined,
    submissions: rows.map(parseChallengeW9).filter((row): row is ChallengeW9 => !!row),
  };
}

export function parseChallengeW9Result(body: unknown): ChallengeW9 | null {
  const src = rec(body);
  return parseChallengeW9(src.w9 ?? body);
}

function isActivityKind(value: string): value is ChallengeActivityKind {
  return (ACTIVITY_KINDS as readonly string[]).includes(value);
}

export function parseActivityEvent(value: unknown): ChallengeActivityEvent | null {
  const row = rec(value);
  const kindRaw = str(row.kind ?? row.type);
  const kind = isActivityKind(kindRaw) ? kindRaw : null;
  const message = str(row.message ?? row.text ?? row.summary);
  if (!kind || !message) return null;
  return {
    id: str(row.id, `${kind}-${str(row.createdAt ?? row.created_at)}`),
    kind,
    message,
    createdAt: str(row.createdAt ?? row.created_at),
    poolDelta: num(row.poolDelta ?? row.pool_delta ?? row.bonusPoolDelta),
  };
}

export function parseActivityFeed(body: unknown): ChallengeActivityFeed {
  const src = rec(body);
  const rows = Array.isArray(src.events) ? src.events : Array.isArray(src.activity) ? src.activity : Array.isArray(body) ? body : [];
  return {
    events: rows.map(parseActivityEvent).filter((row): row is ChallengeActivityEvent => !!row),
  };
}

export const PRICING_QUOTE_LOAD_ERROR = "Couldn't load price, try again";

function optionalNum(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function firstOptionalNum(...values: unknown[]): number | undefined {
  for (const value of values) {
    const next = optionalNum(value);
    if (next != null) return next;
  }
  return undefined;
}

function parseBookSize(value: unknown, maresBred: number): BookSizeId {
  if (value === "small" || value === "commercial" || value === "mid") return value;
  return bookSizeFromMares(maresBred);
}

function scheduleBookMultiplier(bookSize: BookSizeId, src: Record<string, unknown>, schedule: Record<string, unknown>): number | undefined {
  if (bookSize === "small") return firstOptionalNum(src.smallBookMultiplier, src.small_book_multiplier, schedule.smallBookMultiplier, schedule.small_book_multiplier);
  if (bookSize === "commercial") {
    return firstOptionalNum(src.commercialBookMultiplier, src.commercial_book_multiplier, schedule.commercialBookMultiplier, schedule.commercial_book_multiplier);
  }
  return firstOptionalNum(src.midBookMultiplier, src.mid_book_multiplier, schedule.midBookMultiplier, schedule.mid_book_multiplier);
}

export function pricingQuoteHasPrice(quote: Pick<PricingQuote, "amount"> | null | undefined): boolean {
  return Boolean(quote && Number.isFinite(quote.amount) && quote.amount > 0);
}

export function parsePricingQuote(body: unknown): PricingQuote {
  const src = rec(body);
  const schedule = rec(src.feeSchedule ?? src.fee_schedule);
  const maresBred = num(src.maresBred ?? src.mares_bred ?? src.maresBredPerYear ?? src.mares_bred_per_year, 40);
  const slotNumber = num(src.slotNumber ?? src.slot_number, 1);
  const wave = parseWaveId(src.wave ?? src.waveTier ?? src.wave_tier ?? src.currentWave ?? src.current_wave, Math.max(0, slotNumber - 1));
  const bookSize = parseBookSize(src.bookSize ?? src.book_size, maresBred);
  const bookMultiplier = firstOptionalNum(src.bookMultiplier, src.book_multiplier, scheduleBookMultiplier(bookSize, src, schedule)) ?? 1;
  const listedBaseFee = firstOptionalNum(src.waveBaseFee, src.wave_base_fee, src.baseFee, src.base_fee);
  const listedAmount = firstOptionalNum(src.annualFee, src.annual_fee, src.amount, src.fee, src.quote);
  const computedAmount =
    listedBaseFee != null && listedBaseFee > 0 && bookMultiplier > 0 ? Math.round(listedBaseFee * bookMultiplier) : undefined;
  const amount = listedAmount ?? computedAmount ?? 0;
  const baseFee = listedBaseFee ?? (bookMultiplier > 0 && amount > 0 ? Math.round(amount / bookMultiplier) : 0);
  const foundingRenewalLock = bool(
    src.foundingRenewalLock ?? src.founding_renewal_lock ?? src.isFoundingSlot ?? src.is_founding_slot,
    wave === "early_founding" || wave === "founding_tier2" || wave === "founding_tier3",
  );
  const lockedRenewalFee =
    firstOptionalNum(src.lockedRenewalFee, src.locked_renewal_fee) ?? (foundingRenewalLock ? amount : 0);
  const openWaveFee = firstOptionalNum(src.openWaveFee, src.open_wave_fee, schedule.openWaveFee, schedule.open_wave_fee);
  const openWaveAmount =
    firstOptionalNum(src.openWaveAmount, src.open_wave_amount) ??
    (openWaveFee != null && openWaveFee > 0 ? Math.round(openWaveFee * bookMultiplier) : 0);
  const renewalSavings =
    firstOptionalNum(src.renewalSavings, src.renewal_savings) ??
    (foundingRenewalLock ? Math.max(0, openWaveAmount - amount) : 0);
  if (!pricingQuoteHasPrice({ amount })) {
    throw new Error(PRICING_QUOTE_LOAD_ERROR);
  }
  return {
    role: "stallion",
    maresBred,
    slotNumber,
    wave,
    waveLabel: str(src.waveLabel ?? src.wave_label, waveLabel(wave)),
    bookSize,
    bookMultiplier,
    baseFee,
    amount,
    foundingRenewalLock,
    lockedRenewalFee,
    openWaveAmount,
    renewalSavings,
    earlyFoundingSlotsLeft: num(src.earlyFoundingSlotsLeft ?? src.early_founding_slots_left, earlyFoundingSlotsLeft(Math.max(0, slotNumber - 1))),
  };
}

export function parseMyStallionSlot(value: unknown): MyStallionSlot | null {
  const row = rec(value);
  const slotId = str(row.slotId ?? row.id ?? row.sireSlotId);
  const stallionName = str(row.stallionName ?? row.stallion_name);
  if (!slotId || !stallionName) return null;
  const slotNumber = num(row.slotNumber ?? row.slot_number, 0);
  const wave = isSlotWaveId(str(row.wave)) ? (str(row.wave) as MyStallionSlot["wave"]) : waveForFilledCount(Math.max(0, slotNumber - 1));
  const breedRaw = str(row.breed);
  return {
    slotId,
    slotNumber,
    stallionName,
    equibaseSireId: str(row.equibaseSireId ?? row.equibase_sire_id),
    breed: isChallengeBreed(breedRaw) ? breedRaw : "",
    wave,
    lockedRenewalFee: num(row.lockedRenewalFee ?? row.locked_renewal_fee),
    maresBred: num(row.maresBred ?? row.mares_bred),
    swapsUsed: num(row.swapsUsed ?? row.swaps_used),
    swapsAllowed: num(row.swapsAllowed ?? row.swaps_allowed, 1),
    status: str(row.status, "active"),
  };
}

export function parseMyStallionSlots(body: unknown): MyStallionSlotList {
  const src = rec(body);
  const rows = Array.isArray(src.slots) ? src.slots : Array.isArray(body) ? body : [];
  return {
    slots: rows.map(parseMyStallionSlot).filter((row): row is MyStallionSlot => !!row),
  };
}
