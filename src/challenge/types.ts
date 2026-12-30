/** Supreme Q Racing Challenge — camelCase contract from stayblz-backend PR #300. */

export const CHALLENGE_DIVISIONS = ["2YO_CG", "2YO_F", "3YO_OPEN", "OLDER_3PLUS"] as const;
export type ChallengeDivision = (typeof CHALLENGE_DIVISIONS)[number];

export const DIVISION_LABELS: Record<ChallengeDivision, string> = {
  "2YO_CG": "2YO Colts & Geldings",
  "2YO_F": "2YO Fillies",
  "3YO_OPEN": "3YO Open",
  OLDER_3PLUS: "Older 3+",
};

export const CHALLENGE_DIVISION_FILTERS = ["ALL", ...CHALLENGE_DIVISIONS] as const;
export type ChallengeDivisionFilter = (typeof CHALLENGE_DIVISION_FILTERS)[number];

export const DIVISION_FILTER_LABELS: Record<ChallengeDivisionFilter, string> = {
  ALL: "All Divisions",
  ...DIVISION_LABELS,
};

export const CHALLENGE_BREEDS = ["QH", "TB"] as const;
export type ChallengeBreed = (typeof CHALLENGE_BREEDS)[number];
export type ChallengeBreedFilter = "all" | ChallengeBreed;

export const BREED_FILTER_LABELS: Record<ChallengeBreedFilter, string> = {
  all: "All Breeds",
  QH: "Quarter Horses",
  TB: "Thoroughbreds",
};

export const BREED_SHORT_LABELS: Record<ChallengeBreed, string> = {
  QH: "QH",
  TB: "TB",
};

export const CHALLENGE_VIEWS = ["horses", "owners", "breeders", "stallions", "farms"] as const;
export type ChallengeView = (typeof CHALLENGE_VIEWS)[number];

export const VIEW_LABELS: Record<ChallengeView, string> = {
  horses: "Horses",
  owners: "Owners",
  breeders: "Breeders",
  stallions: "Stallions",
  farms: "Stallion Farms",
};

export const YTD_PERIOD = "YTD";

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

/** Optional YTD metadata from backend PR #357 (`period=ytd` or `quarter=YYYY-YTD`). */
export type ChallengePeriodMeta = {
  period?: string;
  year?: number;
  quartersIncluded?: string[];
};

/** GET /api/challenge/pool-summary */
export type PoolSummary = ChallengePeriodMeta & {
  breed?: ChallengeBreed;
  quarter: string;
  grossInflows: number;
  bonusPool: number;
  adminReserve: number;
  pursePoolSplit: number;
  adminReserveSplit: number;
  activeStallionSlots: number;
  maxStallionSlots: number;
  foundingStallionSlots?: number;
  uncappedStallions?: boolean;
  activeNominatedHorses?: number;
  daysRemaining: number;
  quarterStartsOn: string;
  quarterEndsOn: string;
  currentQuarter?: string;
};

/** GET /api/challenge/leaderboard horses[] */
export type LeaderboardHorse = {
  rank: number;
  rankDelta: number;
  horseId: string;
  horseName: string;
  sireName: string;
  damName: string;
  damSire?: string;
  sex: string;
  foalYear: number;
  breed: ChallengeBreed | "";
  totalPoints: number;
  starts: number;
  wins: number;
  lastRace: LastRace | null;
  badges: ChallengeBadge[];
  projectedPayout: number;
  pointsToNextTier: number;
  eligible: boolean;
  qtrSustainingPaid: boolean;
  ownerName: string;
  breederName: string;
  stallionFarmName: string;
  trainerName: string;
  jockeyName: string;
  earnedPayout: number;
};

/** Nationwide owner, stallion, or stallion-farm standing rolled up from nominated horses. */
export type ConnectionStanding = {
  rank: number;
  id: string;
  name: string;
  subtitle: string;
  horseCount: number;
  starts: number;
  wins: number;
  totalPoints: number;
  projectedPayout: number;
  earnedPayout: number;
  breed?: ChallengeBreed | "";
};

export type YearPoolSummary = {
  breed?: ChallengeBreed;
  year: number;
  period: string;
  ytdGrossInflows: number;
  ytdBonusPool: number;
  ytdPaidBack: number;
  ytdProjectedBack: number;
  currentQuarter: string;
  currentQuarterBonusPool: number;
  currentQuarterGrossInflows: number;
  currentQuarterAdminReserve: number;
  activeNominatedHorses: number;
  activeStallionSlots: number;
  maxStallionSlots: number;
  foundingStallionSlots?: number;
  uncappedStallions?: boolean;
  daysRemaining: number;
  quarterStartsOn: string;
  quarterEndsOn: string;
  ownerPayoutPct: number;
  breederPayoutPct: number;
  stallionPayoutPct: number;
  trainerPayoutPct: number;
  jockeyPayoutPct: number;
  quartersIncluded: string[];
  pursePoolSplit: number;
  adminReserveSplit: number;
};

export type LeaderboardResponse = ChallengePeriodMeta & {
  breed?: ChallengeBreed;
  quarter: string;
  division: ChallengeDivision;
  bonusPool: number;
  horses: LeaderboardHorse[];
};

/** GET /api/challenge/my-barn divisions[] and top */
export type BarnDivisionStanding = {
  division: ChallengeDivision;
  horseId: string | null;
  horseName: string | null;
  rank: number | null;
  totalPoints: number;
  pointsNeededForTop10: number | null;
  pointsToNextTier: number | null;
};

export type MyBarnResponse = {
  quarter: string;
  top: BarnDivisionStanding | null;
  divisions: BarnDivisionStanding[];
};

/** GET /api/challenge/horses/:horseId races[] */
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
  totalPoints: number;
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
  damSire?: string;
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
  nominationFeePaid: boolean;
  qtrSustainingPaid: boolean;
  nominationStatus: NominationStatus;
  races: RaceLogEntry[];
  ownerName: string;
  breederName: string;
  stallionFarmName: string;
};

/** GET /api/challenge/slots */
export type SlotScarcity = {
  breed?: ChallengeBreed;
  filled: number;
  max: number;
  open: number;
  waitlistCount: number;
  uncapped?: boolean;
  wave?: "early_founding" | "founding_tier2" | "founding_tier3" | "growth" | "open";
  foundingFilled?: number;
  foundingMax?: number;
};

/** Optional nationwide compliance fields on POST /api/challenge/nominate (backend PR #351). */
export type NominationComplianceFields = {
  participantState?: string;
  rulesVersion?: string;
  rulesAcceptedAt?: string;
};

/** POST /api/challenge/nominate request — matches backend nominateChallenge. */
export type NominateRequest = NominationComplianceFields &
  (
    | {
        kind: "stallion_slot";
        stallionName: string;
        equibaseSireId?: string;
        breed?: ChallengeBreed;
        maresBred?: number;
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
        breed?: ChallengeBreed;
      }
    | {
        kind: "sustaining";
        nominationId?: string;
        horseId?: string;
      }
  );

export type NominateCheckout = {
  stub: boolean;
  kind: "stallion_slot" | "offspring" | "sustaining";
  slotId?: string;
  applicationId?: string;
  nominationId?: string;
  paymentId: string;
  paymentIntentId: string;
  checkoutUrl: string | null;
  eSignUrl: string;
  envelopeId: string;
  amount: number;
  maxStallionSlots?: number;
  sustainingFee?: number;
  sustaining?: NominateCheckout | null;
  pendingRegistration?: boolean;
  subscription?: boolean;
  status: string;
};

export type NominateWaitlist = {
  waitlisted: true;
  kind: "stallion_slot";
  waitlistId: string;
  filled: number;
  max: number;
  waitlistCount: number;
  status: "waitlisted";
};

export type NominateResponse = NominateCheckout | NominateWaitlist;

export function isNominateWaitlist(value: NominateResponse): value is NominateWaitlist {
  return "waitlisted" in value && value.waitlisted === true;
}

/** GET /api/challenge/config */
export type ChallengeConfig = {
  breed?: ChallengeBreed;
  maxStallionSlots: number;
  foundingStallionSlots: number;
  uncappedStallions: boolean;
  stallionAnnualFee: number;
  earlyFoundingFee: number;
  foundingTier2Fee: number;
  foundingTier3Fee: number;
  growthWaveFee: number;
  openWaveFee: number;
  smallBookMultiplier: number;
  midBookMultiplier: number;
  commercialBookMultiplier: number;
  weanlingFee: number;
  yearlingFee: number;
  twoYoEntryFee: number;
  quarterlySustainingFee: number;
  pursePoolSplit: number;
  adminReserveSplit: number;
  ownerPayoutPct: number;
  breederPayoutPct: number;
  stallionPayoutPct: number;
  trainerPayoutPct: number;
  jockeyPayoutPct: number;
  activeQuarter: string;
  excludedStates: string[];
  activeRulesVersion: string;
};

export type ChallengeFees = Pick<
  ChallengeConfig,
  "stallionAnnualFee" | "weanlingFee" | "yearlingFee" | "twoYoEntryFee" | "quarterlySustainingFee"
>;

/** GET /api/challenge/nomination-catalog horses[] */
export type NominationCatalogHorse = {
  horseId: string;
  horseName: string;
  foalYear: number | null;
  sex: string | null;
  breed: ChallengeBreed | "";
  registrationNumber: string | null;
  damName: string | null;
  sireName: string | null;
  damSire?: string | null;
  ageCategory: AgeCategory | null;
  alreadyNominated: boolean;
  eligibleToNominate: boolean;
};

/** GET /api/challenge/nomination-catalog slots[] */
export type NominationCatalogSlot = {
  id: string;
  sireSlotId: string;
  stallionName: string;
  equibaseSireId: string | null;
  sireId: string | null;
  status: string;
  breed: ChallengeBreed;
};

export type NominationCatalog = {
  quarter: string;
  horses: NominationCatalogHorse[];
  slots: NominationCatalogSlot[];
};

export type StakeholderRole = "owner" | "breeder" | "stallion" | "trainer" | "jockey";

export const OWNERSHIP_ROLES = ["owner", "stallion_owner", "stallion_farm", "breeder", "trainer", "jockey"] as const;
export type OwnershipRole = (typeof OWNERSHIP_ROLES)[number];

export const PROOF_DOCUMENT_TYPES = [
  "aqha_registration",
  "jockey_club_registration",
  "transfer_papers",
  "stallion_farm_agreement",
  "trainer_license",
  "jockey_license",
] as const;
export type ProofDocumentType = (typeof PROOF_DOCUMENT_TYPES)[number];

export const OWNERSHIP_STATUSES = ["unverified", "pending_verification", "verified", "rejected"] as const;
export type OwnershipStatus = (typeof OWNERSHIP_STATUSES)[number];

export const ROLE_PROOF_DOCUMENTS: Record<OwnershipRole, readonly ProofDocumentType[]> = {
  owner: ["aqha_registration", "jockey_club_registration", "transfer_papers"],
  stallion_owner: ["aqha_registration", "jockey_club_registration", "transfer_papers", "stallion_farm_agreement"],
  stallion_farm: ["stallion_farm_agreement", "aqha_registration", "jockey_club_registration"],
  breeder: ["aqha_registration", "jockey_club_registration", "transfer_papers"],
  trainer: ["trainer_license"],
  jockey: ["jockey_license"],
};

export const OWNERSHIP_ROLE_LABELS: Record<OwnershipRole, string> = {
  owner: "Owner",
  stallion_owner: "Stallion owner",
  stallion_farm: "Stallion farm",
  breeder: "Breeder",
  trainer: "Trainer",
  jockey: "Jockey",
};

export const PROOF_DOCUMENT_LABELS: Record<ProofDocumentType, string> = {
  aqha_registration: "AQHA registration",
  jockey_club_registration: "Jockey Club registration",
  transfer_papers: "Transfer papers",
  stallion_farm_agreement: "Stallion farm agreement",
  trainer_license: "Trainer license",
  jockey_license: "Jockey license",
};

export function isOwnershipRole(value: string | null | undefined): value is OwnershipRole {
  return !!value && (OWNERSHIP_ROLES as readonly string[]).includes(value);
}

export function isProofDocumentType(value: string | null | undefined): value is ProofDocumentType {
  return !!value && (PROOF_DOCUMENT_TYPES as readonly string[]).includes(value);
}

export function isOwnershipStatus(value: string | null | undefined): value is OwnershipStatus {
  return !!value && (OWNERSHIP_STATUSES as readonly string[]).includes(value);
}

/** POST /api/challenge/verifications */
export type VerificationSubmitRequest = {
  role: OwnershipRole;
  horseId?: string;
  stallionSlotId?: string;
  proofDocumentType: ProofDocumentType;
  documentReference: string;
  legalEntityName?: string;
};

export type VerificationAuditEvent = {
  at: string;
  actorUserId: string | null;
  action: string;
  notes: string | null;
};

/** GET /api/challenge/verifications/mine and admin verification rows */
export type OwnershipVerification = {
  id: string;
  claimantUserId: string;
  horseId: string | null;
  stallionSlotId: string | null;
  role: OwnershipRole;
  proofDocumentType: ProofDocumentType;
  documentReference: string;
  legalEntityName: string | null;
  raceRecordMatchStatus: string;
  verificationStatus: OwnershipStatus;
  reviewerId: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  auditTrail: VerificationAuditEvent[];
  createdAt: string;
  updatedAt: string;
};

export type VerificationList = {
  status?: string;
  verifications: OwnershipVerification[];
};

export type VerificationReviewRequest = {
  decision: "verified" | "rejected";
  notes: string;
};

/** GET /api/challenge/payout-ledger horses[].stakeholders[] */
export type PayoutStakeholder = {
  role: StakeholderRole;
  amount: number;
  projectedAmount: number;
  disbursedAmount: number;
  userId: string | null;
  connectStatus: string;
  w9Status: string;
  stripeAccountId: string | null;
  ownershipStatus: OwnershipStatus;
  payoutHold: string | null;
};

export type PayoutHorseRow = {
  payoutId: string;
  quarter: string;
  division: ChallengeDivision;
  horseId: string;
  horseName: string;
  rank: number;
  totalAward: number;
  projectedAmount: number;
  disbursedAmount: number;
  payoutStatus: "provisional" | "locked" | "disbursed" | "pending_verification";
  stakeholders: PayoutStakeholder[];
};

export type PayoutLedger = {
  breed?: ChallengeBreed;
  quarter: string;
  horses: PayoutHorseRow[];
};

/** POST /api/challenge/signatures */
export type ChallengeSignatureSubmitRequest = {
  documentType: "nomination_agreement" | "stallion_enrollment" | "w9_certification";
  documentVersion: string;
  signerLegalName: string;
  method: "drawn" | "typed";
  signaturePng?: string | null;
  typedName?: string | null;
  esignConsent: boolean;
  esignConsentAt: string;
};

/** GET /api/challenge/signatures/me rows */
export type ChallengeSignature = {
  id: string;
  documentType: "nomination_agreement" | "stallion_enrollment" | "w9_certification";
  documentVersion: string;
  documentHash: string | null;
  signerLegalName: string;
  method: "drawn" | "typed";
  signedAt: string;
  esignConsent: boolean;
};

export type ChallengeSignatureList = {
  signatures: ChallengeSignature[];
};

/** POST /api/challenge/w9 */
export type W9SubmitRequest = {
  legalName: string;
  businessName?: string;
  taxClassification: "individual" | "c_corporation" | "s_corporation" | "partnership" | "trust_estate" | "llc" | "other";
  llcTaxClass?: "C" | "S" | "P";
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  tinType: "ssn" | "ein";
  tinLast4: string;
  signatureId: string;
};

/** GET /api/challenge/w9/me and admin W-9 rows */
export type ChallengeW9 = {
  id: string;
  claimantUserId: string;
  legalName: string;
  businessName: string | null;
  taxClassification: W9SubmitRequest["taxClassification"];
  llcTaxClass: "C" | "S" | "P" | null;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  tinType: "ssn" | "ein";
  tinLast4: string;
  signatureId: string | null;
  status: "not_started" | "pending_review" | "verified" | "rejected";
  submittedAt: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
};

export type ChallengeW9List = {
  status?: string;
  submissions: ChallengeW9[];
};

export type W9ReviewRequest = {
  decision: "verified" | "rejected";
  notes: string;
};

export function isChallengeDivision(value: string | null | undefined): value is ChallengeDivision {
  return !!value && (CHALLENGE_DIVISIONS as readonly string[]).includes(value);
}

export function isChallengeDivisionFilter(value: string | null | undefined): value is ChallengeDivisionFilter {
  return !!value && (CHALLENGE_DIVISION_FILTERS as readonly string[]).includes(value);
}

export function isChallengeBreed(value: string | null | undefined): value is ChallengeBreed {
  return value === "QH" || value === "TB";
}

export function parseBreedFilter(value: string | null | undefined): ChallengeBreedFilter {
  const raw = String(value ?? "").trim().toUpperCase();
  if (raw === "QH" || raw === "TB") return raw;
  if (raw === "ALL") return "all";
  return "QH";
}

export function breedFromLabel(value: string | null | undefined): ChallengeBreed | "" {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return "";
  if (raw === "qh" || raw.includes("quarter")) return "QH";
  if (raw === "tb" || raw.includes("thoroughbred")) return "TB";
  return "";
}

export function isChallengeView(value: string | null | undefined): value is ChallengeView {
  return !!value && (CHALLENGE_VIEWS as readonly string[]).includes(value);
}

export function isYtdPeriod(value: string | null | undefined): boolean {
  return /^(?:\d{4}-)?YTD$/i.test(String(value ?? "").trim());
}

export const ACTIVITY_KINDS = ["stallion_enrollment", "horse_nomination", "stallion_swap", "slot_transfer"] as const;
export type ChallengeActivityKind = (typeof ACTIVITY_KINDS)[number];

export type ChallengeActivityEvent = {
  id: string;
  kind: ChallengeActivityKind;
  message: string;
  createdAt: string;
  poolDelta: number;
};

export type ChallengeActivityFeed = {
  breed?: ChallengeBreed;
  events: ChallengeActivityEvent[];
};

export type PricingQuote = {
  role: "stallion";
  maresBred: number;
  slotNumber: number;
  wave: "early_founding" | "founding_tier2" | "founding_tier3" | "growth" | "open";
  waveLabel: string;
  bookSize: "small" | "mid" | "commercial";
  bookMultiplier: number;
  baseFee: number;
  amount: number;
  foundingRenewalLock: boolean;
  lockedRenewalFee: number;
  openWaveAmount: number;
  renewalSavings: number;
  earlyFoundingSlotsLeft: number;
};

export type MyStallionSlot = {
  slotId: string;
  slotNumber: number;
  stallionName: string;
  equibaseSireId: string;
  breed: ChallengeBreed | "";
  wave: "early_founding" | "founding_tier2" | "founding_tier3" | "growth" | "open";
  lockedRenewalFee: number;
  maresBred: number;
  swapsUsed: number;
  swapsAllowed: number;
  status: string;
};

export type MyStallionSlotList = {
  slots: MyStallionSlot[];
};

export type SlotSwapRequest = {
  stallionName: string;
  equibaseSireId: string;
};

export type SlotTransferRequest = {
  recipientAccount: string;
};

export type AdminFeeConfigPatch = {
  earlyFoundingFee?: number;
  foundingTier2Fee?: number;
  foundingTier3Fee?: number;
  growthWaveFee?: number;
  openWaveFee?: number;
  smallBookMultiplier?: number;
  midBookMultiplier?: number;
  commercialBookMultiplier?: number;
  weanlingFee?: number;
  yearlingFee?: number;
  twoYoEntryFee?: number;
  quarterlySustainingFee?: number;
  pursePoolSplit?: number;
  adminReserveSplit?: number;
};
