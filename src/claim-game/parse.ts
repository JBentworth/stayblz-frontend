/**
 * Claim Game payloads. Horses, pedigrees, prices, and Danny's notes are read from the API.
 * A missing field stays blank. Nothing here invents a runner, a black-type line, or a vet check.
 */
import { fmtDateTime, fmtDay, fmtDayOrDate, fmtTime } from "../appTime";
import { parseInlineTrainerMeta, type StayblzTrainerMatch, type TrainerStatBlock } from "./trainerCardRules";
import {
  LEGACY_FACTORS,
  STAYBLZ_FACTORS,
  parseStayblzScore,
  sameFactorText,
  type StayblzFactor,
} from "../stayblz/stayblzScore";
import type { ClaimPickPhoto } from "./types";
import { formatHorsePedigree } from "../horses/horsePedigree";
import {
  collectSaleComps,
  maxSaleUsd,
  parseSaleUsd,
  type SaleComp,
} from "./saleHistory";
import {
  parseCategoryGrades,
  parseLetterGrade,
  parseMissingCategories,
  readAgeAndRunway,
  type AgeAndRunway,
  type ClaimCategoryGradeInput,
  type ClaimCategoryId,
} from "../lib/claimGameGrades";

export type { ClaimPickPhoto };

export const OPTIONAL_CAUTION = "Maiden-optional — confirm claim eligibility";

export type TierId = "all" | "50" | "25" | "10" | "u10";
export type SexId = "all" | "fm" | "cg";
export type PipelineStatus = "new" | "shortlisted" | "watching" | "claimed" | "dismissed";
export type StatusFilter = "all" | PipelineStatus;

export type ValueSignal = "ownBlackType" | "damBlackType" | "standouts";
export type BreedingFilter = "all" | "breeding" | "gelding";
export type RiskFlag = "scratched" | "alsoEligible" | "mainTrackOnly" | "longLayoff";
export type SortId = "report" | "earnings" | "sale" | "post" | "tag" | "name";
export type BreedingKind = "" | "breeding" | "gelding" | "ridgling" | "unverified";

export type Filters = {
  tier: TierId;
  sex: SexId;
  status: StatusFilter;
  optionalOnly: boolean;
  track: string;
  targetStallion: string;
  notifyOnNewMatches: boolean;
  postTimeReminder: boolean;
  days: number | null;
  /** Empty means every horse. Each selected signal must be present. */
  valueSignals: ValueSignal[];
  breeding: BreedingFilter;
  /** YYYY-MM-DD, or blank for every date on the board. */
  date: string;
  /** Empty means every horse. Each selected flag must be present. */
  risks: RiskFlag[];
  sort: SortId;
};

export const DEFAULT_FILTERS: Filters = {
  tier: "all",
  sex: "all",
  status: "all",
  optionalOnly: false,
  track: "",
  targetStallion: "",
  notifyOnNewMatches: false,
  postTimeReminder: false,
  days: null,
  valueSignals: [],
  breeding: "all",
  date: "",
  risks: [],
  sort: "report",
};

export const PRICE_TIERS: { id: TierId; label: string; min: number | null; max: number | null }[] = [
  { id: "all", label: "All", min: null, max: null },
  { id: "50", label: "$50k+", min: 50000, max: null },
  { id: "25", label: "$25k–$49k", min: 25000, max: 49999 },
  { id: "10", label: "$10k–$24k", min: 10000, max: 24999 },
  { id: "u10", label: "Under $10k", min: null, max: 9999 },
];

export const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "watching", label: "Watching" },
  { id: "claimed", label: "Claimed" },
  { id: "dismissed", label: "Dismissed" },
];

export const STATUS_ACTIONS: { status: Exclude<PipelineStatus, "new">; label: string }[] = [
  { status: "shortlisted", label: "Shortlist" },
  { status: "watching", label: "Watch" },
  { status: "claimed", label: "Claimed" },
  { status: "dismissed", label: "Dismiss" },
];

export const SEX_FILTERS: { id: SexId; label: string; value: string }[] = [
  { id: "all", label: "All", value: "" },
  { id: "fm", label: "Fillies & Mares", value: "filly_mare" },
  { id: "cg", label: "Colts & Geldings", value: "colt_gelding" },
];

export const VALUE_SIGNALS: { id: ValueSignal; label: string }[] = [
  { id: "ownBlackType", label: "Own black type" },
  { id: "damBlackType", label: "First-dam black type" },
  { id: "standouts", label: "Standouts" },
];

export const BREEDING_FILTERS: { id: BreedingFilter; label: string }[] = [
  { id: "all", label: "All sexes" },
  { id: "breeding", label: "Breeding future" },
  { id: "gelding", label: "Geldings" },
];

export const RISK_FILTERS: { id: RiskFlag; label: string }[] = [
  { id: "scratched", label: "Scratched" },
  { id: "alsoEligible", label: "Also eligible" },
  { id: "mainTrackOnly", label: "Main track only" },
  { id: "longLayoff", label: "Long layoff" },
];

export const SORTS: { id: SortId; label: string }[] = [
  { id: "report", label: "Report order" },
  { id: "earnings", label: "Earnings vs tag" },
  { id: "sale", label: "Sale vs tag" },
  { id: "post", label: "Post time" },
  { id: "tag", label: "Claiming tag" },
  { id: "name", label: "Horse name" },
];

/** The four claiming bands in the value report, highest tag first. */
export const DISPLAY_TIERS: TierId[] = ["50", "25", "10", "u10"];

export type ScoutBrief = {
  id: string;
  summaryNotes: string;
  crossNotes: string;
  reEnteredNote: string;
  blackTypeNotes: string;
  sireBookNotes: string;
  riskNotes: string;
  scoutAgentName: string;
  publishedAt: string;
  equibaseUrl: string;
  status: string;
  managerNotes: string;
};

export type ClaimEntry = {
  id: string;
  horseName: string;
  sire: string;
  dam: string;
  damSire: string;
  pedigree: string;
  sex: string;
  claimingPrice: number | null;
  claimingLabel: string;
  isOptionalClaiming: boolean;
  optionalClaimNote: string;
  track: string;
  raceNumber: string;
  raceDate: string;
  postTime: string;
  postTimeLocal: string;
  postTimeZone: string;
  reEntered: boolean;
  salesChecked: boolean;
  vetChecked: boolean;
  communityHorseId: string;
  racingHorseId: string;
  formfavCode: "" | "gallops" | "harness";
  formfavRunnerId: number | null;
  briefId: string;
  status: PipelineStatus;
  managerNotes: string;
  scoutBrief: ScoutBrief | null;
  age: number | null;
  /** Short sex word, such as Colt. Blank when the payload did not send a sex. */
  sexLabel: string;
  /** Combined sex and age, such as `Filly — 4yo`. Blank when the payload omitted it. */
  sexAgeLabel: string;
  breeding: BreedingKind;
  /** In-app path, including the follow prompt, when the payload sent a Stayblz profile. */
  profilePath: string;
  /** Equibase horse profile URL from the row or scout brief. Blank when none was sent. */
  equibaseUrl: string;
  /** Null when the board did not say whether the horse has black type. */
  ownBlackType: boolean | null;
  ownBlackTypeText: string;
  /** Null when the board did not say whether the dam has black type. */
  damBlackType: boolean | null;
  damBlackTypeText: string;
  /** Null when the board did not say whether the horse is a stakes winner. */
  ownStakesWinner: boolean | null;
  /** Null when the board did not say whether the horse is stakes-placed. */
  ownStakesPlaced: boolean | null;
  /** Null when the board did not say whether the dam is a stakes winner. */
  damStakesWinner: boolean | null;
  /** Null when the board did not say whether the dam is stakes-placed. */
  damStakesPlaced: boolean | null;
  earningsUsd: number | null;
  /** The report's earnings multiple. A stated ratio is kept as sent. Null when the report did not state one. */
  earningsRatio: number | null;
  recordLine: string;
  /** Career starts when the payload sent them, or when the record line names a start count. */
  careerStarts: number | null;
  /** Backend Age & runway Stayblz Score adjustment. Null when the payload omitted it. */
  ageAndRunway: AgeAndRunway | null;
  salePriceUsd: number | null;
  saleRatio: number | null;
  saleNote: string;
  /** Sold auction comps parsed from salePriceUsd, comps, saleComps, and salesHistory. */
  saleComps: SaleComp[];
  /** Backend comp count when sent; otherwise the parsed sale-comp length. */
  compCount: number | null;
  valueScore: number | null;
  whyValue: string;
  standout: boolean;
  scratched: boolean;
  alsoEligible: boolean;
  mainTrackOnly: boolean;
  longLayoff: boolean;
  layoffDays: number | null;
  /** Null when this report did not say whether the vet's list was checked. */
  vetListChecked: boolean | null;
  /** False when the report says the layoff was not checked. */
  layoffChecked: boolean | null;
  trainer: string;
  /** Stored trainer starts at this track. Null when the payload omitted the field. */
  trainerTrackStats: TrainerStatBlock | null;
  trainerStayblzMatched: boolean;
  trainerStayblz: StayblzTrainerMatch | null;
  jockey: string;
  owner: string;
  morningLine: string;
  postPosition: string;
  raceType: string;
  /** False when the board says this is not a claiming race. Null when the payload did not say. */
  isClaiming: boolean | null;
  classDrop: boolean;
  /** True when the report marks breeding upside. A filly or mare still gets that badge from sex. */
  breedingUpside: boolean;
  /** Value-report tier label, such as `$50k+`. */
  tierLabel: string;
  /** The value-row id used to save status and barn notes. Blank on a horse that is not in a value report. */
  valueEntryId: string;
  standoutRank: number | null;
  sortIndex: number | null;
  distance: string;
  surface: string;
  conditions: string;
  purseUsd: number | null;
  purseLabel: string;
  programNumber: string;
  claimBoxNote: string;
  whyPills: string[];
  whySummary: string;
  firstDamText: string;
  salesHistoryText: string;
  /** Present when picks were filtered by scout rules. Blank means exact / unfiltered. */
  matchType: "" | "exact" | "closest";
  /** Why a closest-match pick missed the active scout rules. */
  missedRules: string[];
  /** Pool-relative score 1–100. Null when the picks payload omitted it. */
  relativeValueScore: number | null;
  /** Share of the evaluated pool this horse beats, 0–100. Null when omitted. */
  percentile: number | null;
  /** Rank from the top as a percent of the evaluated pool. `3` means top 3%. */
  topPercent: number | null;
  /** 1–5 relative value tier. Null when the payload omitted it. */
  valueTier: 1 | 2 | 3 | 4 | 5 | null;
  valueTierLabel: string;
  valueTierPhrase: string;
  /** Published sire stud-fee label, such as `$80,000`. Blank when omitted. */
  sireStudFeeLabel: string;
  sireStudFeeCents: number | null;
  sireStudFeeYear: number | null;
  sireFarmName: string;
  /** Unified 0–100 overall value score. Null when the payload omitted it. */
  overallScore: number | null;
  /** Backend Stayblz Score 0–100. Null when the payload omitted it. */
  stayblzScore: number | null;
  /** Alternate pick score field when the board sent pickScore. */
  pickScore: number | null;
  dataConfidence: string;
  factorsOnFile: number | null;
  factorsTotal: number | null;
  sexTrackLabel: string;
  claimingTagBasis: string;
  /** Backend overall letter grade when the pick card sent one. */
  overallGrade: string;
  categoryGrades: ClaimCategoryGradeInput[];
  missingCategories: ClaimCategoryId[];
  scoreMode: "seven" | "eight" | "legacy";
  commercialValueEstimate: CommercialValueEstimate | null;
  /** True when the payload included `commercialValueEstimate`, even if the value was null. */
  commercialValuePresent: boolean;
  valueFactors: ValueFactor[];
  whatsGood: string[];
  whatsNotGood: string[];
  cautions: string[];
  highestStakesGrade: string;
  stakesWins: number | null;
  stakesPlaced: number | null;
  stakesFinishNote: string;
  /** Exact-horse photo when the picks payload sent one. Null when omitted or unusable. */
  photo: ClaimPickPhoto | null;
};

export type FactorTone = "strong" | "good" | "neutral" | "weak" | "unavailable";

export type ValueFactor = {
  id: string;
  label: string;
  tone: FactorTone;
  value: string;
  note: string;
  points: number | null;
  weight: number | null;
};

export type CommercialValueEstimate = {
  label: string;
  lowUsd: number | null;
  highUsd: number | null;
  vsClaimPercent: number | null;
  basis: string;
};

export type ClaimReport = {
  id: string;
  label: string;
  date: string;
  publishedAt: string;
  racesScanned: number | null;
  horsesScanned: number | null;
  claimersScouted: number | null;
  shortlisted: number | null;
  watching: number | null;
  coverage: string;
  board: ClaimBoard | null;
};

export type DashboardKpis = {
  claimersScouted: number | null;
  racesScanned: number | null;
  horsesScanned: number | null;
  shortlisted: number | null;
  watching: number | null;
  tracked: number | null;
  latestAt: string;
};

export type ClaimTier = {
  label: string;
  minPrice: number | null;
  maxPrice: number | null;
  entries: ClaimEntry[];
};

export type TierCount = { label: string; count: number };

export type ClaimBoard = {
  tiers: ClaimTier[];
  totalEntries: number;
  emptyReason: string;
  tracks: string[];
  /** The report's four bands, in report order, when the board sends `valueTiers`. */
  valueTiers: ClaimTier[];
  /** Horses the report marked as standouts, in report order. Empty when none were sent. */
  standouts: ClaimEntry[];
  /** True when a paginated board says another page is available. False on the current unpaginated board. */
  hasMore: boolean;
  /** Price-band counts from a paginated board. Empty when the board did not send them. */
  tierCounts: TierCount[];
  /** Sire names for the race-entries filter. Empty when the board did not send `availableSires`. */
  availableSires: string[];
  /** Race dates for the filtered board. Null when the board did not send `dates`. */
  dates: string[] | null;
  /** Horses in payload order, before price-tier regrouping. */
  orderedEntries: ClaimEntry[];
};

export type BoardPage = {
  limit?: number;
  offset?: number;
  summaryOnly?: boolean;
  search?: string;
};

export type ClaimStatus = {
  available: boolean;
  hasAccess: boolean;
  hasConsent: boolean;
  hasPaymentMethod: boolean;
  /** Admin or owner comp. Skips the Claim Game gate. */
  complimentary: boolean;
  /**
   * True while Claim Game is the free beta. Missing on an older status payload
   * stays true so the page keeps today's free behavior.
   */
  free: boolean;
  planName: string;
  priceCents: number | null;
  priceFormatted: string;
  interval: string;
  consentVersion: string;
  consentText: string;
  billingReturnPath: string;
  /** Catalog plan to buy in paid mode. Null when the plan is missing. */
  planId: string | null;
  subscriptionStatus: string;
  purchasable: boolean;
};

export type ScoutingProfile = {
  filters: Filters;
};

export type WatchItem = {
  id: string;
  entryId: string;
  horseKey: string;
  horseName: string;
  postTimeAlert: boolean;
  stallionCrossNote: string;
  salesChecked: boolean;
  vetChecked: boolean;
  notes: string;
  entry: ClaimEntry;
};

export type TrackedHorse = {
  id: string;
  name: string;
  communityHorseId: string;
  racingHorseId: string;
  formfavName: string;
  formfavCode: string;
};

const EMPTY_BRIEF: ScoutBrief = {
  id: "",
  summaryNotes: "",
  crossNotes: "",
  reEnteredNote: "",
  blackTypeNotes: "",
  sireBookNotes: "",
  riskNotes: "",
  scoutAgentName: "",
  publishedAt: "",
  equibaseUrl: "",
  status: "",
  managerNotes: "",
};

export function pipelineStatus(value: unknown): PipelineStatus | "" {
  const token = str(value).toLowerCase().replace(/[\s-]+/g, "_");
  if (token === "new") return "new";
  if (token === "shortlist" || token === "shortlisted") return "shortlisted";
  if (token === "watch" || token === "watching") return "watching";
  if (token === "claim" || token === "claimed") return "claimed";
  if (token === "dismiss" || token === "dismissed") return "dismissed";
  return "";
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function pick(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = str(obj[key]);
    if (value) return value;
  }
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

/** Bare counts, or a backend count object such as `{ g1, g2, g3, listed, blackType, total }`. */
function countOrTotal(value: unknown): number | null {
  const direct = num(value);
  if (direct != null) return direct;
  const obj = record(value);
  if (!obj) return null;
  return num(obj.total ?? obj.count);
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true";
}

function httpUrl(value: unknown): string {
  const raw = str(value);
  if (!/^https?:\/\//i.test(raw)) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

function photoUrl(value: unknown): string {
  const raw = str(value);
  if (!raw) return "";
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return httpUrl(raw);
}

function optionalText(value: unknown): string | null {
  const text = str(value);
  return text || null;
}

/** Read an optional pick photo. CamelCase and snake_case keys are both accepted. */
export function parseClaimPhoto(value: unknown): ClaimPickPhoto | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const url = photoUrl(value);
    return url ? { url, credit: null, sourceUrl: null, sourceType: null, verifiedMatch: true } : null;
  }
  const obj = record(value);
  if (!obj) return null;
  const url = photoUrl(obj.url ?? obj.photoUrl ?? obj.photo_url ?? obj.src ?? obj.href);
  if (!url) return null;
  const verified = explicitBool(obj.verifiedMatch ?? obj.verified_match);
  return {
    url,
    credit: optionalText(obj.credit ?? obj.attribution ?? obj.photographer),
    sourceUrl: photoUrl(obj.sourceUrl ?? obj.source_url ?? obj.creditUrl ?? obj.credit_url) || null,
    sourceType: optionalText(obj.sourceType ?? obj.source_type ?? obj.source),
    verifiedMatch: verified !== false,
  };
}

/** Photo the pick card may show. Missing, failed, or unverified photos stay hidden. */
export function shownClaimPhoto(photo: ClaimPickPhoto | null | undefined): ClaimPickPhoto | null {
  if (!photo?.url) return null;
  if (photo.verifiedMatch === false) return null;
  return photo;
}

export function money(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits });
}

/**
 * "a" or "an" before a dollar amount.
 * Eight, eighty, eleven, and eighteen take "an" ($8,000, $80,000, $11,000, $18,000).
 */
export function moneyArticle(amount: number): "a" | "an" {
  if (!Number.isFinite(amount)) return "a";
  let rest = Math.abs(Math.trunc(amount));
  if (rest === 0) return "a";
  while (rest >= 1000 && rest % 1000 === 0) rest = Math.floor(rest / 1000);
  if (rest >= 1000) rest = Math.floor(rest / 1000);
  if (rest >= 100) rest = Math.floor(rest / 100);
  if (rest === 8 || rest === 11 || rest === 18) return "an";
  if (rest >= 80 && rest <= 89) return "an";
  return "a";
}

/** Rewrite "a $8,000" to "an $8,000" (and the reverse) without touching the amount. */
export function fixMoneyArticles(text: string): string {
  return text.replace(/\b([Aa]n?)(\s+)(\$[\d,]+(?:\.\d+)?)/g, (full, article: string, space: string, amount: string) => {
    const value = Number(amount.replace(/[$,]/g, ""));
    if (!Number.isFinite(value)) return full;
    const next = moneyArticle(value);
    const word = article[0] === "A" ? (next === "an" ? "An" : "A") : next;
    if (article.toLowerCase() === next) return full;
    return `${word}${space}${amount}`;
  });
}

export function isDanny(brief: ScoutBrief | null): boolean {
  return brief?.scoutAgentName.trim().toLowerCase() === "danny";
}

export function briefVisible(brief: ScoutBrief | null): boolean {
  if (!brief) return false;
  return Boolean(
    brief.summaryNotes ||
      brief.crossNotes ||
      brief.reEnteredNote ||
      brief.blackTypeNotes ||
      brief.sireBookNotes ||
      brief.riskNotes ||
      brief.scoutAgentName ||
      brief.publishedAt ||
      brief.equibaseUrl ||
      brief.id ||
      brief.status ||
      brief.managerNotes,
  );
}

function notesFromValue(source: Record<string, unknown>): ScoutBrief | null {
  const nested = record(source.value);
  const summaryNotes = pick(source, ["summaryNotes", "summary_notes"]) || (nested ? pick(nested, ["whyValue", "why_value", "summaryNotes", "summary_notes"]) : "");
  const blackTypeNotes =
    pick(source, ["blackTypeNotes", "black_type_notes"]) ||
    (nested ? pick(nested, ["blackTypeNotes", "black_type_notes"]) : "") ||
    [nested ? pick(record(nested.ownBlackType) ?? {}, ["text", "note", "line"]) : "", nested ? pick(record(nested.firstDam) ?? record(nested.first_dam) ?? {}, ["damBlackTypeText", "text", "note"]) : ""]
      .filter(Boolean)
      .join("\n");
  const riskFlags = Array.isArray(nested?.riskFlags) ? nested.riskFlags : Array.isArray(nested?.risk_flags) ? nested.risk_flags : Array.isArray(source.riskFlags) ? source.riskFlags : [];
  const riskNotes =
    pick(source, ["riskNotes", "risk_notes"]) ||
    (nested ? pick(nested, ["riskNotes", "risk_notes"]) : "") ||
    riskFlags.map((item) => str(item)).filter(Boolean).join("\n");
  if (!summaryNotes && !blackTypeNotes && !riskNotes) return null;
  return {
    ...EMPTY_BRIEF,
    summaryNotes,
    blackTypeNotes,
    riskNotes,
  };
}

function readBrief(value: unknown, idKeys: string[]): ScoutBrief | null {
  const obj = record(value);
  if (!obj) return null;
  const brief: ScoutBrief = {
    id: pick(obj, idKeys),
    summaryNotes: pick(obj, ["summaryNotes", "summary_notes"]),
    crossNotes: pick(obj, ["crossNotes", "cross_notes", "crossCheck", "cross_check", "stallionCrossNote", "stallion_cross_note"]),
    reEnteredNote: pick(obj, ["reEnteredNote", "re_entered_note"]),
    blackTypeNotes: pick(obj, ["blackTypeNotes", "black_type_notes", "blackType", "black_type"]),
    sireBookNotes: pick(obj, ["sireBookNotes", "sire_book_notes", "sireBook", "sire_book"]),
    riskNotes: pick(obj, ["riskNotes", "risk_notes", "risk"]),
    scoutAgentName: pick(obj, ["scoutAgentName", "scout_agent_name", "agentName", "agent"]),
    publishedAt: pick(obj, ["publishedAt", "published_at"]),
    equibaseUrl: httpUrl(obj.equibaseUrl ?? obj.equibase_url),
    status: pipelineStatus(obj.status),
    managerNotes: pick(obj, ["managerNotes", "manager_notes", "barnNotes", "barn_notes"]),
  };
  return briefVisible(brief) ? brief : null;
}

function mergeBrief(left: ScoutBrief | null, right: ScoutBrief | null): ScoutBrief | null {
  if (!left) return right;
  if (!right) return left;
  const next: ScoutBrief = { ...EMPTY_BRIEF };
  (Object.keys(EMPTY_BRIEF) as (keyof ScoutBrief)[]).forEach((key) => {
    next[key] = left[key] || right[key];
  });
  return briefVisible(next) ? next : null;
}

function formfavCode(value: string): "" | "gallops" | "harness" {
  const code = value.toLowerCase();
  return code === "gallops" || code === "harness" ? code : "";
}

function claimingPrice(obj: Record<string, unknown>): number | null {
  const dollars = num(obj.claimingPrice ?? obj.claimPrice ?? obj.claiming_price ?? obj.claim_price);
  if (dollars != null) return dollars;
  const cents = num(obj.claimingPriceCents ?? obj.claiming_price_cents);
  return cents == null ? null : cents / 100;
}

function explicitBool(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  if (value === "true" || value === "false") return value === "true";
  return null;
}

/** First key that is actually present, including an explicit null. */
function firstPresent(sources: Array<Record<string, unknown> | null>, keys: string[]): unknown {
  for (const source of sources) {
    if (!source) continue;
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(source, key)) return source[key];
    }
  }
  return undefined;
}

/** Claim Game Profile opens the horse page. Drop the follow prompt so the page is not interrupted. */
export function plainProfilePath(path: string): string {
  if (!path) return "";
  try {
    const url = new URL(path, "https://stayblz-app.com");
    url.searchParams.delete("promptFollow");
    const search = url.searchParams.toString();
    return `${url.pathname}${search ? `?${search}` : ""}${url.hash}`;
  } catch {
    return path.replace(/([?&])promptFollow=[^&]*&?/g, "$1").replace(/[?&]$/, "").replace(/\?&/, "?");
  }
}

/** A Stayblz profile path from a relative path or a stayblz-app.com URL. Other hosts are left off. */
export function stayblzPath(value: unknown): string {
  const raw = str(value);
  if (!raw) return "";
  if (raw.startsWith("/") && !raw.startsWith("//")) return plainProfilePath(raw);
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "stayblz-app.com") return "";
    return plainProfilePath(`${url.pathname}${url.search}`);
  } catch {
    return "";
  }
}

function startsFromRecord(line: string): number | null {
  const text = line.trim();
  if (!text) return null;
  const labeled = /^(\d+)\s*sts?\b/i.exec(text) || /\b(\d+)\s*starts?\b/i.exec(text);
  if (labeled) return Number(labeled[1]);
  const dashed = /^(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)(?:\s*[-–]\s*(\d+))?/.exec(text);
  if (dashed) return Number(dashed[1]);
  return null;
}

function recordLineFromValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return str(value);
  const obj = record(value);
  if (!obj) return "";
  const text = pick(obj, ["record", "recordLine", "record_line", "recordText", "record_text", "line", "text", "label", "summary", "display"]);
  if (text) return text;
  const starts = num(obj.starts ?? obj.careerStarts ?? obj.career_starts);
  const wins = num(obj.wins ?? obj.win);
  const places = num(obj.places ?? obj.seconds ?? obj.place);
  const shows = num(obj.shows ?? obj.thirds ?? obj.show);
  if (starts != null && wins != null && places != null && shows != null) return `${starts} sts: ${wins}-${places}-${shows}`;
  if (starts != null && wins != null && places != null) return `${starts}-${wins}-${places}${shows != null ? `-${shows}` : ""}`;
  return "";
}

function startsFromRecordValue(value: unknown): number | null {
  const obj = record(value);
  if (!obj) return startsFromRecord(typeof value === "string" ? value : "");
  return num(obj.starts ?? obj.careerStarts ?? obj.career_starts) ?? startsFromRecord(recordLineFromValue(obj));
}

function firstRecordLine(sources: Array<Record<string, unknown> | null>): string {
  for (const source of sources) {
    if (!source) continue;
    const fromRecord = recordLineFromValue(source.record);
    if (fromRecord) return fromRecord;
    const named = pick(source, ["recordLine", "record_line", "recordText", "record_text"]);
    if (named) return named;
  }
  return "";
}

function firstCareerStarts(sources: Array<Record<string, unknown> | null>, recordLine: string): number | null {
  for (const source of sources) {
    if (!source) continue;
    const sent = num(source.careerStarts ?? source.career_starts ?? source.starts);
    if (sent != null) return sent;
    const fromRecord = startsFromRecordValue(source.record);
    if (fromRecord != null) return fromRecord;
  }
  return startsFromRecord(recordLine);
}

function ageOf(value: unknown): number | null {
  const years = num(value);
  if (years == null || years < 1 || years > 40) return null;
  return Math.round(years);
}

function sexWord(sex: string): string {
  const value = sex.trim().toLowerCase();
  if (!value) return "";
  if (value === "g" || value.includes("gelding")) return "Gelding";
  if (value === "r" || value.includes("ridgling")) return "Ridgling";
  if (value === "f" || value.includes("filly")) return "Filly";
  if (value === "m" || value.includes("mare")) return "Mare";
  if (value === "c" || value.includes("colt")) return "Colt";
  if (value === "h" || value.includes("entire") || value === "horse") return "Entire horse";
  return sex.trim();
}

function breedingOf(category: string, sex: string, geldingFlag: boolean | null): BreedingKind {
  const token = category.toLowerCase().replace(/[\s-]+/g, "_");
  if (token === "breeding_future" || token === "breeding") return "breeding";
  if (token === "gelding") return "gelding";
  if (token === "ridgling") return "ridgling";
  if (token === "unverified" || token === "unknown") return "unverified";
  const sexToken = sex.trim().toLowerCase();
  if (geldingFlag === true || sexToken === "g" || /gelding/.test(sexToken)) return "gelding";
  if (sexToken === "r" || /ridgling/.test(sexToken)) return "ridgling";
  if (/^[cfhm]$/.test(sexToken) || /filly|mare|colt|entire|\bhorse\b/.test(sexToken)) return "breeding";
  if (sex.trim()) return "unverified";
  return "";
}

function ratioOf(amount: number | null, price: number | null, explicit: number | null): number | null {
  if (explicit != null && explicit >= 0 && explicit < 10000) return Math.round(explicit * 10) / 10;
  if (amount == null || price == null || price <= 0) return null;
  const ratio = amount / price;
  if (!Number.isFinite(ratio) || ratio < 0 || ratio > 10000) return null;
  return Math.round(ratio * 10) / 10;
}

type Evidence = {
  confirmed: boolean | null;
  text: string;
};

function evidenceDenied(value: unknown): boolean {
  if (explicitBool(value) === false) return true;
  const obj = record(value);
  if (!obj) return false;
  return explicitBool(obj.confirmed ?? obj.ownBlackType ?? obj.damBlackTypeConfirmed ?? obj.dam_black_type_confirmed) === false;
}

function mergeBlackTypeFlag(left: boolean | null, right: boolean | null): boolean | null {
  if (left === true || right === true) return true;
  if (left === false || right === false) return false;
  return null;
}

function evidenceOf(value: unknown, confirmedKeys: string[], textKeys: string[]): Evidence {
  const obj = record(value);
  if (!obj) {
    if (value === undefined || value === null) return { confirmed: null, text: "" };
    return { confirmed: explicitBool(value), text: "" };
  }
  const confirmed = explicitBool(obj.confirmed ?? obj[confirmedKeys[0]] ?? obj[confirmedKeys[1]]);
  const text = pick(obj, textKeys);
  if (confirmed === false) return { confirmed: false, text: "" };
  if (confirmed === true) return { confirmed: true, text };
  return { confirmed: text ? true : null, text };
}

function checkedFromList(obj: Record<string, unknown>, keys: string[], token: string): boolean {
  for (const key of keys) {
    if (key in obj) return flag(obj[key]);
  }
  const list = obj.notChecked ?? obj.not_checked;
  if (Array.isArray(list)) return !list.map((item) => str(item).toLowerCase()).includes(token);
  return false;
}

/** Race block fields sit beside the horse on a flat entry, or under `entry` on the value report. */
function flatEntry(obj: Record<string, unknown>): Record<string, unknown> {
  const race = record(obj.entry);
  if (!race || pick(obj, ["horseName", "horse_name"])) return obj;
  return { ...race, ...obj };
}

type ValueFields = Pick<
  ClaimEntry,
  | "age"
  | "sexLabel"
  | "breeding"
  | "profilePath"
  | "ownBlackType"
  | "ownBlackTypeText"
  | "damBlackType"
  | "damBlackTypeText"
  | "ownStakesWinner"
  | "ownStakesPlaced"
  | "damStakesWinner"
  | "damStakesPlaced"
  | "earningsUsd"
  | "earningsRatio"
  | "recordLine"
  | "careerStarts"
  | "ageAndRunway"
  | "salePriceUsd"
  | "saleRatio"
  | "saleNote"
  | "valueScore"
  | "whyValue"
  | "standout"
  | "scratched"
  | "alsoEligible"
  | "mainTrackOnly"
  | "longLayoff"
  | "layoffDays"
  | "vetListChecked"
  | "layoffChecked"
  | "trainer"
  | "tierLabel"
  | "valueEntryId"
  | "standoutRank"
  | "sortIndex"
  | "sex"
  | "sire"
  | "dam"
  | "damSire"
  | "pedigree"
> & { formfavFromValue: "" | "gallops" | "harness"; optionalFromValue: boolean };

function triFlag(sources: Array<Record<string, unknown> | null>, keys: string[]): boolean | null {
  const value = firstPresent(sources, keys);
  if (value === undefined) return null;
  return stakesBool(value);
}

/** Stakes flags may arrive as booleans, 0/1, or Yes/No. Anything else stays unknown. */
function stakesBool(value: unknown): boolean | null {
  const direct = explicitBool(value);
  if (direct != null) return direct;
  if (value === 1 || value === "1") return true;
  if (value === 0 || value === "0") return false;
  const token = str(value).toLowerCase();
  if (token === "yes" || token === "y") return true;
  if (token === "no" || token === "n") return false;
  return null;
}

function stakesFlagFromText(textValue: string, kind: "winner" | "placed"): boolean | null {
  const line = textValue.toLowerCase();
  if (!line) return null;
  if (kind === "winner") {
    if (/\b(?:stakes[- ]winner|black[- ]type winner|graded stakes winner)\b/.test(line)) return true;
    if (/\b(?:g(?:rade)?\s*(?:1|2|3|i{1,3})|listed)\b.{0,40}\b(?:won|winner|1st)\b/.test(line)) return true;
    if (/\b1st\b.{0,48}\b(?:s\.|stakes|handicap|derby|oaks|cup|futurity)\b/.test(line)) return true;
    return null;
  }
  if (/\b(?:stakes[- ]placed|black[- ]type placed)\b/.test(line)) return true;
  if (/\b(?:g(?:rade)?\s*(?:1|2|3|i{1,3})|listed)\b.{0,40}\b(?:placed|2nd|3rd|4th|second|third)\b/.test(line)) return true;
  if (/\b(?:2nd|3rd|4th)\b.{0,48}\b(?:s\.|stakes|handicap|derby|oaks|cup)\b/.test(line)) return true;
  return null;
}

function fillStakesFlag(flagValue: boolean | null, textValue: string, kind: "winner" | "placed", winner: boolean | null): boolean | null {
  if (flagValue != null) return flagValue;
  const fromText = stakesFlagFromText(textValue, kind);
  if (fromText != null) return fromText;
  if (kind === "placed" && winner === true) return true;
  return null;
}

/** A ratio the report wrote down. Present and null stays null. Absent falls back to amount / tag. */
function statedMultiple(sources: Record<string, unknown>[], keys: string[], amount: number | null, price: number | null): number | null {
  for (const source of sources) {
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(source, key)) return num(source[key]);
    }
  }
  return ratioOf(amount, price, null);
}

function readValue(source: Record<string, unknown>, price: number | null, sex: string, sire: string, dam: string, damSire: string, pedigree: string): ValueFields {
  const obj = flatEntry(source);
  const nested = record(obj.value);
  const sexRecord = record(nested?.sex) ?? record(obj.sex) ?? record(source.sex);
  const ped = record(nested?.pedigree) ?? (typeof obj.pedigree === "object" ? record(obj.pedigree) : null) ?? record(source.pedigree);
  const stay = record(nested?.stayblz) ?? record(obj.stayblz) ?? record(source.stayblz);
  const evidence = record(obj.valueEvidence) ?? record(obj.value_evidence) ?? record(source.valueEvidence) ?? record(source.value_evidence);
  const horse = record(obj.horse) ?? record(source.horse);
  const stakes = record(obj.stakes) ?? record(obj.blackType) ?? record(obj.black_type) ?? record(nested?.stakes) ?? record(nested?.blackType) ?? record(source.stakes);
  const stakesSources = [obj, nested, evidence, horse, stakes, source];
  const ownFlag = firstPresent([nested, evidence, obj], ["ownBlackType", "own_black_type"]);
  const own = evidenceOf(
    ownFlag,
    ["confirmed", "ownBlackType"],
    ["text", "note", "line"],
  );
  const damSource = firstPresent([nested, evidence, obj], ["firstDam", "first_dam"]);
  const damFlag = firstPresent([obj, nested], ["damBlackType", "dam_black_type", "firstDamBlackType", "first_dam_black_type"]);
  const damEvidence = evidenceOf(
    damSource !== undefined ? damSource : damFlag,
    ["damBlackTypeConfirmed", "dam_black_type_confirmed"],
    ["damBlackTypeText", "dam_black_type_text", "text", "note"],
  );
  const ownText = pick(nested ?? {}, ["ownBlackTypeText", "own_black_type_text"]) || pick(obj, ["ownBlackTypeText", "own_black_type_text"]);
  if (own.confirmed === true && !own.text) own.text = ownText;
  if (own.confirmed !== true && ownText && ownFlag !== null && !evidenceDenied(ownFlag)) {
    own.confirmed = true;
    own.text = ownText;
  }
  if (!own.text && ownText) own.text = ownText;
  const damText =
    pick(obj, ["firstDamText", "first_dam_text", "damBlackTypeText", "dam_black_type_text", "firstDamBlackTypeText", "first_dam_black_type_text"]) ||
    pick(nested ?? {}, ["firstDamText", "first_dam_text", "damBlackTypeText", "dam_black_type_text", "firstDamBlackTypeText", "first_dam_black_type_text"]);
  if (damEvidence.confirmed === true && !damEvidence.text) damEvidence.text = damText;
  if (damEvidence.confirmed !== true && damText && damFlag !== null && damSource !== null && !evidenceDenied(damSource !== undefined ? damSource : damFlag)) {
    damEvidence.confirmed = true;
    damEvidence.text = damText;
  }
  if (!damEvidence.text && damText) damEvidence.text = damText;
  const earningsRecord = evidence ? record(evidence.recordAndEarnings) ?? record(evidence.record_and_earnings) : null;
  const salesRecord = record(nested?.salesHistory) ?? record(nested?.sales_history) ?? (evidence ? record(evidence.salesHistory) ?? record(evidence.sales_history) : null);
  const race = record(nested?.race);
  const layoff = record(nested?.layoff) ?? record(obj.layoff) ?? record(source.layoff);
  const vets = record(nested?.vetsList) ?? record(nested?.vets_list) ?? record(obj.vetsList) ?? record(obj.vets_list) ?? record(obj.vetList) ?? record(source.vetsList) ?? record(source.vets_list);
  const sexText = (nested && typeof nested.sex === "string" ? str(nested.sex) : "") || sex || (sexRecord ? pick(sexRecord, ["value", "pq_sex", "hrn_sex", "pqSex", "hrnSex"]) : "") || (typeof obj.sex === "string" ? str(obj.sex) : "");
  const category = (nested ? pick(nested, ["breedingFutureCategory", "breeding_future_category", "breedingFuture", "breeding_future"]) : "") || pick(obj, ["breedingFuture", "breeding_future", "breedingFutureCategory", "breeding_future_category"]) || (sexRecord ? pick(sexRecord, ["breeding_future_category", "breedingFutureCategory"]) : "");
  const geldingFlag = explicitBool(nested?.isGelding ?? nested?.is_gelding ?? obj.isGelding ?? obj.is_gelding ?? sexRecord?.is_gelding ?? sexRecord?.isGelding);
  const breeding = breedingOf(category, sexText, geldingFlag);
  const earningsUsd = num(nested?.earningsUsd ?? nested?.earnings_usd ?? obj.earningsUsd ?? obj.earnings_usd ?? obj.careerEarnings ?? obj.career_earnings ?? earningsRecord?.earnings_usd ?? earningsRecord?.earningsUsd ?? obj.earnings);
  const ratioSources = [nested, obj].filter((item): item is Record<string, unknown> => item != null);
  const earningsRatio = statedMultiple(ratioSources, ["earningsToTag", "earnings_to_tag", "earningsVsTag", "earnings_vs_tag", "earningsRatio", "earnings_ratio"], earningsUsd, price);
  const salePriceUsd = parseSaleUsd(nested?.salePriceUsd ?? nested?.sale_price_usd ?? nested?.maxSalePriceUsd ?? salesRecord?.maxSalePriceUsd ?? salesRecord?.max_sale_price_usd ?? obj.salePriceUsd ?? obj.sale_price_usd ?? obj.maxSalePriceUsd ?? obj.max_sale_price_usd)
    ?? parseSaleUsd(salesRecord?.salesPq ?? salesRecord?.sales_pq ?? salesRecord?.catalogSales ?? salesRecord?.catalog_sales);
  const saleRatio = statedMultiple(ratioSources, ["saleToTag", "sale_to_tag", "saleVsTag", "sale_vs_tag", "saleRatio", "sale_ratio"], salePriceUsd, price);
  const layoffDays = num(nested?.layoffDays ?? nested?.layoff_days ?? layoff?.daysSinceLastStart ?? layoff?.days_since_last_start ?? layoff?.daysSinceLastStartForEntry ?? layoff?.days_since_last_start_for_entry ?? obj.layoffDays ?? obj.layoff_days);
  const layoffSource = layoff ?? nested ?? obj;
  const layoffKey = ["isLongLayoff", "is_long_layoff", "isLongLayoffForEntry", "is_long_layoff_for_entry", "longLayoff", "long_layoff"].find((key) => key in layoffSource);
  const layoffFlag = layoffKey ? explicitBool(layoffSource[layoffKey]) : null;
  const threshold = num(layoff?.thresholdDays ?? layoff?.threshold_days) ?? 90;
  const profile = stayblzPath(
    obj.stayblzProfileUrl ?? obj.stayblz_profile_url ?? nested?.stayblzProfileUrl ?? nested?.stayblz_profile_url ?? stay?.profileUrl ?? stay?.profile_url ?? obj.profilePath ?? obj.profile_path ?? stay?.profilePath ?? stay?.profile_path ?? obj.stayblzLink ?? obj.stayblz_link ?? obj.profileUrl ?? obj.profile_url,
  );
  const sentLabel = (nested ? pick(nested, ["sexLine", "sex_line", "sexLabel", "sex_label"]) : "") || pick(obj, ["sexLabel", "sex_label", "sexLine", "sex_line"]);
  const riskFlags = Array.isArray(nested?.riskFlags) ? nested.riskFlags : Array.isArray(nested?.risk_flags) ? nested.risk_flags : [];
  const mainTrackFlag = riskFlags.some((item) => /main[\s-]*track/i.test(str(item)));
  const pickCard = record(obj.pickCard) ?? record(obj.pick_card) ?? record(source.pickCard) ?? record(source.pick_card);
  const horseRecord = horse;
  const recordSources = [obj, source, nested, pickCard, horseRecord, earningsRecord];
  const recordLine = firstRecordLine(recordSources);
  const careerStarts = firstCareerStarts(recordSources, recordLine);
  const ageAndRunway = readAgeAndRunway(recordSources);
  const code = formfavCode((nested ? pick(nested, ["formfavCode", "formfav_code"]) : "") || (stay ? pick(stay, ["formfavCode", "formfav_code"]) : ""));
  return {
    sex: sexText,
    sire: sire || (ped ? pick(ped, ["sire"]) : ""),
    dam: dam || (ped ? pick(ped, ["dam"]) : ""),
    damSire: damSire || (ped ? pick(ped, ["damSire", "dam_sire", "damsire"]) : ""),
    pedigree: pedigree || (ped ? pick(ped, ["line", "pedigree_line", "pedigreeLine"]) : "") || (typeof obj.pedigree === "string" ? str(obj.pedigree) : ""),
    age: ageOf(obj.age ?? nested?.age ?? obj.age2026 ?? obj.age_2026),
    sexLabel: sentLabel.replace(/\*+/g, "").replace(/\s+/g, " ").trim(),
    breeding,
    profilePath: profile,
    ownBlackType: own.confirmed,
    ownBlackTypeText: own.text,
    damBlackType: damEvidence.confirmed,
    damBlackTypeText: damEvidence.text,
    ownStakesWinner: fillStakesFlag(
      triFlag(stakesSources, ["ownStakesWinner", "own_stakes_winner", "stakesWinner", "stakes_winner", "isStakesWinner", "is_stakes_winner"]),
      own.text,
      "winner",
      null,
    ),
    ownStakesPlaced: fillStakesFlag(
      triFlag(stakesSources, ["ownStakesPlaced", "own_stakes_placed", "stakesPlacedFlag", "stakes_placed_flag", "isStakesPlaced", "is_stakes_placed"]),
      own.text,
      "placed",
      fillStakesFlag(
        triFlag(stakesSources, ["ownStakesWinner", "own_stakes_winner", "stakesWinner", "stakes_winner", "isStakesWinner", "is_stakes_winner"]),
        own.text,
        "winner",
        null,
      ),
    ),
    damStakesWinner: fillStakesFlag(
      triFlag(stakesSources, ["damStakesWinner", "dam_stakes_winner"]),
      damEvidence.text,
      "winner",
      null,
    ),
    damStakesPlaced: fillStakesFlag(
      triFlag(stakesSources, ["damStakesPlaced", "dam_stakes_placed"]),
      damEvidence.text,
      "placed",
      fillStakesFlag(
        triFlag(stakesSources, ["damStakesWinner", "dam_stakes_winner"]),
        damEvidence.text,
        "winner",
        null,
      ),
    ),
    earningsUsd,
    earningsRatio,
    recordLine,
    careerStarts,
    ageAndRunway,
    salePriceUsd,
    saleRatio,
    saleNote: salePriceUsd == null ? pick(salesRecord ?? {}, ["salesPq", "sales_pq", "catalogSales", "catalog_sales"]) || pick(obj, ["saleNote", "sale_note", "salesPq", "sales_pq"]) : "",
    valueScore: num(nested?.valueScore ?? nested?.value_score ?? obj.valueScore ?? obj.value_score),
    whyValue: (nested ? pick(nested, ["whyValue", "why_value"]) : "") || pick(obj, ["whyValue", "why_value"]),
    standout: nested && ("standout" in nested || "isStandout" in nested || "is_standout" in nested) ? flag(nested.standout ?? nested.isStandout ?? nested.is_standout) : flag(obj.standout ?? obj.isStandout ?? obj.is_standout),
    scratched: flag(race?.scratched ?? race?.scratchedOnEntries ?? race?.scratched_on_entries ?? obj.scratched ?? obj.scratchedOnEntries ?? obj.scratched_on_entries),
    alsoEligible: flag(race?.alsoEligible ?? race?.also_eligible ?? obj.alsoEligible ?? obj.also_eligible),
    mainTrackOnly: flag(obj.mainTrackOnly ?? obj.main_track_only ?? obj.isMto ?? obj.is_mto ?? nested?.mainTrackOnly ?? nested?.isMto ?? nested?.is_mto) || mainTrackFlag,
    longLayoff: layoffFlag === true || (layoffFlag == null && layoffKey == null && layoffDays != null && layoffDays >= threshold),
    layoffDays,
    vetListChecked: explicitBool(obj.vetListChecked ?? obj.vet_list_checked ?? vets?.checked),
    layoffChecked: layoff && "checked" in layoff ? explicitBool(layoff.checked) : null,
    trainer: pick(obj, ["trainer"]) || (race ? pick(race, ["trainer"]) : ""),
    tierLabel: nested ? pick(nested, ["tier"]) : "",
    valueEntryId: pick(obj, ["valueEntryId", "value_entry_id"]) || (nested ? pick(obj, ["id"]) : ""),
    standoutRank: num(nested?.standoutRank ?? nested?.standout_rank),
    sortIndex: num(nested?.sortIndex ?? nested?.sort_index),
    formfavFromValue: code,
    optionalFromValue: flag(race?.optionalClaiming ?? race?.optional_claiming),
  };
}

export function parseEntry(value: unknown): ClaimEntry | null {
  const obj = record(value);
  if (!obj) return null;
  const flat = flatEntry(obj);
  const horse = record(flat.horse);
  const horseName = pick(flat, ["horseName", "horse_name", "name"]) || (typeof flat.horse === "string" ? str(flat.horse) : "") || (horse ? pick(horse, ["name", "horseName"]) : "");
  if (!horseName) return null;
  const sire = pick(flat, ["sire"]) || (horse ? pick(horse, ["sire"]) : "");
  const dam = pick(flat, ["dam"]) || (horse ? pick(horse, ["dam"]) : "");
  const damSire = pick(flat, ["damSire", "dam_sire", "damsire"]) || (horse ? pick(horse, ["damSire", "dam_sire", "damsire"]) : "");
  const pedigree = typeof flat.pedigree === "string" ? pick(flat, ["pedigree", "pedigreeLine", "pedigree_line"]) : pick(flat, ["pedigreeLine", "pedigree_line"]);
  const formfav = record(flat.formfav);
  const code = formfavCode(pick(flat, ["formfavCode", "formfav_code"]) || (formfav ? pick(formfav, ["code"]) : ""));
  const runner = num(flat.formfavRunnerId ?? flat.formfav_runner_id ?? formfav?.runnerId);
  const factsForFlags = readValue(obj, claimingPrice(flat), pick(flat, ["sex"]), sire, dam, damSire, pedigree);
  const optional = flag(flat.isOptionalClaiming ?? flat.is_optional_claiming ?? flat.optionalClaiming ?? flat.optional_claiming ?? flat.maidenOptional) || factsForFlags.optionalFromValue;
  const note = pick(flat, ["optionalClaimNote", "optional_claim_note", "optionalClaimingNote", "caution"]);
  const id = pick(flat, ["id", "entryId", "entry_id", "horseKey", "horse_key"]) || [horseName, pick(flat, ["track", "trackName"]), pick(flat, ["raceNumber", "race_number", "race"]), pick(flat, ["raceDate", "race_date", "date"])].filter(Boolean).join("|");
  const nested = readBrief(flat.scoutBrief ?? flat.scout_brief, ["id", "briefId", "brief_id", "scoutBriefId", "scout_brief_id"]);
  const brief = readBrief(flat, ["scoutBriefId", "scout_brief_id", "briefId", "brief_id"]);
  const briefText = typeof flat.scoutBrief === "string" ? str(flat.scoutBrief) : typeof flat.scout_brief === "string" ? str(flat.scout_brief) : "";
  const scoutBrief = mergeBrief(
    mergeBrief(mergeBrief(nested, brief), notesFromValue(obj) ?? notesFromValue(flat)),
    briefText ? { ...EMPTY_BRIEF, summaryNotes: briefText } : null,
  );
  const price = claimingPrice(flat);
  const facts = factsForFlags;
  const valueEntryId = facts.valueEntryId;
  const status = pipelineStatus(flat.status) || pipelineStatus(flat.reviewStatus ?? flat.review_status) || pipelineStatus(scoutBrief?.status) || "new";
  const extras = pickCardExtras(flat, obj);
  const { salePriceFromComps, recordLineFromCard, ...card } = extras;
  return {
    id,
    horseName,
    sire: facts.sire,
    dam: facts.dam,
    damSire: facts.damSire,
    pedigree: facts.pedigree,
    sex: facts.sex,
    claimingPrice: price,
    claimingLabel: pick(flat, ["claimingLabel", "claiming_label", "claimTag", "claim_tag"]),
    isOptionalClaiming: optional,
    optionalClaimNote: optional ? note || OPTIONAL_CAUTION : "",
    track: pick(flat, ["track", "trackName", "track_name"]),
    raceNumber: pick(flat, ["raceNumber", "race_number", "race"]),
    raceDate: raceDateOf(flat),
    postTime: pick(flat, ["postTime", "post_time"]),
    postTimeLocal: pick(flat, ["postTimeLocal", "post_time_local", "localPostTime", "local_post_time", "post_mt", "postMt"]),
    postTimeZone: pick(flat, ["postTimeZone", "post_time_zone", "timezone", "timeZone"]),
    reEntered: flag(flat.reEntered ?? flat.re_entered),
    salesChecked: checkedFromList(flat, ["salesChecked", "sales_checked"], "sales"),
    vetChecked: checkedFromList(flat, ["vetChecked", "vet_checked"], "vet"),
    communityHorseId: pick(flat, ["communityHorseId", "community_horse_id"]),
    racingHorseId: pick(flat, ["racingHorseId", "racing_horse_id"]),
    formfavCode: code || facts.formfavFromValue,
    formfavRunnerId: runner,
    briefId: valueEntryId || scoutBrief?.id || pick(flat, ["scoutBriefId", "scout_brief_id", "briefId", "brief_id"]),
    status,
    managerNotes: pick(flat, ["managerNotes", "manager_notes", "barnNotes", "barn_notes"]) || scoutBrief?.managerNotes || "",
    scoutBrief,
    age: facts.age,
    sexLabel: facts.sexLabel,
    sexAgeLabel: pick(flat, ["sexAgeLabel", "sex_age_label"]),
    breeding: facts.breeding,
    profilePath: facts.profilePath,
    equibaseUrl: httpUrl(flat.equibaseUrl ?? flat.equibase_url) || scoutBrief?.equibaseUrl || "",
    ownBlackType: facts.ownBlackType,
    ownBlackTypeText: facts.ownBlackTypeText,
    damBlackType: facts.damBlackType,
    damBlackTypeText: facts.damBlackTypeText,
    ownStakesWinner: facts.ownStakesWinner,
    ownStakesPlaced: facts.ownStakesPlaced,
    damStakesWinner: facts.damStakesWinner,
    damStakesPlaced: facts.damStakesPlaced,
    earningsUsd: facts.earningsUsd,
    earningsRatio: facts.earningsRatio,
    recordLine: facts.recordLine || recordLineFromCard,
    careerStarts: facts.careerStarts ?? startsFromRecord(facts.recordLine || recordLineFromCard),
    ageAndRunway: facts.ageAndRunway,
    salePriceUsd: facts.salePriceUsd ?? salePriceFromComps,
    saleRatio: facts.saleRatio,
    saleNote: facts.saleNote,
    valueScore: facts.valueScore,
    whyValue: facts.whyValue,
    standout: facts.standout,
    scratched: facts.scratched,
    alsoEligible: facts.alsoEligible,
    mainTrackOnly: facts.mainTrackOnly,
    longLayoff: facts.longLayoff,
    layoffDays: facts.layoffDays,
    vetListChecked: facts.vetListChecked,
    layoffChecked: facts.layoffChecked,
    trainer: facts.trainer,
    ...parseInlineTrainerMeta({ ...obj, ...flat }),
    tierLabel: facts.tierLabel,
    valueEntryId,
    standoutRank: facts.standoutRank,
    sortIndex: facts.sortIndex,
    matchType: matchTypeFromRow(flat, obj),
    missedRules: textList(flat.missedRules ?? flat.missed_rules ?? obj.missedRules ?? obj.missed_rules),
    ...relativeValueFields(flat, obj),
    ...raceExtras(flat, record(flat.value) ?? record(obj.value)),
    ...card,
    photo: parseClaimPhoto(firstPresent(
      [flat, obj, horse, record(flat.value) ?? record(obj.value)],
      ["photo", "horsePhoto", "horse_photo"],
    )),
  };
}

const FACTOR_DEFS = LEGACY_FACTORS;

function factorTone(value: unknown): FactorTone {
  const token = str(value).toLowerCase().replace(/[\s_]+/g, "-");
  if (token === "strong" || token === "elite") return "strong";
  if (token === "good" || token === "solid") return "good";
  if (token === "neutral" || token === "fair") return "neutral";
  if (token === "weak" || token === "watch-out" || token === "watchout") return "weak";
  return "unavailable";
}

function moneyFromCents(cents: number | null): number | null {
  return cents == null ? null : cents / 100;
}

function compactUsd(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1000) {
    const thousands = amount / 1000;
    const digits = Number.isInteger(thousands) ? 0 : 1;
    return `$${thousands.toLocaleString("en-US", { maximumFractionDigits: digits })}K`;
  }
  return money(amount);
}

function basisText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!Array.isArray(value)) return "";
  return value.flatMap((item) => {
    if (typeof item === "string" && item.trim()) return [item.trim()];
    const row = record(item);
    const line = row ? pick(row, ["text", "label", "note", "summary", "basis"]) : str(item);
    return line ? [line] : [];
  }).join(" · ");
}

function compPrice(value: unknown): number | null {
  const obj = record(value);
  if (!obj) return parseSaleUsd(value);
  return parseSaleUsd(obj.priceUsd ?? obj.price_usd ?? obj.salePriceUsd ?? obj.sale_price_usd ?? obj.price ?? obj.amountUsd ?? obj.amount_usd ?? obj.amount ?? obj.text ?? obj.label)
    ?? moneyFromCents(num(obj.priceCents ?? obj.price_cents ?? obj.salePriceCents ?? obj.sale_price_cents));
}

function compsRange(value: unknown): CommercialValueEstimate | null {
  const bag = record(value);
  const rows = Array.isArray(value)
    ? value
    : bag
      ? (Array.isArray(bag.comps) ? bag.comps
        : Array.isArray(bag.saleComps) ? bag.saleComps
        : Array.isArray(bag.sale_comps) ? bag.sale_comps
        : Array.isArray(bag.items) ? bag.items
        : null)
      : null;
  if (!rows?.length) return null;
  const prices = rows.map(compPrice).filter((price): price is number => price != null && price > 0);
  if (!prices.length) return null;
  const lowUsd = Math.min(...prices);
  const highUsd = Math.max(...prices);
  return {
    label: lowUsd === highUsd ? compactUsd(lowUsd) : `${compactUsd(lowUsd)} – ${compactUsd(highUsd)}`,
    lowUsd,
    highUsd,
    vsClaimPercent: null,
    basis: `${prices.length} sale ${prices.length === 1 ? "comp" : "comps"} on file`,
  };
}

function parseCommercialValue(value: unknown): CommercialValueEstimate | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const label = value.trim();
    return label ? { label, lowUsd: null, highUsd: null, vsClaimPercent: null, basis: "" } : null;
  }
  if (Array.isArray(value)) return compsRange(value);
  const obj = record(value);
  if (!obj) return null;
  const lowUsd = num(obj.lowUsd ?? obj.low_usd ?? obj.low ?? obj.minUsd ?? obj.min_usd) ?? moneyFromCents(num(obj.lowCents ?? obj.low_cents ?? obj.minCents ?? obj.min_cents));
  const highUsd = num(obj.highUsd ?? obj.high_usd ?? obj.high ?? obj.maxUsd ?? obj.max_usd) ?? moneyFromCents(num(obj.highCents ?? obj.high_cents ?? obj.maxCents ?? obj.max_cents));
  const midUsd = num(obj.midpointUsd ?? obj.midpoint_usd ?? obj.midUsd ?? obj.mid_usd);
  const label = pick(obj, ["label", "range", "text", "estimate"])
    || (lowUsd != null && highUsd != null ? `${compactUsd(lowUsd)} – ${compactUsd(highUsd)}` : lowUsd != null ? compactUsd(lowUsd) : highUsd != null ? compactUsd(highUsd) : midUsd != null ? compactUsd(midUsd) : "");
  if (!label) return compsRange(obj);
  return {
    label,
    lowUsd,
    highUsd,
    vsClaimPercent: num(obj.vsClaimPercent ?? obj.vs_claim_percent ?? obj.vsClaimPct ?? obj.vs_claim_pct ?? obj.premiumPercent ?? obj.premium_percent),
    basis: basisText(obj.basis) || pick(obj, ["note", "info", "summary", "comps", "disclaimer"]),
  };
}

function asValueFactor(factor: StayblzFactor): ValueFactor {
  return {
    id: factor.id,
    label: factor.label,
    tone: factor.tone,
    value: factor.onFile ? factor.value : "",
    note: factor.note,
    points: factor.points,
    weight: factor.weight,
  };
}

function parseValueFactors(flat: Record<string, unknown>, obj: Record<string, unknown>, nested: Record<string, unknown> | null): ValueFactor[] {
  const view = parseStayblzScore({ ...obj, ...flat, value: nested ?? flat.value ?? obj.value });
  if (view?.factors.length) return view.factors.map(asValueFactor);
  const raw = flat.valueFactors ?? flat.value_factors ?? flat.factorScale ?? flat.factor_scale ?? flat.valueFactorScale ?? flat.value_factor_scale
    ?? obj.valueFactors ?? obj.value_factors ?? obj.factorScale ?? obj.factor_scale
    ?? nested?.valueFactors ?? nested?.value_factors ?? nested?.factorScale ?? nested?.factors
    ?? record(flat.scoreBreakdown)?.factors ?? record(obj.scoreBreakdown)?.factors ?? record(flat.score_breakdown)?.factors ?? record(obj.score_breakdown)?.factors;
  const found = new Map<string, ValueFactor>();
  const defs = view?.mode === "seven" ? STAYBLZ_FACTORS : FACTOR_DEFS;
  if (Array.isArray(raw)) {
    raw.forEach((item, index) => {
      const row = record(item);
      const idToken = row ? pick(row, ["id", "key", "factor"]) : "";
      const def = defs.find((entry) => entry.id === idToken || entry.keys.includes(idToken) || entry.label.toLowerCase() === str(row?.label).toLowerCase())
        ?? defs[index];
      if (!def) return;
      const parsed = factorFromUnknown(def.id, def.label, item);
      if (parsed) found.set(def.id, parsed);
    });
  } else {
    const bag = record(raw);
    if (bag) {
      defs.forEach((def) => {
        const key = def.keys.find((name) => name in bag);
        if (!key) return;
        const parsed = factorFromUnknown(def.id, def.label, bag[key]);
        if (parsed) found.set(def.id, parsed);
      });
    }
  }
  return defs.map((def) => found.get(def.id) ?? { id: def.id, label: def.label, tone: "unavailable", value: "", note: "", points: null, weight: null });
}

function factorFromUnknown(id: string, label: string, value: unknown): ValueFactor | null {
  if (value == null) return { id, label, tone: "unavailable", value: "", note: "", points: null, weight: null };
  if (typeof value === "string" || typeof value === "number") {
    const textValue = str(value);
    return { id, label, tone: "unavailable", value: textValue, note: "", points: null, weight: null };
  }
  const obj = record(value);
  if (!obj) return null;
  const display = pick(obj, ["displayValue", "display_value", "value", "text", "display", "amount", "labelValue", "label_value"]);
  const missing = !display || /^not on file/i.test(display) || factorTone(obj.tone ?? obj.tier ?? obj.scale ?? obj.rating ?? obj.level ?? obj.band) === "unavailable";
  return {
    id,
    label: pick(obj, ["label", "name"]) || label,
    tone: missing ? "unavailable" : factorTone(obj.tone ?? obj.tier ?? obj.scale ?? obj.rating ?? obj.level ?? obj.band),
    value: missing ? "" : display,
    note: sameFactorText(missing ? "" : display, pick(obj, ["note", "detail", "basis", "summary"]))
      ? ""
      : pick(obj, ["note", "detail", "basis", "summary"]),
    points: missing ? null : num(obj.score ?? obj.points ?? obj.earned),
    weight: num(obj.maxWeight ?? obj.max_weight ?? obj.weight ?? obj.max),
  };
}

function stringList(value: unknown): string[] {
  if (typeof value === "string" && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") return item.trim() ? [item.trim()] : [];
    const obj = record(item);
    const line = obj ? pick(obj, ["text", "label", "note", "summary", "value"]) : "";
    return line ? [line] : [];
  });
}

function pickCardExtras(
  flat: Record<string, unknown>,
  obj: Record<string, unknown>,
) {
  const nested = record(flat.value) ?? record(obj.value);
  const pickCard = record(flat.pickCard) ?? record(obj.pickCard) ?? record(flat.pick_card) ?? record(obj.pick_card);
  const sources = [flat, obj, nested, pickCard].filter((item): item is Record<string, unknown> => item != null);
  const feeCents = num(firstPresent(sources, ["sireStudFeeCents", "sire_stud_fee_cents", "studFeeCents", "stud_fee_cents"]));
  const feeUsd = num(firstPresent(sources, ["sireStudFee", "sire_stud_fee", "studFee", "stud_fee"])) ?? moneyFromCents(feeCents);
  const feeLabel = pick(flat, ["sireStudFeeLabel", "sire_stud_fee_label", "studFeeLabel", "stud_fee_label"])
    || pick(obj, ["sireStudFeeLabel", "sire_stud_fee_label", "studFeeLabel", "stud_fee_label"])
    || (nested ? pick(nested, ["sireStudFeeLabel", "sire_stud_fee_label", "studFeeLabel", "stud_fee_label"]) : "")
    || (feeUsd != null ? money(feeUsd) : "");
  const feeYear = num(firstPresent(sources, ["sireStudFeeYear", "sire_stud_fee_year", "studFeeYear", "stud_fee_year"]));
  const farm = pick(flat, ["sireFarmName", "sire_farm_name", "sireFarm", "sire_farm", "farmName", "farm_name", "studFarm", "stud_farm"])
    || pick(obj, ["sireFarmName", "sire_farm_name", "sireFarm", "sire_farm", "farmName", "farm_name"])
    || (nested ? pick(nested, ["sireFarmName", "sire_farm_name", "farmName", "farm_name"]) : "");
  const commercialKeys = ["commercialValueEstimate", "commercial_value_estimate", "commercialValue", "commercial_value"];
  const compsKeys = ["comps", "saleComps", "sale_comps", "compSummary", "comp_summary", "compRange", "comp_range", "valuation"];
  const commercialRaw = firstPresent(sources, commercialKeys);
  const compsRaw = firstPresent(sources, compsKeys);
  const commercialValueEstimate =
    parseCommercialValue(commercialRaw === undefined ? null : commercialRaw)
    ?? parseCommercialValue(pickCard ? firstPresent([pickCard], commercialKeys) ?? null : null)
    ?? parseCommercialValue(compsRaw === undefined ? null : compsRaw);
  const overall = num(firstPresent(sources, ["overallScore", "overall_score", "overallValueScore", "overall_value_score"]));
  const stayblz = parseStayblzScore({ ...obj, ...flat, value: nested ?? flat.value ?? obj.value });
  const pickScoreRaw = firstPresent(sources, ["pickScore", "pick_score", "score"]);
  const pickScore = (() => {
    const sent = typeof pickScoreRaw === "object" && pickScoreRaw
      ? num((pickScoreRaw as Record<string, unknown>).overall ?? (pickScoreRaw as Record<string, unknown>).score)
      : num(pickScoreRaw);
    return sent != null && sent >= 0 && sent <= 100 ? sent : null;
  })();
  const stayblzScore = stayblz?.score ?? pickScore;
  const saleComps = collectSaleComps({ ...obj, ...flat, value: nested ?? flat.value ?? obj.value, pickCard });
  const salePriceFromComps = maxSaleUsd(saleComps, parseSaleUsd(firstPresent(sources, ["salePriceUsd", "sale_price_usd", "maxSalePriceUsd", "max_sale_price_usd"])));
  const sentCompCount = num(firstPresent(sources, ["compCount", "comp_count"]));
  const grade = pick(flat, ["highestStakesGrade", "highest_stakes_grade", "stakesGrade", "stakes_grade"])
    || pick(obj, ["highestStakesGrade", "highest_stakes_grade", "stakesGrade", "stakes_grade"])
    || (nested ? pick(nested, ["highestStakesGrade", "highest_stakes_grade", "stakesGrade", "stakes_grade"]) : "");
  return {
    sireStudFeeLabel: feeLabel,
    sireStudFeeCents: feeCents ?? (feeUsd != null ? Math.round(feeUsd * 100) : null),
    sireStudFeeYear: feeYear != null && feeYear >= 1990 && feeYear <= 2100 ? feeYear : null,
    sireFarmName: farm,
    overallScore: overall != null && overall >= 0 && overall <= 100 ? overall : stayblzScore,
    stayblzScore: (() => {
      const raw = firstPresent(sources, ["stayblzScore", "stayblz_score"]);
      const sent = typeof raw === "object" && raw
        ? num((raw as Record<string, unknown>).overall ?? (raw as Record<string, unknown>).score)
        : num(raw);
      if (sent != null && sent >= 0 && sent <= 100) return sent;
      return stayblzScore;
    })(),
    pickScore,
    dataConfidence: stayblz?.confidence ?? "",
    factorsOnFile: stayblz?.factorsOnFile ?? null,
    factorsTotal: stayblz?.factorsTotal ?? null,
    sexTrackLabel: stayblz?.sexTrackLabel ?? "",
    claimingTagBasis: stayblz?.claimingTagBasis ?? "",
    overallGrade: parseLetterGrade(firstPresent(sources, ["overallGrade", "overall_grade", "letterGrade", "letter_grade"])),
    categoryGrades: parseCategoryGrades(firstPresent(sources, ["categoryGrades", "category_grades"])),
    missingCategories: parseMissingCategories(firstPresent(sources, ["missingCategories", "missing_categories"])),
    scoreMode: stayblz?.mode ?? "legacy",
    commercialValueEstimate: commercialValueEstimate
      ?? (salePriceFromComps != null
        ? {
            label: saleComps.length > 1
              ? `${compactUsd(Math.min(...saleComps.map((comp) => comp.priceUsd)))} – ${compactUsd(salePriceFromComps)}`
              : compactUsd(salePriceFromComps),
            lowUsd: saleComps.length ? Math.min(...saleComps.map((comp) => comp.priceUsd)) : salePriceFromComps,
            highUsd: salePriceFromComps,
            vsClaimPercent: null,
            basis: saleComps.length
              ? `${saleComps.length} sale ${saleComps.length === 1 ? "comp" : "comps"} on file`
              : "Sale price on file",
          }
        : null),
    commercialValuePresent: commercialRaw !== undefined || compsRaw !== undefined || saleComps.length > 0 || salePriceFromComps != null,
    valueFactors: parseValueFactors(flat, obj, nested),
    whatsGood: stringList(firstPresent(sources, ["whatsGood", "whats_good", "pros", "strengths"])),
    whatsNotGood: stringList(firstPresent(sources, ["whatsNotGood", "whats_not_good", "whatsBad", "whats_bad", "cons"])),
    cautions: stringList(firstPresent(sources, ["cautions", "cautionNotes", "caution_notes"])),
    highestStakesGrade: grade,
    stakesWins: countOrTotal(firstPresent(sources, ["stakesWins", "stakes_wins", "ownStakesWins", "own_stakes_wins"])),
    stakesPlaced: countOrTotal(firstPresent(sources, ["stakesPlacedCount", "stakes_placed_count", "ownStakesPlacedCount", "own_stakes_placed_count"]))
      ?? countOrTotal(firstPresent(sources, ["stakesPlaced", "stakes_placed"])),
    stakesFinishNote: pick(flat, ["stakesFinishNote", "stakes_finish_note", "highestStakesFinish", "highest_stakes_finish", "stakesNote", "stakes_note"])
      || pick(obj, ["stakesFinishNote", "stakes_finish_note", "highestStakesFinish", "highest_stakes_finish"])
      || (nested ? pick(nested, ["stakesFinishNote", "highestStakesFinish", "stakesNote"]) : ""),
    saleComps,
    compCount: sentCompCount ?? (saleComps.length ? saleComps.length : null),
    salePriceFromComps,
    recordLineFromCard: firstRecordLine(sources),
  };
}

const VALUE_TIER_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  5: "Elite",
  4: "Strong",
  3: "Solid",
  2: "Playable",
  1: "Caution",
};

function valueTierOf(value: unknown): 1 | 2 | 3 | 4 | 5 | null {
  const n = num(value);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  return null;
}

function relativeValueFields(flat: Record<string, unknown>, obj: Record<string, unknown>) {
  const nested = record(flat.value) ?? record(obj.value);
  const sources = [flat, obj, nested];
  const valueTier = valueTierOf(firstPresent(sources, ["valueTier", "value_tier"]));
  const label = pick(flat, ["valueTierLabel", "value_tier_label"]) || pick(obj, ["valueTierLabel", "value_tier_label"]) || (nested ? pick(nested, ["valueTierLabel", "value_tier_label"]) : "");
  const phrase = pick(flat, ["valueTierPhrase", "value_tier_phrase"]) || pick(obj, ["valueTierPhrase", "value_tier_phrase"]) || (nested ? pick(nested, ["valueTierPhrase", "value_tier_phrase"]) : "");
  return {
    relativeValueScore: num(firstPresent(sources, ["relativeValueScore", "relative_value_score"])),
    percentile: num(firstPresent(sources, ["percentile"])),
    topPercent: num(firstPresent(sources, ["topPercent", "top_percent"])),
    valueTier,
    valueTierLabel: label || (valueTier ? VALUE_TIER_LABELS[valueTier] : ""),
    valueTierPhrase: phrase,
  };
}

function matchTypeOf(value: unknown): "" | "exact" | "closest" {
  const token = str(value).toLowerCase();
  if (token === "exact") return "exact";
  if (token === "closest" || token === "closest_match" || token === "near" || token === "near_miss") return "closest";
  return "";
}

function matchTypeFromRow(flat: Record<string, unknown>, obj: Record<string, unknown>): "" | "exact" | "closest" {
  const labeled = matchTypeOf(flat.matchType ?? flat.match_type ?? obj.matchType ?? obj.match_type);
  if (labeled) return labeled;
  const near = explicitBool(flat.nearMiss ?? flat.near_miss ?? flat.isNearMiss ?? flat.is_near_miss ?? obj.nearMiss ?? obj.near_miss ?? obj.isNearMiss ?? obj.is_near_miss);
  if (near === true) return "closest";
  const matches = explicitBool(
    flat.matchesRules ?? flat.matches_rules ?? flat.isExactMatch ?? flat.is_exact_match ?? obj.matchesRules ?? obj.matches_rules ?? obj.isExactMatch ?? obj.is_exact_match,
  );
  if (matches === true) return "exact";
  if (matches === false) return "closest";
  return "";
}

function raceDateOf(flat: Record<string, unknown>): string {
  const direct = pick(flat, ["raceDate", "race_date", "date"]);
  if (direct) return direct;
  const race = record(flat.race) ?? record(record(flat.value)?.race);
  return race ? pick(race, ["raceDate", "race_date", "date"]) : "";
}

function personName(value: unknown): string {
  const direct = str(value);
  if (direct) return direct;
  const obj = record(value);
  return obj ? pick(obj, ["name", "ownerName", "owner_name", "jockeyName", "jockey_name"]) : "";
}

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => str(item)).filter(Boolean);
}

function classDropOf(flat: Record<string, unknown>, value: Record<string, unknown> | null, pills: string[]): boolean {
  const explicit = explicitBool(flat.classDrop ?? flat.class_drop ?? value?.classDrop ?? value?.class_drop);
  if (explicit != null) return explicit;
  return /class drop/i.test([pick(flat, ["whyValue", "why_value", "whySummary", "why_summary"]), ...pills].join("\n"));
}

function breedingUpsideOf(flat: Record<string, unknown>, value: Record<string, unknown> | null, pills: string[]): boolean {
  const explicit = explicitBool(flat.breedingUpside ?? flat.breeding_upside ?? value?.breedingUpside ?? value?.breeding_upside);
  if (explicit != null) return explicit;
  return /breeding upside/i.test([pick(flat, ["whyValue", "why_value", "whySummary", "why_summary"]), ...pills].join("\n"));
}

function raceExtras(flat: Record<string, unknown>, value: Record<string, unknown> | null) {
  const race = record(value?.race) ?? record(flat.race);
  const sales = record(value?.salesHistory) ?? record(value?.sales_history);
  const pills = textList(flat.whyPills ?? flat.why_pills ?? value?.whyPills ?? value?.why_pills);
  const distanceSurface = pick(flat, ["distanceSurface", "distance_surface"]) || (race ? pick(race, ["distanceSurface", "distance_surface"]) : "");
  const post = num(flat.postPosition ?? flat.post_position ?? race?.postPosition ?? race?.post_position ?? race?.post);
  const claimingLabel = pick(flat, ["claimingLabel", "claiming_label", "claimTag", "claim_tag"]);
  const claimingFlag = explicitBool(flat.isClaiming ?? flat.is_claiming ?? value?.isClaiming ?? value?.is_claiming);
  return {
    distance: pick(flat, ["distance", "distanceText", "distance_text"]) || (race ? pick(race, ["distance", "distanceText", "distance_text"]) : "") || distanceSurface,
    surface: pick(flat, ["surface"]) || (race ? pick(race, ["surface"]) : ""),
    conditions: pick(flat, ["conditions", "raceConditions", "race_conditions", "raceClass", "race_class"]) || (race ? pick(race, ["conditions", "raceConditions", "race_conditions", "raceClass", "race_class"]) : ""),
    purseUsd: num(flat.purseUsd ?? flat.purse_usd ?? flat.purse ?? race?.purseUsd ?? race?.purse_usd ?? race?.purse),
    purseLabel: pick(flat, ["purseLabel", "purse_label"]) || (race ? pick(race, ["purseLabel", "purse_label"]) : ""),
    programNumber: pick(flat, ["programNumber", "program_number", "program"]) || (race ? pick(race, ["programNumber", "program_number", "program"]) : ""),
    postPosition: post != null ? String(post) : pick(flat, ["postPosition", "post_position"]) || (race ? pick(race, ["postPosition", "post_position"]) : ""),
    jockey: personName(flat.jockey) || (race ? personName(race.jockey) : ""),
    owner: personName(flat.owner) || (race ? personName(race.owner) : ""),
    morningLine: pick(flat, ["morningLine", "morning_line", "mlOdds", "ml_odds", "ml"]) || (race ? pick(race, ["morningLine", "morning_line", "mlOdds", "ml_odds", "ml"]) : ""),
    raceType: pick(flat, ["raceType", "race_type"]) || (race ? pick(race, ["raceType", "race_type"]) : ""),
    isClaiming: claimingFlag === null && /not a claiming race/i.test(claimingLabel) ? false : claimingFlag,
    classDrop: classDropOf(flat, value, pills),
    breedingUpside: breedingUpsideOf(flat, value, pills),
    claimBoxNote: pick(flat, ["claimBoxNote", "claim_box_note", "claimBoxCutoffNote", "claim_box_cutoff_note", "claimCutoff", "claim_cutoff"]),
    whyPills: pills,
    whySummary: pick(flat, ["whySummary", "why_summary"]) || (value ? pick(value, ["whySummary", "why_summary"]) : ""),
    firstDamText: pick(flat, ["firstDamText", "first_dam_text"]) || (value ? pick(value, ["firstDamText", "first_dam_text"]) : ""),
    salesHistoryText: pick(flat, ["salesHistoryText", "sales_history_text"])
      || (sales ? pick(sales, ["text", "summary", "line", "salesPq", "sales_pq", "catalogSales", "catalog_sales"]) : ""),
    saleComps: collectSaleComps(flat),
    compCount: num(flat.compCount ?? flat.comp_count),
  };
}

function claimUuid(value: string): string {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : "";
}

/** The id PATCH /api/claim-game/scout-briefs/:id must use. Prefer a UUID value-row or pick id. */
export function statusTarget(entry: ClaimEntry): string {
  return (
    claimUuid(entry.valueEntryId) ||
    claimUuid(entry.id) ||
    claimUuid(entry.briefId) ||
    claimUuid(entry.scoutBrief?.id ?? "") ||
    entry.valueEntryId ||
    entry.briefId ||
    entry.scoutBrief?.id ||
    entry.id
  );
}

/** Copy the weekly pick's UUID and scored card fields onto a watch row. */
export function attachWatchPicks(items: WatchItem[], picks: ClaimEntry[]): WatchItem[] {
  return items.map((item) => {
    const pick =
      picks.find((entry) => watchFor(entry, [item])) ??
      picks.find((entry) => entry.horseName.toLowerCase() === item.horseName.toLowerCase() && (!item.entry.raceDate || entry.raceDate === item.entry.raceDate));
    if (!pick) return item;
    const merged = copyValue(item.entry, pick);
    return {
      ...item,
      entryId: pick.valueEntryId || pick.id || item.entryId,
      entry: {
        ...merged,
        standout: item.entry.standout,
        id: pick.id,
        valueEntryId: pick.valueEntryId || item.entry.valueEntryId,
        briefId: pick.briefId || item.entry.briefId,
        scoutBrief: pick.scoutBrief ?? item.entry.scoutBrief,
        status: item.entry.status && item.entry.status !== "new" ? item.entry.status : pick.status,
        trainerTrackStats: item.entry.trainerTrackStats ?? pick.trainerTrackStats,
        trainerStayblzMatched: item.entry.trainerStayblzMatched || pick.trainerStayblzMatched,
        trainerStayblz: item.entry.trainerStayblz ?? pick.trainerStayblz,
        ownBlackType: mergeBlackTypeFlag(pick.ownBlackType, item.entry.ownBlackType),
        ownBlackTypeText: pick.ownBlackTypeText || item.entry.ownBlackTypeText,
        damBlackType: mergeBlackTypeFlag(pick.damBlackType, item.entry.damBlackType),
        damBlackTypeText: pick.damBlackTypeText || item.entry.damBlackTypeText,
        stakesWins: pick.stakesWins ?? item.entry.stakesWins,
        stakesPlaced: pick.stakesPlaced ?? item.entry.stakesPlaced,
        commercialValueEstimate: pick.commercialValueEstimate ?? item.entry.commercialValueEstimate,
        commercialValuePresent: pick.commercialValuePresent || item.entry.commercialValuePresent,
        salePriceUsd: pick.salePriceUsd ?? item.entry.salePriceUsd,
        saleComps: pick.saleComps.length ? pick.saleComps : item.entry.saleComps,
        compCount: pick.compCount ?? item.entry.compCount,
        salesHistoryText: pick.salesHistoryText || item.entry.salesHistoryText,
        stayblzScore: pick.stayblzScore ?? item.entry.stayblzScore,
        pickScore: pick.pickScore ?? item.entry.pickScore,
        overallGrade: pick.overallGrade || item.entry.overallGrade,
        categoryGrades: pick.categoryGrades.length ? pick.categoryGrades : item.entry.categoryGrades,
        missingCategories: pick.missingCategories.length ? pick.missingCategories : item.entry.missingCategories,
        recordLine: pick.recordLine || item.entry.recordLine,
        careerStarts: pick.careerStarts ?? item.entry.careerStarts,
        ageAndRunway: pick.ageAndRunway ?? item.entry.ageAndRunway,
      },
    };
  });
}

function briefCarrier(value: unknown): { entryId: string; horseName: string; brief: ScoutBrief; raw: Record<string, unknown> } | null {
  const obj = record(value);
  if (!obj) return null;
  const brief = readBrief(obj.scoutBrief ?? obj.scout_brief ?? obj, ["id", "briefId", "brief_id", "scoutBriefId", "scout_brief_id"]);
  if (!brief) return null;
  const horse = record(obj.horse);
  return {
    entryId: pick(obj, ["entryId", "entry_id", "id"]),
    horseName: pick(obj, ["horseName", "horse_name", "name"]) || (horse ? pick(horse, ["name"]) : ""),
    brief,
    raw: obj,
  };
}

function sameHorse(entryId: string, horseName: string, entry: ClaimEntry): boolean {
  if (entryId && entry.id && entryId === entry.id) return true;
  if (entryId && entry.id && entryId !== entry.id) return false;
  return Boolean(horseName && entry.horseName && horseName.toLowerCase() === entry.horseName.toLowerCase());
}

function readDates(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const days = value.flatMap((item) => {
    if (typeof item !== "string") return [];
    const day = item.trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? [day] : [];
  });
  return [...new Set(days)].sort();
}

function readNameList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names = value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      const row = record(item);
      return row ? pick(row, ["name", "sire", "label"]) : "";
    })
    .filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

function readTierCounts(value: unknown): TierCount[] {
  if (!Array.isArray(value)) {
    const obj = record(value);
    if (!obj) return [];
    return Object.entries(obj).flatMap(([label, count]) => {
      const n = num(count);
      return label && n != null ? [{ label, count: n }] : [];
    });
  }
  return value.flatMap((item) => {
    const row = record(item);
    if (!row) return [];
    const label = pick(row, ["label", "tier", "name"]);
    const count = num(row.count ?? row.total ?? row.entries);
    return label && count != null ? [{ label, count }] : [];
  });
}

function tiersFromEntries(entries: ClaimEntry[]): ClaimTier[] {
  return groupByDisplayTier(entries).map((tier) => ({
    label: tier.label,
    minPrice: PRICE_TIERS.find((item) => item.id === tier.id)?.min ?? null,
    maxPrice: PRICE_TIERS.find((item) => item.id === tier.id)?.max ?? null,
    entries: tier.entries,
  }));
}

export function parseBoard(value: unknown): ClaimBoard | null {
  const obj = record(value);
  if (!obj) return null;
  const rawTiers = obj.tiers;
  const rawEntries = obj.entries ?? obj.horses ?? obj.rows;
  const rawStandouts = obj.standouts ?? obj.standoutsByTier ?? obj.standouts_by_tier;
  if (
    !Array.isArray(rawTiers) &&
    !Array.isArray(obj.valueTiers) &&
    !Array.isArray(obj.value_tiers) &&
    !Array.isArray(rawEntries) &&
    !Array.isArray(rawStandouts) &&
    typeof obj.totalEntries !== "number" &&
    typeof obj.count !== "number" &&
    typeof obj.hasMore !== "boolean" &&
    typeof obj.has_more !== "boolean" &&
    !str(obj.emptyReason ?? obj.empty_reason)
  ) {
    return null;
  }
  const tracks = new Set<string>();
  (Array.isArray(obj.tracks) ? obj.tracks : []).forEach((track) => {
    const name = str(track);
    if (name) tracks.add(name);
  });
  const tiers: ClaimTier[] = (Array.isArray(rawTiers) ? rawTiers : []).map((tier) => {
    const row = record(tier) ?? {};
    const minPrice = num(row.minPrice ?? row.min_price);
    const maxPrice = num(row.maxPrice ?? row.max_price);
    const entries = (Array.isArray(row.entries) ? row.entries : []).map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null);
    const briefs = (Array.isArray(row.briefs) ? row.briefs : Array.isArray(row.publishedBriefs) ? row.publishedBriefs : Array.isArray(row.published_briefs) ? row.published_briefs : [])
      .map(briefCarrier)
      .filter((item): item is NonNullable<typeof item> => item !== null);
    const used = new Set<number>();
    const merged = entries.map((entry) => {
      const hit = briefs.findIndex((item, index) => !used.has(index) && sameHorse(item.entryId, item.horseName, entry));
      if (hit < 0) return entry;
      used.add(hit);
      return { ...entry, scoutBrief: mergeBrief(entry.scoutBrief, briefs[hit].brief) };
    });
    briefs.forEach((item, index) => {
      if (used.has(index) || !item.horseName) return;
      const parsed = parseEntry(item.raw);
      if (!parsed) return;
      merged.push({ ...parsed, scoutBrief: mergeBrief(parsed.scoutBrief, item.brief) });
    });
    merged.forEach((entry) => {
      if (entry.track) tracks.add(entry.track);
    });
    return {
      label: pick(row, ["label"]) || tierLabel(minPrice, maxPrice),
      minPrice,
      maxPrice,
      entries: merged,
    };
  });
  let valueTiers = readPlainTiers(obj.valueTiers ?? obj.value_tiers, tracks);
  const loose = (Array.isArray(rawEntries) ? rawEntries : []).map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null);
  loose.forEach((entry) => {
    if (entry.track) tracks.add(entry.track);
  });
  if (loose.length && !tiers.some((tier) => tier.entries.length) && !valueTiers.length) {
    valueTiers = tiersFromEntries(loose);
  } else if (loose.length) {
    const seen = new Set((valueTiers.length ? valueTiers : tiers).flatMap((tier) => tier.entries.map((entry) => entry.id)));
    const extra = loose.filter((entry) => !seen.has(entry.id));
    if (extra.length) {
      if (valueTiers.length) valueTiers = [...valueTiers, ...tiersFromEntries(extra)];
      else tiers.push(...tiersFromEntries(extra));
    }
  }
  const counted = (valueTiers.length ? valueTiers : tiers).reduce((sum, tier) => sum + tier.entries.length, 0);
  const reported = num(obj.totalEntries ?? obj.total_entries ?? obj.count ?? obj.valueCount ?? obj.value_count);
  const listed = (valueTiers.length ? valueTiers : tiers).flatMap((tier) => tier.entries);
  const standouts = standoutEntries(obj, listed);
  standouts.forEach((standout) => {
    const match = listed.find((entry) => sameClaim(entry, standout));
    if (match) match.standout = true;
    if (standout.track) tracks.add(standout.track);
  });
  const tierCounts = readTierCounts(obj.tierCounts ?? obj.tier_counts);
  const countedTotal = tierCounts.reduce((sum, tier) => sum + tier.count, 0);
  return {
    tiers,
    totalEntries: reported ?? (countedTotal || counted || standouts.length),
    emptyReason: str(obj.emptyReason ?? obj.empty_reason),
    tracks: [...tracks].sort((a, b) => a.localeCompare(b)),
    valueTiers,
    standouts,
    hasMore: obj.hasMore === true || obj.has_more === true,
    tierCounts,
    availableSires: readNameList(obj.availableSires ?? obj.available_sires),
    dates: readDates(obj.dates),
    orderedEntries: loose.length ? loose : (valueTiers.length ? valueTiers : tiers).flatMap((tier) => tier.entries),
  };
}

export function mergeBoards(current: ClaimBoard | null, next: ClaimBoard): ClaimBoard {
  if (!current) return next;
  const mergeTiers = (left: ClaimTier[], right: ClaimTier[]) => {
    const order: string[] = [];
    const buckets = new Map<string, ClaimTier>();
    [...left, ...right].forEach((tier) => {
      const key = tier.label;
      const existing = buckets.get(key);
      if (!existing) {
        order.push(key);
        buckets.set(key, { ...tier, entries: [...tier.entries] });
        return;
      }
      const seen = new Set(existing.entries.map((entry) => entry.id));
      existing.entries.push(...tier.entries.filter((entry) => !seen.has(entry.id)));
    });
    return order.map((key) => buckets.get(key)!);
  };
  const standouts = [...current.standouts];
  const seenStandouts = new Set(standouts.map((entry) => entry.id));
  next.standouts.forEach((entry) => {
    if (!seenStandouts.has(entry.id)) standouts.push(entry);
  });
  return {
    tiers: mergeTiers(current.tiers, next.tiers),
    valueTiers: mergeTiers(current.valueTiers, next.valueTiers),
    totalEntries: next.totalEntries || current.totalEntries,
    emptyReason: next.emptyReason || current.emptyReason,
    tracks: [...new Set([...current.tracks, ...next.tracks])].sort((a, b) => a.localeCompare(b)),
    standouts,
    hasMore: next.hasMore,
    tierCounts: next.tierCounts.length ? next.tierCounts : current.tierCounts,
    availableSires: next.availableSires.length ? next.availableSires : current.availableSires,
    dates: next.dates ?? current.dates,
    orderedEntries: (() => {
      const seen = new Set<string>();
      return [...current.orderedEntries, ...next.orderedEntries].filter((entry) => {
        if (seen.has(entry.id)) return false;
        seen.add(entry.id);
        return true;
      });
    })(),
  };
}

function readPlainTiers(raw: unknown, tracks: Set<string>): ClaimTier[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((tier) => {
    const row = record(tier);
    if (!row) return [];
    const minPrice = num(row.minPrice ?? row.min_price ?? row.min);
    const maxPrice = num(row.maxPrice ?? row.max_price ?? row.max);
    const entries = (Array.isArray(row.entries) ? row.entries : []).map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null);
    entries.forEach((entry) => {
      if (entry.track) tracks.add(entry.track);
    });
    if (!entries.length) return [];
    return [{ label: pick(row, ["label"]) || tierLabel(minPrice, maxPrice), minPrice, maxPrice, entries }];
  });
}

function sameClaim(entry: ClaimEntry, other: ClaimEntry): boolean {
  if (entry.id && other.id && entry.id === other.id && entry.raceDate === other.raceDate) return true;
  const name = entry.horseName.toLowerCase() === other.horseName.toLowerCase();
  if (!name) return false;
  if (entry.raceDate && other.raceDate && entry.raceDate !== other.raceDate) return false;
  if (entry.raceNumber && other.raceNumber && entry.raceNumber !== other.raceNumber) return false;
  return true;
}

function copyValue(target: ClaimEntry, extra: ClaimEntry): ClaimEntry {
  const next = { ...target, standout: true };
  if (next.ownBlackType !== true && extra.ownBlackType === true) {
    next.ownBlackType = true;
    next.ownBlackTypeText = extra.ownBlackTypeText;
  }
  if (next.damBlackType !== true && extra.damBlackType === true) {
    next.damBlackType = true;
    next.damBlackTypeText = extra.damBlackTypeText;
  }
  if (next.ownStakesWinner == null) next.ownStakesWinner = extra.ownStakesWinner;
  if (next.ownStakesPlaced == null) next.ownStakesPlaced = extra.ownStakesPlaced;
  if (next.damStakesWinner == null) next.damStakesWinner = extra.damStakesWinner;
  if (next.damStakesPlaced == null) next.damStakesPlaced = extra.damStakesPlaced;
  if (next.earningsUsd == null) next.earningsUsd = extra.earningsUsd;
  if (next.earningsRatio == null) next.earningsRatio = extra.earningsRatio;
  if (!next.recordLine) next.recordLine = extra.recordLine;
  if (next.careerStarts == null) next.careerStarts = extra.careerStarts;
  if (!next.ageAndRunway && extra.ageAndRunway) next.ageAndRunway = extra.ageAndRunway;
  if (next.salePriceUsd == null) next.salePriceUsd = extra.salePriceUsd;
  if (next.saleRatio == null) next.saleRatio = extra.saleRatio;
  if (!next.saleNote) next.saleNote = extra.saleNote;
  if (!next.saleComps.length && extra.saleComps.length) next.saleComps = extra.saleComps;
  if (next.compCount == null) next.compCount = extra.compCount;
  if (!next.salesHistoryText) next.salesHistoryText = extra.salesHistoryText;
  if (next.valueScore == null) next.valueScore = extra.valueScore;
  if (next.relativeValueScore == null) next.relativeValueScore = extra.relativeValueScore;
  if (next.percentile == null) next.percentile = extra.percentile;
  if (next.topPercent == null) next.topPercent = extra.topPercent;
  if (next.valueTier == null) next.valueTier = extra.valueTier;
  if (!next.valueTierLabel) next.valueTierLabel = extra.valueTierLabel;
  if (!next.valueTierPhrase) next.valueTierPhrase = extra.valueTierPhrase;
  if (!next.sireStudFeeLabel) next.sireStudFeeLabel = extra.sireStudFeeLabel;
  if (next.sireStudFeeCents == null) next.sireStudFeeCents = extra.sireStudFeeCents;
  if (next.sireStudFeeYear == null) next.sireStudFeeYear = extra.sireStudFeeYear;
  if (!next.sireFarmName) next.sireFarmName = extra.sireFarmName;
  if (next.overallScore == null) next.overallScore = extra.overallScore;
  if (next.stayblzScore == null) next.stayblzScore = extra.stayblzScore;
  if (next.pickScore == null) next.pickScore = extra.pickScore;
  if (!next.dataConfidence) next.dataConfidence = extra.dataConfidence;
  if (next.factorsOnFile == null) next.factorsOnFile = extra.factorsOnFile;
  if (next.factorsTotal == null) next.factorsTotal = extra.factorsTotal;
  if (!next.sexTrackLabel) next.sexTrackLabel = extra.sexTrackLabel;
  if (!next.claimingTagBasis) next.claimingTagBasis = extra.claimingTagBasis;
  if (!next.overallGrade) next.overallGrade = extra.overallGrade;
  if (!next.categoryGrades.length && extra.categoryGrades.length) next.categoryGrades = extra.categoryGrades;
  if (!next.missingCategories.length && extra.missingCategories.length) next.missingCategories = extra.missingCategories;
  if (next.scoreMode === "legacy" && extra.scoreMode !== "legacy") next.scoreMode = extra.scoreMode;
  if (!next.commercialValueEstimate && extra.commercialValueEstimate) {
    next.commercialValuePresent = true;
    next.commercialValueEstimate = extra.commercialValueEstimate;
  } else if (!next.commercialValuePresent && extra.commercialValuePresent) {
    next.commercialValuePresent = true;
    next.commercialValueEstimate = extra.commercialValueEstimate;
  }
  if (!next.valueFactors.some((factor) => factor.value || factor.tone !== "unavailable") && extra.valueFactors.length) {
    next.valueFactors = extra.valueFactors;
  }
  if (!next.whatsGood.length) next.whatsGood = extra.whatsGood;
  if (!next.whatsNotGood.length) next.whatsNotGood = extra.whatsNotGood;
  if (!next.cautions.length) next.cautions = extra.cautions;
  if (!next.highestStakesGrade) next.highestStakesGrade = extra.highestStakesGrade;
  if (next.stakesWins == null) next.stakesWins = extra.stakesWins;
  if (next.stakesPlaced == null) next.stakesPlaced = extra.stakesPlaced;
  if (!next.stakesFinishNote) next.stakesFinishNote = extra.stakesFinishNote;
  if (!next.photo && extra.photo) next.photo = extra.photo;
  if (!next.whyValue) next.whyValue = extra.whyValue;
  if (!next.profilePath) next.profilePath = extra.profilePath;
  if (!next.trainerTrackStats && extra.trainerTrackStats) next.trainerTrackStats = extra.trainerTrackStats;
  if (!next.trainerStayblzMatched && extra.trainerStayblzMatched) next.trainerStayblzMatched = extra.trainerStayblzMatched;
  if (!next.trainerStayblz && extra.trainerStayblz) next.trainerStayblz = extra.trainerStayblz;
  if (next.age == null) next.age = extra.age;
  if (!next.sex) next.sex = extra.sex;
  if (!next.breeding) next.breeding = extra.breeding;
  if (next.vetListChecked == null) next.vetListChecked = extra.vetListChecked;
  if (!next.longLayoff && extra.longLayoff) {
    next.longLayoff = true;
    next.layoffDays = extra.layoffDays;
  }
  return next;
}

function tierKey(label: string): string {
  return label.toLowerCase().replace(/[–—-]/g, "-").replace(/\s+/g, "");
}

function standoutRows(grouped: Record<string, unknown>): unknown[] {
  const keys = Object.keys(grouped);
  const wanted = DISPLAY_TIERS.map((id) => PRICE_TIERS.find((tier) => tier.id === id)?.label ?? "");
  const used = new Set<string>();
  const ordered: string[] = [];
  wanted.forEach((label) => {
    const hit = keys.find((key) => tierKey(key) === tierKey(label));
    if (!hit) return;
    ordered.push(hit);
    used.add(hit);
  });
  keys.forEach((key) => {
    if (!used.has(key)) ordered.push(key);
  });
  return ordered.flatMap((key) => (Array.isArray(grouped[key]) ? grouped[key] : []));
}

function standoutEntries(obj: Record<string, unknown>, listed: ClaimEntry[]): ClaimEntry[] {
  const raw: unknown[] = [];
  const grouped = record(obj.standoutsByTier) ?? record(obj.standouts_by_tier);
  if (grouped) raw.push(...standoutRows(grouped));
  if (Array.isArray(obj.standouts)) raw.push(...obj.standouts);
  const seen = new Set<string>();
  const standouts: ClaimEntry[] = [];
  raw.forEach((item) => {
    const parsed = parseEntry(item);
    if (!parsed) return;
    const match = listed.find((entry) => sameClaim(entry, parsed));
    const next = match ? Object.assign(match, copyValue(match, parsed)) : { ...parsed, standout: true };
    const key = `${next.horseName.toLowerCase()}|${next.raceDate}|${next.raceNumber}`;
    if (seen.has(key)) return;
    seen.add(key);
    standouts.push(next);
  });
  if (standouts.length) return standouts;
  return listed.filter((entry) => entry.standout).sort((left, right) => (left.standoutRank ?? 999) - (right.standoutRank ?? 999) || (left.sortIndex ?? 999) - (right.sortIndex ?? 999));
}

function tierLabel(min: number | null, max: number | null): string {
  if (min == null && max == null) return "Claiming entries";
  if (min == null && max != null) return `Up to ${money(max)}`;
  if (min != null && max == null) return `${money(min)} and up`;
  return `${money(min!)}–${money(max!)}`;
}

export function pedigreeLine(entry: ClaimEntry): string {
  return boardPedigree(entry);
}

/** `Sire x Dam (Dam Sire)` from structured fields, then any stored pedigree string. */
export function boardPedigree(entry: ClaimEntry): string {
  return formatHorsePedigree(entry) || entry.pedigree.trim();
}

export function claimTag(entry: ClaimEntry): string {
  if (entry.claimingLabel) return entry.claimingLabel;
  if (entry.claimingPrice == null) return "";
  return money(entry.claimingPrice);
}

export function sexLine(entry: ClaimEntry): string {
  const raw = `${entry.sexLabel} ${entry.sex}`.replace(/[_-]+/g, " ");
  if (entry.breeding === "gelding" || /\bgelding\b/i.test(raw) || entry.sex.trim().toLowerCase() === "g") return "Gelding";
  if (entry.breeding === "ridgling" || /\bridgling\b/i.test(raw) || entry.sex.trim().toLowerCase() === "r") return "Ridgling";
  if (/\bfilly\b/i.test(raw) || entry.sex.trim().toLowerCase() === "f") return "Filly";
  if (/\bmare\b/i.test(raw) || entry.sex.trim().toLowerCase() === "m") return "Mare";
  if (/\bcolt\b/i.test(raw) || entry.sex.trim().toLowerCase() === "c") return "Colt";
  if (/\b(horse|entire|stallion)\b/i.test(raw) || entry.sex.trim().toLowerCase() === "h") return "Horse";
  if (entry.breeding === "unverified") return "Sex not verified";
  return sexWord(entry.sex) || sexWord(entry.sexLabel);
}

export function ageLabel(entry: ClaimEntry): string {
  return entry.age == null ? "" : `${entry.age}yo`;
}

/** Consistent card identity, such as `4yo • Mare`. */
export function identityMeta(entry: ClaimEntry): string {
  return [ageLabel(entry), sexLine(entry)].filter(Boolean).join(" • ");
}

export function breedingUpsideBadge(entry: ClaimEntry): string {
  if (entry.breeding === "gelding") return "";
  if (entry.breedingUpside || entry.breeding === "breeding") return "Breeding upside";
  return "";
}

/** Same ff_ id the public horse page reads. Kept here so Claim Game does not pull the share module into the parser. */
function formfavProfilePath(code: "gallops" | "harness", name: string, trainer: string): string {
  const payload = {
    code,
    name: name.trim().slice(0, 80),
    breed: "",
    trainer: trainer.trim().slice(0, 80),
    starts: null,
    wins: null,
    places: null,
    log: null,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = "";
  bytes.forEach((byte) => {
    bin += String.fromCharCode(byte);
  });
  const id = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return `/h/ff_${id}`;
}

export function profileHref(entry: ClaimEntry): string {
  if (entry.profilePath) return plainProfilePath(entry.profilePath);
  if (entry.communityHorseId) return `/community/horses/${encodeURIComponent(entry.communityHorseId)}`;
  if (entry.racingHorseId) return `/racing/horses/${encodeURIComponent(entry.racingHorseId)}`;
  if (entry.formfavCode && entry.horseName) return formfavProfilePath(entry.formfavCode, entry.horseName, entry.trainer);
  return "";
}

function timesLabel(ratio: number): string {
  const digits = Number.isInteger(ratio) ? 0 : 1;
  return `${ratio.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}× tag`;
}

export function comparisonChip(kind: "Earnings" | "Sale", amount: number | null, ratio: number | null): string {
  if (amount == null && ratio == null) return "";
  const parts: string[] = [kind];
  if (amount != null) parts.push(money(amount));
  if (ratio != null) parts.push(timesLabel(ratio));
  return parts.join(" ");
}

export type ValueChip = { label: string; detail: string; detailLabel: string };
export type RiskChip = { label: string; tone: "caution" | "muted" };

export function valueChips(entry: ClaimEntry): ValueChip[] {
  const chips: ValueChip[] = [];
  if (entry.ownBlackType) chips.push({ label: "Own black type", detail: entry.ownBlackTypeText, detailLabel: "Own black type" });
  if (entry.damBlackType) chips.push({ label: "Dam black type", detail: entry.damBlackTypeText, detailLabel: "Dam black type" });
  const earnings = comparisonChip("Earnings", entry.earningsUsd, entry.earningsRatio);
  if (earnings) chips.push({ label: earnings, detail: entry.recordLine, detailLabel: "Record" });
  const sale = entry.salePriceUsd != null && entry.salePriceUsd <= 0 ? "" : comparisonChip("Sale", entry.salePriceUsd, entry.saleRatio);
  if (sale) chips.push({ label: sale, detail: "", detailLabel: "" });
  else if (entry.saleNote) chips.push({ label: `Sale ${entry.saleNote}`, detail: "", detailLabel: "" });
  return chips;
}

export function riskChips(entry: ClaimEntry): RiskChip[] {
  const chips: RiskChip[] = [];
  if (entry.scratched) chips.push({ label: "Scratched", tone: "caution" });
  if (entry.alsoEligible) chips.push({ label: "Also eligible", tone: "caution" });
  if (entry.mainTrackOnly) chips.push({ label: "Main track only", tone: "caution" });
  if (entry.longLayoff) chips.push({ label: entry.layoffDays != null ? `Long layoff · ${entry.layoffDays}d` : "Long layoff", tone: "caution" });
  if (entry.vetListChecked === false) chips.push({ label: "Vet's list not checked", tone: "muted" });
  if (entry.layoffChecked === false && !entry.longLayoff) chips.push({ label: "Layoff not checked", tone: "muted" });
  return chips;
}

function tierIdFromValueLabel(label: string): TierId {
  const key = label.toLowerCase().replace(/\s+/g, "");
  if (key.startsWith("under")) return "u10";
  if (key.startsWith("$50")) return "50";
  if (key.startsWith("$25")) return "25";
  if (key.startsWith("$10")) return "10";
  return "all";
}

export function pooledEntries(board: ClaimBoard): ClaimEntry[] {
  if (!board.valueTiers.length) return board.tiers.flatMap((tier) => tier.entries);
  const seen = new Set(board.valueTiers.flatMap((tier) => tier.entries.map((entry) => entry.id)));
  const extra = board.tiers.flatMap((tier) => tier.entries).filter((entry) => !seen.has(entry.id));
  return [...board.valueTiers.flatMap((tier) => tier.entries), ...extra];
}

export function boardGroups(board: ClaimBoard, visible: ClaimEntry[], sort: SortId): DisplayTier[] {
  if (!board.valueTiers.length) return groupByDisplayTier(sortClaimEntries(visible, sort));
  const groups = board.valueTiers.flatMap((tier) => {
    const ids = new Set(tier.entries.map((entry) => entry.id));
    const rows = sortClaimEntries(visible.filter((entry) => ids.has(entry.id)), sort);
    if (!rows.length) return [];
    return [{ id: tierIdFromValueLabel(tier.label), label: tier.label, entries: rows }];
  });
  const seen = new Set(board.valueTiers.flatMap((tier) => tier.entries.map((entry) => entry.id)));
  return [...groups, ...groupByDisplayTier(sortClaimEntries(visible.filter((entry) => !seen.has(entry.id)), sort))];
}

export function standoutGroups(entries: ClaimEntry[]): DisplayTier[] {
  const order: string[] = [];
  const buckets = new Map<string, ClaimEntry[]>();
  entries.forEach((entry) => {
    const label = entry.tierLabel || displayTierLabel(tierIdForPrice(entry.claimingPrice) || "all");
    if (!buckets.has(label)) {
      order.push(label);
      buckets.set(label, []);
    }
    buckets.get(label)?.push(entry);
  });
  return order.map((label) => ({ id: tierIdFromValueLabel(label), label, entries: buckets.get(label) ?? [] }));
}

export function tierIdForPrice(price: number | null): TierId | "" {
  if (price == null || price < 0) return "";
  if (price >= 50000) return "50";
  if (price >= 25000) return "25";
  if (price >= 10000) return "10";
  return "u10";
}

export function displayTierLabel(id: TierId): string {
  return PRICE_TIERS.find((tier) => tier.id === id)?.label ?? "Claiming entries";
}

export type DisplayTier = { id: TierId; label: string; entries: ClaimEntry[] };

export function entryIsOpenRace(entry: ClaimEntry): boolean {
  return entry.isClaiming === false || /not a claiming race/i.test(entry.claimingLabel);
}

export function entryIsClaiming(entry: ClaimEntry): boolean {
  return !entryIsOpenRace(entry);
}

export type RaceGroup = {
  key: string;
  track: string;
  raceNumber: string;
  raceDate: string;
  conditions: string;
  distance: string;
  surface: string;
  purseUsd: number | null;
  purseLabel: string;
  raceType: string;
  entries: ClaimEntry[];
};

function programOrder(entry: ClaimEntry): number {
  const raw = entry.programNumber || entry.postPosition;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : 999;
}

export function groupByRace(entries: ClaimEntry[]): RaceGroup[] {
  const groups = new Map<string, RaceGroup>();
  entries.forEach((entry) => {
    const key = `${entry.track.toLowerCase()}|${entry.raceDate}|${entry.raceNumber}`;
    const current = groups.get(key);
    if (!current) {
      groups.set(key, {
        key,
        track: entry.track,
        raceNumber: entry.raceNumber,
        raceDate: entry.raceDate,
        conditions: entry.conditions,
        distance: entry.distance,
        surface: entry.surface,
        purseUsd: entry.purseUsd,
        purseLabel: entry.purseLabel,
        raceType: entry.raceType,
        entries: [entry],
      });
      return;
    }
    current.entries.push(entry);
    if (!current.conditions) current.conditions = entry.conditions;
    if (!current.distance) current.distance = entry.distance;
    if (!current.surface) current.surface = entry.surface;
    if (current.purseUsd == null) current.purseUsd = entry.purseUsd;
    if (!current.purseLabel) current.purseLabel = entry.purseLabel;
    if (!current.raceType) current.raceType = entry.raceType;
  });
  return [...groups.values()]
    .map((group) => ({
      ...group,
      entries: group.entries.slice().sort((left, right) => programOrder(left) - programOrder(right) || left.horseName.localeCompare(right.horseName)),
    }))
    .sort((left, right) => left.raceDate.localeCompare(right.raceDate) || left.track.localeCompare(right.track) || left.raceNumber.localeCompare(right.raceNumber, undefined, { numeric: true }));
}

export function groupByDisplayTier(entries: ClaimEntry[]): DisplayTier[] {
  const buckets = new Map<TierId, ClaimEntry[]>();
  const loose: ClaimEntry[] = [];
  const open: ClaimEntry[] = [];
  entries.forEach((entry) => {
    if (entryIsOpenRace(entry)) {
      open.push(entry);
      return;
    }
    const id = tierIdForPrice(entry.claimingPrice);
    if (!id) {
      loose.push(entry);
      return;
    }
    buckets.set(id, [...(buckets.get(id) ?? []), entry]);
  });
  const tiers = DISPLAY_TIERS.filter((id) => buckets.has(id)).map((id) => ({ id, label: displayTierLabel(id), entries: buckets.get(id) ?? [] }));
  if (loose.length) tiers.push({ id: "all", label: "Claiming entries", entries: loose });
  if (open.length) tiers.push({ id: "all", label: "Not a claiming race", entries: open });
  return tiers;
}

function categoryRank(entry: ClaimEntry): number {
  if (entry.breeding === "breeding") return 0;
  if (entry.breeding === "ridgling") return 1;
  if (entry.breeding === "unverified") return 2;
  if (entry.breeding === "") return 3;
  return 4;
}

function descNum(left: number | null, right: number | null): number {
  if (left == null && right == null) return 0;
  if (left == null) return 1;
  if (right == null) return -1;
  return right - left;
}

function clockMinutes(entry: ClaimEntry): number {
  const raw = `${entry.postTimeLocal} ${entry.postTime}`;
  const match = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(raw);
  if (!match) return Number.MAX_SAFE_INTEGER;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const suffix = match[3]?.toUpperCase();
  if (suffix === "PM" && hour < 12) hour += 12;
  if (suffix === "AM" && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function sortCompare(left: ClaimEntry, right: ClaimEntry, sort: SortId): number {
  if (sort === "earnings") return descNum(left.earningsRatio, right.earningsRatio) || descNum(left.earningsUsd, right.earningsUsd);
  if (sort === "sale") return descNum(left.saleRatio, right.saleRatio) || descNum(left.salePriceUsd, right.salePriceUsd);
  if (sort === "tag") return descNum(left.claimingPrice, right.claimingPrice);
  if (sort === "name") return left.horseName.localeCompare(right.horseName);
  if (sort === "post") {
    const date = left.raceDate.localeCompare(right.raceDate);
    return date || clockMinutes(left) - clockMinutes(right);
  }
  return descNum(left.valueScore, right.valueScore) || descNum(left.earningsRatio, right.earningsRatio) || descNum(left.saleRatio, right.saleRatio);
}

export function sortClaimEntries(entries: ClaimEntry[], sort: SortId): ClaimEntry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      if (sort === "report") {
        if (left.entry.sortIndex != null || right.entry.sortIndex != null) {
          return (left.entry.sortIndex ?? Number.MAX_SAFE_INTEGER) - (right.entry.sortIndex ?? Number.MAX_SAFE_INTEGER);
        }
        const category = categoryRank(left.entry) - categoryRank(right.entry);
        if (category) return category;
      }
      return sortCompare(left.entry, right.entry, sort) || left.index - right.index;
    })
    .map((item) => item.entry);
}

export function splitBreeding(entries: ClaimEntry[]): { prospects: ClaimEntry[]; geldings: ClaimEntry[] } {
  const prospects: ClaimEntry[] = [];
  const geldings: ClaimEntry[] = [];
  entries.forEach((entry) => {
    if (entry.breeding === "gelding") geldings.push(entry);
    else prospects.push(entry);
  });
  return { prospects, geldings };
}

export function raceDates(entries: ClaimEntry[]): string[] {
  return [...new Set(entries.map((entry) => (/^\d{4}-\d{2}-\d{2}/.exec(entry.raceDate)?.[0] ?? "")).filter(Boolean))].sort();
}

export function dateChipLabel(day: string): string {
  return fmtDay(day, { weekday: "short", month: "short", day: "numeric" }) || day;
}

export function scheduleLine(entry: ClaimEntry): string {
  const parts: string[] = [];
  if (entry.track) parts.push(entry.track);
  if (entry.raceNumber) parts.push(/^race\b/i.test(entry.raceNumber) ? entry.raceNumber : `Race ${entry.raceNumber}`);
  if (entry.raceDate) {
    const day = fmtDayOrDate(entry.raceDate);
    if (day) parts.push(day);
  }
  const local = entry.postTimeLocal.trim();
  const raw = local || entry.postTime.trim();
  if (raw && !raw.includes("T")) parts.push(entry.postTimeZone ? `${raw} ${entry.postTimeZone}` : raw);
  else if (entry.postTime) {
    const time = fmtTime(entry.postTime);
    if (time) parts.push(`${time} MT`);
  }
  return parts.join(" · ");
}

export function publishedLabel(iso: string): string {
  if (!iso) return "";
  return fmtDateTime(iso) || iso;
}

export function uncheckedLabel(salesChecked: boolean, vetChecked: boolean): string {
  if (!salesChecked && !vetChecked) return "Not checked: sales, vet";
  if (!salesChecked) return "Not checked: sales";
  if (!vetChecked) return "Not checked: vet";
  return "";
}

export function emptyCopy(reason: string, filtered: boolean): { title: string; body: string } {
  const text = reason.trim();
  if (text && !/^no results\.?$/i.test(text)) return { title: "Nothing matches on the board", body: text };
  if (filtered) {
    return {
      title: "No claiming entries match",
      body: "No upcoming claiming or optional-claiming entries match these filters. Widen the price, sex, date, value signals, risk flags, track, or stallion. This board is not filled with sample horses.",
    };
  }
  return {
    title: "No upcoming claiming entries",
    body: "Claiming and optional-claiming entries show up here when the race office publishes them. Nothing on this page is a sample horse.",
  };
}

export function priceLine(status: ClaimStatus): string {
  if (status.priceFormatted) return status.priceFormatted;
  if (status.priceCents != null) return money(status.priceCents / 100);
  return "";
}

/**
 * Default while status is unknown or an older payload omits `free`.
 * Paid mode is only `status.free === false`.
 */
export const CLAIM_GAME_FREE = true;
export const CLAIM_GAME_PRICE = "Free";
export const CLAIM_GAME_FREE_COPY = "Claim Game is free right now while we refine it.";

/** Free unless the backend status says Claim Game is paid. */
export function claimGameIsFree(status?: { free?: boolean } | null): boolean {
  if (status?.free === false) return false;
  return CLAIM_GAME_FREE;
}

export function subscriptionPrice(status?: Pick<ClaimStatus, "free" | "priceFormatted" | "interval" | "priceCents"> | null): string {
  if (claimGameIsFree(status)) return CLAIM_GAME_PRICE;
  if (!status) return CLAIM_GAME_PRICE;
  const formatted = status.priceFormatted.trim();
  const monthly = /month/i.test(status.interval) || /month/i.test(formatted);
  if (status.priceCents != null && monthly) return `${money(status.priceCents / 100)}/month`;
  if (formatted && monthly && !/month/i.test(formatted)) return `${formatted.replace(/\s*per month/i, "").trim()}/month`;
  if (formatted) return formatted;
  if (status.priceCents != null) return money(status.priceCents / 100);
  return "";
}

export function claimConsentCopy(status: ClaimStatus): string {
  const text = status.consentText.trim();
  if (claimGameIsFree(status)) return CLAIM_GAME_FREE_COPY;
  return text;
}

export function claimHasBoardAccess(status: ClaimStatus | null | undefined): boolean {
  if (claimGameIsFree(status)) return true;
  return Boolean(status && (status.hasAccess || status.complimentary));
}

/** Plan the Subscribe button can buy. Null when paid mode has no usable catalog plan. */
export function claimGameCheckoutPlan(status: ClaimStatus | null | undefined): {
  id: string;
  name: string;
  amount: number;
  interval: "month" | "year";
} | null {
  if (!status || claimGameIsFree(status) || status.complimentary || status.hasAccess) return null;
  const id = status.planId?.trim() ?? "";
  if (!id || status.purchasable === false) return null;
  if (status.priceCents == null || status.priceCents <= 0) return null;
  return {
    id,
    name: status.planName.trim() || "Stayblz Claim Game",
    amount: status.priceCents,
    interval: status.interval.trim().toLowerCase() === "year" ? "year" : "month",
  };
}

export function intervalWords(interval: string): string {
  const value = interval.trim().toLowerCase();
  if (!value) return "";
  if (value === "month" || value === "monthly") return "per month";
  if (value === "year" || value === "yearly" || value === "annual") return "per year";
  if (value === "week" || value === "weekly") return "per week";
  return interval.trim();
}

export function billingHref(fromApi?: string): string {
  const fallback = "/billing/methods?returnTo=/claim-game";
  const raw = fromApi && fromApi.startsWith("/") && !fromApi.startsWith("//") && !fromApi.includes("://") ? fromApi : "/billing/methods";
  const split = raw.indexOf("?");
  const path = split >= 0 ? raw.slice(0, split) : raw;
  if (path !== "/billing/methods" && !path.startsWith("/billing/")) return fallback;
  const params = new URLSearchParams(split >= 0 ? raw.slice(split + 1) : "");
  if (!params.get("returnTo")) params.set("returnTo", "/claim-game");
  if (path === "/billing/methods" && params.get("returnTo") === "/claim-game") return "/billing/methods?returnTo=/claim-game";
  return `${path}?${params.toString()}`;
}

export function parseStatus(value: unknown): ClaimStatus | null {
  const obj = record(value);
  if (!obj) return null;
  if (typeof obj.available !== "boolean" && typeof obj.hasAccess !== "boolean" && typeof obj.has_access !== "boolean") return null;
  const available = obj.available === false ? false : true;
  const planId = pick(obj, ["planId", "plan_id"]) || null;
  const paid = obj.free === false || obj.free === 0 || obj.free === "0" || obj.free === "false" || obj.free === "off";
  return {
    available,
    hasAccess: flag(obj.hasAccess ?? obj.has_access),
    hasConsent: flag(obj.hasConsent ?? obj.has_consent),
    hasPaymentMethod: flag(obj.hasPaymentMethod ?? obj.has_payment_method),
    complimentary: flag(obj.complimentary),
    free: !paid,
    planName: pick(obj, ["planName", "plan_name"]),
    priceCents: num(obj.priceCents ?? obj.price_cents),
    priceFormatted: pick(obj, ["priceFormatted", "price_formatted"]),
    interval: pick(obj, ["interval"]),
    consentVersion: pick(obj, ["consentVersion", "consent_version"]),
    consentText: pick(obj, ["consentText", "consent_text"]),
    billingReturnPath: billingHref(pick(obj, ["billingReturnPath", "billing_return_path"])),
    planId,
    subscriptionStatus: pick(obj, ["subscriptionStatus", "subscription_status"]),
    purchasable: obj.purchasable == null ? Boolean(planId) && paid : flag(obj.purchasable),
  };
}

function sexId(value: string): SexId {
  const token = value.toLowerCase().replace(/[\s-]+/g, "_");
  if (["fm", "filly_mare", "fillies", "fillies_and_mares", "mares", "female"].includes(token)) return "fm";
  if (["cg", "colt_gelding", "colts", "colts_and_geldings", "geldings", "male"].includes(token)) return "cg";
  return "all";
}

function tierId(value: string, min: number | null, max: number | null): TierId {
  if (PRICE_TIERS.some((tier) => tier.id === value)) return value as TierId;
  const exact = PRICE_TIERS.find((tier) => tier.id !== "all" && tier.min === min && tier.max === max);
  if (exact) return exact.id;
  if (min == null && max != null && max < 10000) return "u10";
  if (min != null && max == null && min >= 50000) return "50";
  if (min != null && min >= 25000 && min < 50000) return "25";
  if (min != null && min >= 10000 && min < 25000) return "10";
  return "all";
}

function statusFilter(value: string): StatusFilter {
  const status = pipelineStatus(value);
  return status || "all";
}

export function parseProfile(value: unknown): ScoutingProfile | null {
  const root = record(value);
  if (!root) return null;
  const obj = record(root.profile) ?? root;
  const keys = ["minPrice", "min_price", "maxPrice", "max_price", "sex", "track", "targetStallion", "target_stallion", "notifyOnNewMatches", "notify_on_new_matches", "postTimeReminder", "post_time_reminder", "priceTier", "price_tier", "days", "status", "optionalOnly", "optionalClaiming"];
  if (!keys.some((key) => key in obj)) return null;
  const min = num(obj.minPrice ?? obj.min_price);
  const max = num(obj.maxPrice ?? obj.max_price);
  const days = num(obj.days);
  return {
    filters: {
      tier: tierId(pick(obj, ["priceTier", "price_tier"]), min, max),
      sex: sexId(pick(obj, ["sex"])),
      status: statusFilter(pick(obj, ["status"])),
      optionalOnly: flag(obj.optionalOnly ?? obj.optionalClaiming ?? obj.optional_claiming),
      track: pick(obj, ["track"]),
      targetStallion: pick(obj, ["targetStallion", "target_stallion"]),
      notifyOnNewMatches: flag(obj.notifyOnNewMatches ?? obj.notify_on_new_matches),
      postTimeReminder: flag(obj.postTimeReminder ?? obj.post_time_reminder),
      days: days != null && days > 0 ? Math.min(366, Math.round(days)) : null,
      valueSignals: [],
      breeding: "all",
      date: "",
      risks: [],
      sort: "report",
    },
  };
}

export function boardQuery(filters: Filters, reportId = "", page: BoardPage = {}): string {
  const params = new URLSearchParams();
  if (reportId) params.set("reportId", reportId);
  const tier = PRICE_TIERS.find((item) => item.id === filters.tier) ?? PRICE_TIERS[0];
  if (tier.min != null) params.set("minPrice", String(tier.min));
  if (tier.max != null) params.set("maxPrice", String(tier.max));
  const sex = SEX_FILTERS.find((item) => item.id === filters.sex)?.value ?? "";
  if (sex) params.set("sex", sex);
  if (filters.track.trim()) params.set("track", filters.track.trim());
  if (filters.targetStallion.trim()) params.set("targetStallion", filters.targetStallion.trim());
  if (filters.days != null) params.set("days", String(filters.days));
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.optionalOnly) params.set("optionalOnly", "1");
  if (filters.breeding !== "all") params.set("breeding", filters.breeding);
  if (filters.date) params.set("date", filters.date);
  if (filters.sort && filters.sort !== "report") params.set("sort", filters.sort);
  if (filters.valueSignals.length) params.set("valueSignals", filters.valueSignals.join(","));
  if (filters.risks.length) params.set("risks", filters.risks.join(","));
  if (page.search?.trim()) params.set("q", page.search.trim());
  if (page.summaryOnly) params.set("summaryOnly", "1");
  if (page.limit != null) params.set("limit", String(page.limit));
  if (page.offset != null) params.set("offset", String(page.offset));
  return params.toString();
}

export function profileBody(filters: Filters): Record<string, unknown> {
  const tier = PRICE_TIERS.find((item) => item.id === filters.tier) ?? PRICE_TIERS[0];
  const sex = SEX_FILTERS.find((item) => item.id === filters.sex)?.value ?? "";
  return {
    priceTier: filters.tier,
    minPrice: tier.min,
    maxPrice: tier.max,
    sex,
    status: filters.status,
    optionalOnly: filters.optionalOnly,
    track: filters.track.trim(),
    targetStallion: filters.targetStallion.trim(),
    notifyOnNewMatches: filters.notifyOnNewMatches,
    postTimeReminder: filters.postTimeReminder,
    ...(filters.days != null ? { days: filters.days } : {}),
  };
}

export function filtersActive(filters: Filters, search = ""): boolean {
  return filters.tier !== "all" || filters.sex !== "all" || filters.status !== "all" || filters.optionalOnly || filters.breeding !== "all" || Boolean(filters.date || filters.valueSignals.length || filters.risks.length || filters.track.trim() || filters.targetStallion.trim() || search.trim());
}

export function inPriceTier(price: number | null, tier: TierId): boolean {
  if (tier === "all") return true;
  if (price == null) return false;
  const band = PRICE_TIERS.find((item) => item.id === tier);
  if (!band) return true;
  if (band.min != null && price < band.min) return false;
  if (band.max != null && price > band.max) return false;
  return true;
}

function sexBucket(sex: string): SexId | "" {
  const value = sex.toLowerCase();
  if (/filly|mare/.test(value)) return "fm";
  if (/colt|gelding|ridgling|\bhorse\b/.test(value)) return "cg";
  return "";
}

export function passesFilters(entry: ClaimEntry, filters: Filters, search = ""): boolean {
  if (filters.status !== "all" && entry.status !== filters.status) return false;
  if (filters.optionalOnly && !entry.isOptionalClaiming) return false;
  if (!inPriceTier(entry.claimingPrice, filters.tier)) return false;
  if (filters.track.trim() && entry.track.toLowerCase() !== filters.track.trim().toLowerCase()) return false;
  const bucket = sexBucket(entry.sex);
  if (filters.sex !== "all" && bucket && bucket !== filters.sex) return false;
  const stallion = filters.targetStallion.trim().toLowerCase();
  if (stallion) {
    const blob = [entry.sire, entry.dam, entry.damSire, entry.pedigree, entry.scoutBrief?.crossNotes, entry.scoutBrief?.summaryNotes].join(" ").toLowerCase();
    if (!blob.includes(stallion)) return false;
  }
  const needle = search.trim().toLowerCase();
  if (needle) {
    const blob = [entry.horseName, entry.sire, entry.dam, entry.damSire, entry.track, entry.trainer].join(" ").toLowerCase();
    if (!blob.includes(needle)) return false;
  }
  if (filters.valueSignals.includes("ownBlackType") && !entry.ownBlackType) return false;
  if (filters.valueSignals.includes("damBlackType") && !entry.damBlackType) return false;
  if (filters.valueSignals.includes("standouts") && !entry.standout) return false;
  if (filters.breeding === "breeding" && entry.breeding !== "breeding") return false;
  if (filters.breeding === "gelding" && entry.breeding !== "gelding") return false;
  if (filters.date && !entry.raceDate.startsWith(filters.date)) return false;
  if (filters.risks.includes("scratched") && !entry.scratched) return false;
  if (filters.risks.includes("alsoEligible") && !entry.alsoEligible) return false;
  if (filters.risks.includes("mainTrackOnly") && !entry.mainTrackOnly) return false;
  if (filters.risks.includes("longLayoff") && !entry.longLayoff) return false;
  return true;
}

function watchEntry(obj: Record<string, unknown>, horseName: string): ClaimEntry {
  const parsed = parseEntry({ ...obj, horseName, name: horseName });
  if (parsed) return parsed;
  return {
    id: pick(obj, ["entryId", "entry_id", "valueEntryId", "value_entry_id", "horseKey", "horse_key"]) || horseName,
    horseName,
    sire: "",
    dam: "",
    damSire: "",
    pedigree: "",
    sex: "",
    claimingPrice: null,
    claimingLabel: "",
    isOptionalClaiming: false,
    optionalClaimNote: "",
    track: "",
    raceNumber: "",
    raceDate: "",
    postTime: "",
    postTimeLocal: "",
    postTimeZone: "",
    reEntered: false,
    salesChecked: false,
    vetChecked: false,
    communityHorseId: "",
    racingHorseId: "",
    formfavCode: "",
    formfavRunnerId: null,
    briefId: "",
    status: "new",
    managerNotes: "",
    scoutBrief: readBrief(obj.scoutBrief ?? obj.scout_brief ?? obj, ["id", "briefId", "brief_id", "scoutBriefId", "scout_brief_id"]),
    age: null,
    sexLabel: "",
    sexAgeLabel: "",
    breeding: "",
    profilePath: "",
    equibaseUrl: "",
    ownBlackType: null,
    ownBlackTypeText: "",
    damBlackType: null,
    damBlackTypeText: "",
    ownStakesWinner: null,
    ownStakesPlaced: null,
    damStakesWinner: null,
    damStakesPlaced: null,
    earningsUsd: null,
    earningsRatio: null,
    recordLine: "",
    careerStarts: null,
    ageAndRunway: null,
    salePriceUsd: null,
    saleRatio: null,
    saleNote: "",
    saleComps: [],
    compCount: null,
    valueScore: null,
    whyValue: "",
    standout: false,
    scratched: false,
    alsoEligible: false,
    mainTrackOnly: false,
    longLayoff: false,
    layoffDays: null,
    vetListChecked: null,
    layoffChecked: null,
    trainer: "",
    trainerTrackStats: null,
    trainerStayblzMatched: false,
    trainerStayblz: null,
    jockey: "",
    owner: "",
    morningLine: "",
    postPosition: "",
    raceType: "",
    isClaiming: null,
    classDrop: false,
    breedingUpside: false,
    tierLabel: "",
    valueEntryId: "",
    standoutRank: null,
    sortIndex: null,
    distance: "",
    surface: "",
    conditions: "",
    purseUsd: null,
    purseLabel: "",
    programNumber: "",
    claimBoxNote: "",
    whyPills: [],
    whySummary: "",
    firstDamText: "",
    salesHistoryText: "",
    matchType: "",
    missedRules: [],
    relativeValueScore: null,
    percentile: null,
    topPercent: null,
    valueTier: null,
    valueTierLabel: "",
    valueTierPhrase: "",
    sireStudFeeLabel: "",
    sireStudFeeCents: null,
    sireStudFeeYear: null,
    sireFarmName: "",
    overallScore: null,
    stayblzScore: null,
    pickScore: null,
    dataConfidence: "",
    factorsOnFile: null,
    factorsTotal: null,
    sexTrackLabel: "",
    claimingTagBasis: "",
    overallGrade: "",
    categoryGrades: [],
    missingCategories: [],
    scoreMode: "legacy",
    commercialValueEstimate: null,
    commercialValuePresent: false,
    valueFactors: [],
    whatsGood: [],
    whatsNotGood: [],
    cautions: [],
    highestStakesGrade: "",
    stakesWins: null,
    stakesPlaced: null,
    stakesFinishNote: "",
    photo: parseClaimPhoto(obj.photo ?? obj.horsePhoto ?? obj.horse_photo),
  };
}

function watchAlertOn(row: Record<string, unknown>): boolean {
  return flag(row.postTimeAlert ?? row.post_time_alert ?? row.alertBeforePost ?? row.alert_before_post ?? row.alert);
}

export function parseWatchItem(value: unknown): WatchItem | null {
  const obj = record(value);
  const row = record(obj?.item) ?? obj;
  if (!row) return null;
  return parseWatchlist([row])?.[0] ?? null;
}

export function parseWatchlist(value: unknown): WatchItem[] | null {
  const obj = record(value);
  const list = Array.isArray(value) ? value : obj ? obj.watchlist ?? obj.items ?? obj.targets ?? obj.horses ?? obj.entries : null;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item) => {
    const row = record(item);
    if (!row) return [];
    const nested = record(row.entry) ?? record(row.horse);
    const horseName = pick(row, ["horseName", "horse_name", "name"]) || (nested ? pick(nested, ["horseName", "name"]) : "");
    if (!horseName) return [];
    const watchId = pick(row, ["id"]);
    const horseKey = pick(row, ["horseKey", "horse_key"]) || (nested ? pick(nested, ["horseKey", "horse_key"]) : "");
    const source: Record<string, unknown> = nested ? { ...nested, ...row, horseName } : { ...row, horseName };
    const entryId =
      pick(row, ["entryId", "entry_id", "valueEntryId", "value_entry_id"]) ||
      (nested ? pick(nested, ["entryId", "entry_id", "valueEntryId", "value_entry_id", "id"]) : "") ||
      horseKey;
    if (watchId && source.id === watchId) {
      if (entryId) source.id = entryId;
      else delete source.id;
    }
    const entry = watchEntry(source, horseName);
    const id = watchId || entry.id;
    return [{
      id,
      entryId: entryId || entry.id,
      horseKey,
      horseName,
      postTimeAlert: watchAlertOn(row) || (nested ? watchAlertOn(nested) : false),
      stallionCrossNote: pick(row, ["stallionCrossNote", "stallion_cross_note", "crossNote", "cross_note"]),
      salesChecked: flag(row.salesChecked ?? row.sales_checked),
      vetChecked: flag(row.vetChecked ?? row.vet_checked),
      notes: pick(row, ["notes", "personalNotes", "personal_notes", "scoutNotes", "scout_notes"]),
      entry: {
        ...entry,
        id: entryId || entry.id,
        salesChecked: flag(row.salesChecked ?? row.sales_checked ?? entry.salesChecked),
        vetChecked: flag(row.vetChecked ?? row.vet_checked ?? entry.vetChecked),
      },
    }];
  });
}

export function watchFor(entry: ClaimEntry, items: WatchItem[]): WatchItem | null {
  const byId = items.find((item) => item.entryId === entry.id || item.entry.id === entry.id || item.entry.valueEntryId === entry.id || (entry.valueEntryId && (item.entryId === entry.valueEntryId || item.entry.valueEntryId === entry.valueEntryId)));
  if (byId) return byId;
  return items.find((item) => item.horseName.toLowerCase() === entry.horseName.toLowerCase() && item.entry.raceDate === entry.raceDate && item.entry.raceNumber === entry.raceNumber) ?? null;
}

export function parseVirtualList(value: unknown): TrackedHorse[] | null {
  const obj = record(value);
  const list = Array.isArray(value) ? value : obj ? obj.horses ?? obj.items : null;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item) => {
    const row = record(item);
    if (!row) return [];
    const id = pick(row, ["id"]);
    const name = pick(row, ["name", "horseName"]);
    if (!id || !name) return [];
    const formfav = record(row.formfav);
    return [{
      id,
      name,
      communityHorseId: pick(row, ["communityHorseId", "community_horse_id"]),
      racingHorseId: pick(row, ["racingHorseId", "racing_horse_id"]),
      formfavName: formfav ? pick(formfav, ["name"]) : "",
      formfavCode: formfav ? pick(formfav, ["code"]) : "",
    }];
  });
}

export function matchTracked(entry: ClaimEntry, horses: TrackedHorse[]): string {
  if (entry.communityHorseId) return horses.find((horse) => horse.communityHorseId === entry.communityHorseId)?.id ?? "";
  if (entry.racingHorseId) return horses.find((horse) => horse.racingHorseId === entry.racingHorseId)?.id ?? "";
  if (entry.formfavCode && entry.horseName) {
    const name = entry.horseName.toLowerCase();
    return horses.find((horse) => horse.formfavCode === entry.formfavCode && horse.formfavName.toLowerCase() === name)?.id ?? "";
  }
  const name = entry.horseName.toLowerCase();
  if (!name) return "";
  return horses.find((horse) => horse.name.toLowerCase() === name)?.id ?? "";
}

export function virtualAddBody(entry: ClaimEntry): Record<string, unknown> | null {
  const notes = "Added from Claim Game";
  if (entry.communityHorseId) return { source: "community", communityHorseId: entry.communityHorseId, notes };
  if (entry.racingHorseId) return { source: "racing", racingHorseId: entry.racingHorseId, notes };
  if (entry.horseName && entry.formfavCode) {
    return {
      source: "formfav",
      formfavName: entry.horseName,
      formfavCode: entry.formfavCode,
      ...(entry.formfavRunnerId ? { formfavRunnerId: entry.formfavRunnerId } : {}),
      notes,
    };
  }
  if (!entry.horseName) return null;
  return {
    source: "manual",
    name: entry.horseName,
    ...(entry.sire ? { sire: entry.sire } : {}),
    ...(entry.dam ? { dam: entry.dam } : {}),
    ...(entry.sex ? { sex: entry.sex } : {}),
    notes,
  };
}

export function virtualStateQuery(entry: ClaimEntry): string {
  if (entry.communityHorseId) return `communityHorseId=${encodeURIComponent(entry.communityHorseId)}`;
  if (entry.racingHorseId) return `racingHorseId=${encodeURIComponent(entry.racingHorseId)}`;
  if (entry.formfavCode && entry.horseName) {
    return `formfavName=${encodeURIComponent(entry.horseName)}&formfavCode=${encodeURIComponent(entry.formfavCode)}`;
  }
  return "";
}

export function virtualHorseId(value: unknown): string {
  const obj = record(value);
  const horse = record(obj?.horse) ?? obj;
  return horse ? pick(horse, ["id"]) : "";
}

export function watchCreateBody(entry: ClaimEntry, patch: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {
    entryId: entry.valueEntryId || entry.id,
    horseName: entry.horseName,
    track: entry.track,
    raceNumber: entry.raceNumber,
    raceDate: entry.raceDate,
    postTime: entry.postTime,
    postTimeLocal: entry.postTimeLocal,
    postTimeZone: entry.postTimeZone,
    claimingPrice: entry.claimingPrice,
    claimingLabel: entry.claimingLabel,
    isOptionalClaiming: entry.isOptionalClaiming,
    reEntered: entry.reEntered,
    sire: entry.sire,
    dam: entry.dam,
    damSire: entry.damSire,
    pedigree: entry.pedigree,
    sex: entry.sex,
    communityHorseId: entry.communityHorseId,
    racingHorseId: entry.racingHorseId,
    formfavCode: entry.formfavCode,
    formfavRunnerId: entry.formfavRunnerId,
    ...patch,
  };
  return Object.fromEntries(Object.entries(body).filter(([, item]) => item !== "" && item != null));
}

function coverageParts(obj: Record<string, unknown>) {
  const nested = record(obj.coverage) ?? record(obj.scanCoverage) ?? record(obj.scan);
  const note = typeof obj.coverage === "string" ? str(obj.coverage) : nested ? pick(nested, ["note", "summary", "label"]) : "";
  return {
    races: num(obj.racesScanned ?? obj.races_scanned ?? nested?.races ?? nested?.racesScanned ?? nested?.races_scanned),
    horses: num(obj.horsesScanned ?? obj.horses_scanned ?? nested?.horses ?? nested?.horsesScanned ?? nested?.horses_scanned),
    note: note || pick(obj, ["coverageNote", "coverage_note"]),
  };
}

function reportStamp(date: string, publishedAt: string): number {
  const raw = publishedAt || date;
  if (!raw) return 0;
  const time = Date.parse(raw.includes("T") ? raw : `${raw}T12:00:00Z`);
  return Number.isFinite(time) ? time : 0;
}

function parseReport(value: unknown): ClaimReport | null {
  const obj = record(value);
  if (!obj) return null;
  const date = pick(obj, ["date", "reportDate", "report_date"]);
  const publishedAt = pick(obj, ["publishedAt", "published_at"]);
  const id = pick(obj, ["id", "reportId", "report_id"]) || date || publishedAt;
  const label = pick(obj, ["label", "title"]) || fmtDayOrDate(date) || publishedLabel(publishedAt);
  if (!id || !label) return null;
  const coverage = coverageParts(obj);
  return {
    id,
    label,
    date,
    publishedAt,
    racesScanned: coverage.races,
    horsesScanned: coverage.horses,
    claimersScouted: num(obj.claimersScouted ?? obj.claimers_scouted),
    shortlisted: num(obj.shortlisted),
    watching: num(obj.watching),
    coverage: coverage.note,
    board: Array.isArray(obj.tiers) ? parseBoard(obj) : null,
  };
}

export function parseReports(value: unknown): ClaimReport[] | null {
  const obj = record(value);
  const list = Array.isArray(value) ? value : obj ? obj.reports ?? obj.items : null;
  if (!Array.isArray(list)) return null;
  return list
    .map(parseReport)
    .filter((item): item is ClaimReport => item !== null)
    .sort((a, b) => reportStamp(b.date, b.publishedAt) - reportStamp(a.date, a.publishedAt));
}

export function coverageLine(report: ClaimReport): string {
  const parts: string[] = [];
  if (report.racesScanned != null) parts.push(`${report.racesScanned} races scanned`);
  if (report.horsesScanned != null) parts.push(`${report.horsesScanned} horses scanned`);
  if (report.coverage) parts.push(report.coverage);
  return parts.join(" · ");
}

export function latestReportAt(reports: ClaimReport[], entries: ClaimEntry[]): string {
  const stamps = [
    ...reports.map((report) => ({ at: report.publishedAt || report.date, time: reportStamp(report.date, report.publishedAt) })),
    ...entries.map((entry) => {
      const at = entry.scoutBrief?.publishedAt ?? "";
      const time = Date.parse(at);
      return { at, time: Number.isFinite(time) ? time : 0 };
    }),
  ].filter((item) => item.at && item.time > 0);
  stamps.sort((a, b) => b.time - a.time);
  return stamps[0]?.at ?? "";
}

export function dashboardKpis(report: ClaimReport | null, entries: ClaimEntry[], tracked: number, latestAt: string): DashboardKpis {
  if (!report && entries.length === 0 && !latestAt) {
    return { claimersScouted: null, racesScanned: null, horsesScanned: null, shortlisted: null, watching: null, tracked: null, latestAt: "" };
  }
  return {
    claimersScouted: report?.claimersScouted ?? entries.length,
    racesScanned: report?.racesScanned ?? null,
    horsesScanned: report?.horsesScanned ?? null,
    shortlisted: report?.shortlisted ?? entries.filter((entry) => entry.status === "shortlisted").length,
    watching: report?.watching ?? entries.filter((entry) => entry.status === "watching").length,
    tracked,
    latestAt,
  };
}

export function kpiText(value: number | null): string {
  return value == null ? "—" : String(value);
}
