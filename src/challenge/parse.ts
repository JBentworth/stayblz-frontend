import { asRaceClass, pointBreakdown } from "./points";
import type {
  ChallengeBadge,
  ChallengeDivision,
  ChallengeFees,
  HorseChallengeProfile,
  LastRace,
  LeaderboardHorse,
  LeaderboardResponse,
  NominateResponse,
  NominationCatalog,
  PayoutLedger,
  PoolSummary,
  RaceLogEntry,
  StakeholderLedgerCard,
  WaitlistResponse,
} from "./types";
import { CHALLENGE_BADGES, isChallengeDivision } from "./types";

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

export function parsePoolSummary(body: unknown): PoolSummary {
  const src = rec(body);
  return {
    quarter: str(src.quarter),
    grossInflows: num(src.grossInflows),
    bonusPool: num(src.bonusPool),
    adminReserve: num(src.adminReserve),
    pursePoolSplit: num(src.pursePoolSplit, 70),
    adminReserveSplit: num(src.adminReserveSplit, 30),
    activeStallionSlots: num(src.activeStallionSlots),
    maxStallionSlots: num(src.maxStallionSlots, 60),
    daysRemaining: num(src.daysRemaining),
    quarterStartsOn: str(src.quarterStartsOn),
    quarterEndsOn: str(src.quarterEndsOn),
  };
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
    sex: str(row.sex),
    foalYear: num(row.foalYear),
    totalPoints: num(row.totalPoints),
    starts: num(row.starts),
    wins: num(row.wins),
    lastRace: parseLastRace(row.lastRace),
    badges: parseBadges(row.badges),
    projectedPayout: num(row.projectedPayout),
    pointsToNextTier: num(row.pointsToNextTier),
    eligible: bool(row.eligible),
    qtrSustainingPaid: bool(row.qtrSustainingPaid),
  };
}

export function parseLeaderboard(body: unknown, fallbackDivision: ChallengeDivision, fallbackQuarter: string): LeaderboardResponse {
  const src = rec(body);
  const divisionRaw = str(src.division, fallbackDivision);
  const horses = Array.isArray(src.horses) ? src.horses.map(parseHorse).filter((horse): horse is LeaderboardHorse => !!horse) : [];
  return {
    quarter: str(src.quarter, fallbackQuarter),
    division: isChallengeDivision(divisionRaw) ? divisionRaw : fallbackDivision,
    bonusPool: num(src.bonusPool),
    horses,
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
  const pointsAwarded = num(row.pointsAwarded);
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

export function parseHorseProfile(body: unknown, fallbackQuarter: string): HorseChallengeProfile | null {
  const src = rec(body);
  const horseId = str(src.horseId);
  const horseName = str(src.horseName);
  const divisionRaw = str(src.division);
  if (!horseId || !horseName || !isChallengeDivision(divisionRaw)) return null;
  const races = Array.isArray(src.races) ? src.races.map(parseRace).filter((race): race is RaceLogEntry => !!race) : [];
  const status = str(src.nominationStatus, "eligible");
  return {
    horseId,
    horseName,
    sireName: str(src.sireName),
    damName: str(src.damName),
    quarter: str(src.quarter, fallbackQuarter),
    division: divisionRaw,
    rank: src.rank == null ? null : num(src.rank),
    totalPoints: num(src.totalPoints),
    starts: num(src.starts, races.length),
    wins: num(src.wins),
    badges: parseBadges(src.badges),
    projectedPayout: num(src.projectedPayout),
    pointsToNextTier: num(src.pointsToNextTier),
    eligible: bool(src.eligible),
    qtrSustainingPaid: bool(src.qtrSustainingPaid, true),
    nominationStatus: status === "pending_reg" || status === "lapsed" || status === "late_buy_in" ? status : "eligible",
    races,
  };
}

export function parseNominateResponse(body: unknown): NominateResponse {
  const src = rec(body);
  return {
    stub: bool(src.stub, true),
    kind: src.kind === "stallion_slot" ? "stallion_slot" : "offspring",
    applicationId: str(src.applicationId) || undefined,
    nominationId: str(src.nominationId) || undefined,
    paymentIntentId: str(src.paymentIntentId),
    eSignUrl: str(src.eSignUrl),
    checkoutUrl: str(src.checkoutUrl) || undefined,
    amount: num(src.amount),
    maxStallionSlots: src.maxStallionSlots == null ? undefined : num(src.maxStallionSlots),
    sustainingFee: src.sustainingFee == null ? undefined : num(src.sustainingFee),
    pendingRegistration: src.pendingRegistration == null ? undefined : bool(src.pendingRegistration),
    status: str(src.status, "pending_payment"),
  };
}

export function parseWaitlistResponse(body: unknown): WaitlistResponse {
  const src = rec(body);
  return {
    waitlistId: str(src.waitlistId),
    status: "waitlisted",
    position: num(src.position, 1),
  };
}

export function parseFees(value: unknown): ChallengeFees {
  const src = rec(value);
  return {
    stallionAnnualFee: num(src.stallionAnnualFee, 5000),
    weanlingFee: num(src.weanlingFee, 700),
    yearlingFee: num(src.yearlingFee, 700),
    twoYoEntryFee: num(src.twoYoEntryFee, 1000),
    quarterlySustainingFee: num(src.quarterlySustainingFee, 500),
    ownerPayoutPct: num(src.ownerPayoutPct, 80),
    breederPayoutPct: num(src.breederPayoutPct, 10),
    stallionPayoutPct: num(src.stallionPayoutPct, 10),
    trainerPayoutPct: num(src.trainerPayoutPct, 0),
    jockeyPayoutPct: num(src.jockeyPayoutPct, 0),
  };
}

export function parseNominationCatalog(body: unknown): NominationCatalog {
  const src = rec(body);
  const slots = Array.isArray(src.slots)
    ? src.slots.map((item) => {
        const row = rec(item);
        return {
          sireSlotId: str(row.sireSlotId),
          stallionName: str(row.stallionName),
          equibaseSireId: str(row.equibaseSireId),
          slotNumber: num(row.slotNumber),
          status: row.status === "grace_period" || row.status === "inactive" ? row.status : "active",
        } as const;
      }).filter((slot) => slot.sireSlotId && slot.stallionName)
    : [];
  const horses = Array.isArray(src.horses)
    ? src.horses.map((item) => {
        const row = rec(item);
        const age = str(row.ageCategory, "2yo");
        return {
          horseId: str(row.horseId),
          horseName: str(row.horseName),
          damName: str(row.damName),
          foalYear: num(row.foalYear),
          ageCategory: age === "weanling" || age === "yearling" || age === "3yo" || age === "4yo_plus" ? age : "2yo",
        } as const;
      }).filter((horse) => horse.horseId && horse.horseName)
    : [];
  return {
    fees: parseFees(src.fees),
    slots,
    horses,
    activeStallionSlots: num(src.activeStallionSlots),
    maxStallionSlots: num(src.maxStallionSlots, 60),
  };
}

function parseStakeholder(value: unknown): StakeholderLedgerCard | null {
  const row = rec(value);
  const role = str(row.role);
  if (role !== "owner" && role !== "breeder" && role !== "stallion" && role !== "trainer" && role !== "jockey") return null;
  const onboard = (raw: unknown): StakeholderLedgerCard["w9Status"] =>
    raw === "pending" || raw === "complete" ? raw : "not_started";
  return {
    role,
    label: str(row.label, role),
    payoutPct: num(row.payoutPct),
    optional: bool(row.optional),
    projectedAmount: num(row.projectedAmount),
    disbursedAmount: num(row.disbursedAmount),
    w9Status: onboard(row.w9Status),
    stripeConnectStatus: onboard(row.stripeConnectStatus),
  };
}

export function parsePayoutLedger(body: unknown, fallbackQuarter: string): PayoutLedger {
  const src = rec(body);
  const status = str(src.payoutStatus, "provisional");
  return {
    quarter: str(src.quarter, fallbackQuarter),
    payoutStatus: status === "locked" || status === "disbursed" ? status : "provisional",
    stakeholders: Array.isArray(src.stakeholders)
      ? src.stakeholders.map(parseStakeholder).filter((card): card is StakeholderLedgerCard => !!card)
      : [],
    horses: Array.isArray(src.horses)
      ? src.horses.map((item) => {
          const row = rec(item);
          const divisionRaw = str(row.division);
          return {
            horseId: str(row.horseId),
            horseName: str(row.horseName),
            division: isChallengeDivision(divisionRaw) ? divisionRaw : "2YO_CG",
            rank: num(row.rank),
            totalAward: num(row.totalAward),
            ownerShare: num(row.ownerShare),
            breederShare: num(row.breederShare),
            stallionShare: num(row.stallionShare),
            trainerShare: num(row.trainerShare),
            jockeyShare: num(row.jockeyShare),
            payoutStatus: row.payoutStatus === "locked" || row.payoutStatus === "disbursed" ? row.payoutStatus : "provisional",
          } as const;
        }).filter((row) => row.horseId && row.horseName)
      : [],
  };
}
