/** Supreme Q Racing Challenge — camelCase contract from stayblz-backend PR #300. */

export const CHALLENGE_DIVISIONS = ["2YO_CG", "2YO_F", "3YO_OPEN", "OLDER_3PLUS"] as const;
export type ChallengeDivision = (typeof CHALLENGE_DIVISIONS)[number];

export const DIVISION_LABELS: Record<ChallengeDivision, string> = {
  "2YO_CG": "2YO C&G",
  "2YO_F": "2YO Fillies",
  "3YO_OPEN": "3YO Open",
  OLDER_3PLUS: "Older 3+",
};

export const RACE_CLASSES = ["Maiden", "Claiming", "Allowance", "Trial", "Stakes", "Graded"] as const;
export type RaceClass = (typeof RACE_CLASSES)[number];

export const CHALLENGE_BADGES = [
  "Hot Streak",
  "Track Record",
  "Stakes Winner",
  "Eligible",
  "Pending Sustaining Fee",
] as const;
export type ChallengeBadge = (typeof CHALLENGE_BADGES)[number];

export type NominationStatus = "pending_reg" | "eligible" | "lapsed" | "late_buy_in";
export type AgeCategory = "weanling" | "yearling" | "2yo" | "3yo" | "4yo_plus";

export type JockeySilk = {
  primary: string;
  secondary: string;
  pattern: "solid" | "halves" | "stripes" | "sash" | "hoops";
};

/** GET /api/challenge/leaderboard horse.lastRace */
export type LastRace = {
  date: string;
  trackCode: string;
  trackName: string | null;
  finishPosition: number;
  raceClass: string | null;
};

/** GET /api/challenge/pool-summary */
export type PoolSummary = {
  quarter: string;
  grossInflows: number;
  bonusPool: number;
  adminReserve: number;
  pursePoolSplit: number;
  adminReserveSplit: number;
  activeStallionSlots: number;
  maxStallionSlots: number;
  daysRemaining: number;
  quarterStartsOn: string;
  quarterEndsOn: string;
};

/** GET /api/challenge/leaderboard horses[] */
export type LeaderboardHorse = {
  rank: number;
  rankDelta: number;
  horseId: string;
  horseName: string;
  sireName: string;
  damName: string;
  sex: string;
  foalYear: number;
  totalPoints: number;
  starts: number;
  wins: number;
  lastRace: LastRace | null;
  badges: ChallengeBadge[];
  projectedPayout: number;
  pointsToNextTier: number;
  eligible: boolean;
  qtrSustainingPaid: boolean;
};

export type LeaderboardResponse = {
  quarter: string;
  division: ChallengeDivision;
  bonusPool: number;
  horses: LeaderboardHorse[];
};

/** Frontend-only barn standing. Backend PR #300 does not send myBarn. */
export type MyBarnStanding = {
  horseId: string;
  horseName: string;
  rank: number;
  totalPoints: number;
  pointsNeededForTop10: number;
  division: ChallengeDivision;
};

/**
 * Horse race log is a Stage 2 drawer need. Backend PR #300 has no horse-profile route yet,
 * so mock mode serves this camelCase shape and live mode falls back to the leaderboard row.
 */
export type RaceLogEntry = {
  id: string;
  trackCode: string;
  trackName: string;
  date: string;
  raceClass: RaceClass;
  finishPosition: number;
  fieldSize: number;
  officialEarnings: number;
  speedIndex: number | null;
  pointsAwarded: number;
  basePoints: number;
  classMultiplier: number;
  fieldBonus: number;
  breakdown: string;
  chartPdfUrl: string | null;
  replayUrl: string | null;
  isDisqualified: boolean;
  counted: boolean;
};

export type HorseChallengeProfile = {
  horseId: string;
  horseName: string;
  sireName: string;
  damName: string;
  quarter: string;
  division: ChallengeDivision;
  rank: number | null;
  totalPoints: number;
  starts: number;
  wins: number;
  badges: ChallengeBadge[];
  projectedPayout: number;
  pointsToNextTier: number;
  eligible: boolean;
  qtrSustainingPaid: boolean;
  nominationStatus: NominationStatus;
  races: RaceLogEntry[];
};

/** POST /api/challenge/nominate request — matches backend stubNominate. */
export type NominateRequest =
  | {
      kind: "stallion_slot";
      stallionName: string;
      equibaseSireId: string;
    }
  | {
      kind: "offspring";
      horseId: string;
      sireSlotId: string;
      damName: string;
      foalYear: number;
      ageCategory: AgeCategory;
      registrationNumber?: string;
      autoPaySustaining?: boolean;
    };

/** POST /api/challenge/nominate response. checkoutUrl is a frontend guess until Stage 3 lands. */
export type NominateResponse = {
  stub: boolean;
  kind: "stallion_slot" | "offspring";
  applicationId?: string;
  nominationId?: string;
  paymentIntentId: string;
  eSignUrl: string;
  checkoutUrl?: string;
  amount: number;
  maxStallionSlots?: number;
  sustainingFee?: number;
  pendingRegistration?: boolean;
  status: string;
};

export type WaitlistRequest = {
  stallionName: string;
  equibaseSireId: string;
};

export type WaitlistResponse = {
  waitlistId: string;
  status: "waitlisted";
  position: number;
};

export type ChallengeFees = {
  stallionAnnualFee: number;
  weanlingFee: number;
  yearlingFee: number;
  twoYoEntryFee: number;
  quarterlySustainingFee: number;
  ownerPayoutPct: number;
  breederPayoutPct: number;
  stallionPayoutPct: number;
  trainerPayoutPct: number;
  jockeyPayoutPct: number;
};

export type StallionSlotOption = {
  sireSlotId: string;
  stallionName: string;
  equibaseSireId: string;
  slotNumber: number;
  status: "active" | "grace_period" | "inactive";
};

export type NominationHorseOption = {
  horseId: string;
  horseName: string;
  damName: string;
  foalYear: number;
  ageCategory: AgeCategory;
};

export type NominationCatalog = {
  fees: ChallengeFees;
  slots: StallionSlotOption[];
  horses: NominationHorseOption[];
  activeStallionSlots: number;
  maxStallionSlots: number;
};

export type OnboardingStatus = "not_started" | "pending" | "complete";

export type StakeholderRole = "owner" | "breeder" | "stallion" | "trainer" | "jockey";

export type StakeholderLedgerCard = {
  role: StakeholderRole;
  label: string;
  payoutPct: number;
  optional: boolean;
  projectedAmount: number;
  disbursedAmount: number;
  w9Status: OnboardingStatus;
  stripeConnectStatus: OnboardingStatus;
};

export type PayoutHorseRow = {
  horseId: string;
  horseName: string;
  division: ChallengeDivision;
  rank: number;
  totalAward: number;
  ownerShare: number;
  breederShare: number;
  stallionShare: number;
  trainerShare: number;
  jockeyShare: number;
  payoutStatus: "provisional" | "locked" | "disbursed";
};

export type PayoutLedger = {
  quarter: string;
  payoutStatus: "provisional" | "locked" | "disbursed";
  stakeholders: StakeholderLedgerCard[];
  horses: PayoutHorseRow[];
};

export function isChallengeDivision(value: string | null | undefined): value is ChallengeDivision {
  return !!value && (CHALLENGE_DIVISIONS as readonly string[]).includes(value);
}
