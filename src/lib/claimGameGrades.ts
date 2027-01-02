/**
 * Claim Game 5-category grades.
 * Uses backend overallGrade / categoryGrades when present, otherwise scores
 * populated categories from the entry and pick-card fields. Empty categories
 * stay off the card.
 */

import { formatStayblzSexTrack, sexTrackFromSex } from "../stayblz/stayblzScore";
import { formatSaleHistoryText, hasSaleHistory, saleHistoryLines, type SaleComp } from "../claim-game/saleHistory";

export const LETTER_GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D"] as const;
export type LetterGrade = (typeof LETTER_GRADES)[number];

export const CLAIM_CATEGORIES = [
  { id: "claimValue", label: "Claim Value" },
  { id: "raceRecord", label: "Race Record" },
  { id: "pedigreeSire", label: "Pedigree & Sire" },
  { id: "blackTypeFamily", label: "Black Type & Family" },
  { id: "auctionMarket", label: "Auction Market" },
] as const;

export type ClaimCategoryId = (typeof CLAIM_CATEGORIES)[number]["id"];

export type ClaimCategoryGrade = {
  id: ClaimCategoryId;
  label: string;
  grade: LetterGrade;
  detail: string;
  score: number;
  bar: number;
};

export type ClaimGradeFactor = {
  id: string;
  value: string;
  tone: string;
  points: number | null;
  weight: number | null;
};

export type ClaimCategoryGradeInput = {
  id: ClaimCategoryId;
  grade: LetterGrade | "";
  detail: string;
  score: number | null;
};

export type AgeAndRunway = {
  points: number;
  age: number | null;
  careerStarts: number | null;
  label: "Age & runway";
  summary: string;
};

export type ClaimGradeSource = {
  claimingPrice: number | null;
  purseUsd: number | null;
  earningsUsd: number | null;
  earningsRatio: number | null;
  recordLine: string;
  careerStarts: number | null;
  layoffDays: number | null;
  longLayoff: boolean;
  sex: string;
  sexLabel: string;
  sexTrackLabel: string;
  age: number | null;
  ageAndRunway: AgeAndRunway | null;
  sire: string;
  dam: string;
  damSire: string;
  pedigree: string;
  sireStudFeeLabel: string;
  sireStudFeeCents: number | null;
  sireFarmName: string;
  ownBlackType: boolean | null;
  ownBlackTypeText: string;
  damBlackType: boolean | null;
  damBlackTypeText: string;
  firstDamText: string;
  ownStakesWinner: boolean | null;
  ownStakesPlaced: boolean | null;
  damStakesWinner: boolean | null;
  damStakesPlaced: boolean | null;
  salePriceUsd: number | null;
  saleRatio: number | null;
  saleComps: SaleComp[];
  salesHistoryText: string;
  stayblzScore: number | null;
  overallScore: number | null;
  pickScore: number | null;
  relativeValueScore: number | null;
  valueScore: number | null;
  valueTierLabel: string;
  valueTierPhrase: string;
  claimingTagBasis: string;
  overallGrade: string;
  categoryGrades: ClaimCategoryGradeInput[];
  missingCategories: ClaimCategoryId[];
  commercialValueEstimate: { label: string; lowUsd: number | null; highUsd: number | null } | null;
  valueFactors: ClaimGradeFactor[];
};

export type ClaimGameGradeView = {
  score: number | null;
  overallGrade: LetterGrade | "";
  tierLabel: string;
  basedOn: string;
  populatedCount: number;
  categories: ClaimCategoryGrade[];
  missing: ClaimCategoryId[];
  missingLine: string;
  sexTrackLabel: string;
  claimingTagBasis: string;
  poolRank: string;
  ageAndRunway: AgeAndRunway | null;
};

export const AGE_RUNWAY_MIN = -12;
export const AGE_RUNWAY_MAX = 8;

export function clampAgeRunwayPoints(points: number): number {
  return Math.max(AGE_RUNWAY_MIN, Math.min(AGE_RUNWAY_MAX, Math.round(points)));
}

function ageRunwayAgePoints(age: number | null): number {
  if (age == null) return 0;
  if (age <= 2) return 6;
  if (age === 3) return 4;
  if (age === 4) return 2;
  if (age === 5) return 0;
  if (age === 6) return -3;
  if (age === 7) return -6;
  return -8;
}

function ageRunwayStartsPoints(age: number | null, starts: number | null): number {
  if (starts == null) return 0;
  if (starts <= 4 && age != null && age <= 4) return 4;
  if (starts >= 45) return -9;
  if (starts >= 35) return -7;
  if (starts >= 25) return -4;
  return 0;
}

export function ageRunwaySummary(age: number | null, careerStarts: number | null): string {
  const bits = [
    age != null ? `${age}yo` : "",
    careerStarts != null ? `${careerStarts} start${careerStarts === 1 ? "" : "s"}` : "",
    careerStarts != null && careerStarts <= 4 && age != null && age <= 4 ? "lightly raced" : "",
  ].filter(Boolean);
  return bits.join(" · ");
}

export function formatAgeRunwayPoints(points: number): string {
  const value = clampAgeRunwayPoints(points);
  if (value > 0) return `+${value} pts`;
  if (value < 0) return `−${Math.abs(value)} pts`;
  return "0 pts";
}

/** Client-side Age & runway when the backend omitted the adjustment. */
export function computeAgeAndRunway(age: number | null, careerStarts: number | null): AgeAndRunway | null {
  if (age == null && careerStarts == null) return null;
  const points = clampAgeRunwayPoints(ageRunwayAgePoints(age) + ageRunwayStartsPoints(age, careerStarts));
  return {
    points,
    age,
    careerStarts,
    label: "Age & runway",
    summary: ageRunwaySummary(age, careerStarts),
  };
}

function isAgeRunwayToken(value: unknown): boolean {
  const token = str(value).toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return token === "age runway" || token === "age and runway" || token === "age & runway";
}

export function parseAgeAndRunway(value: unknown): AgeAndRunway | null {
  const obj = record(value);
  if (!obj) return null;
  const labeled = isAgeRunwayToken(obj.key ?? obj.id ?? obj.factor ?? obj.label ?? obj.name);
  const points = num(obj.points ?? obj.adjustment ?? obj.pts ?? obj.score);
  if (points == null && !labeled) return null;
  if (points == null) return null;
  const ageRaw = num(obj.age);
  const startsRaw = num(obj.careerStarts ?? obj.career_starts ?? obj.starts);
  const age = ageRaw != null && ageRaw >= 1 && ageRaw <= 40 ? Math.round(ageRaw) : null;
  const careerStarts = startsRaw != null && startsRaw >= 0 ? Math.round(startsRaw) : null;
  const summary = str(obj.summary ?? obj.detail ?? obj.note ?? obj.text) || ageRunwaySummary(age, careerStarts);
  return {
    points: clampAgeRunwayPoints(points),
    age,
    careerStarts,
    label: "Age & runway",
    summary,
  };
}

function ageRunwayFromBreakdown(value: unknown): AgeAndRunway | null {
  const rows = Array.isArray(value)
    ? value
    : record(value) && Array.isArray((record(value) as Record<string, unknown>).factors)
      ? ((record(value) as Record<string, unknown>).factors as unknown[])
      : record(value) && Array.isArray((record(value) as Record<string, unknown>).adjustments)
        ? ((record(value) as Record<string, unknown>).adjustments as unknown[])
        : [];
  for (const item of rows) {
    const obj = record(item);
    if (!obj) continue;
    if (!isAgeRunwayToken(obj.key ?? obj.id ?? obj.factor ?? obj.label ?? obj.name)) continue;
    const parsed = parseAgeAndRunway(obj);
    if (parsed) return parsed;
  }
  const bag = record(value);
  if (!bag) return null;
  for (const key of ["age_runway", "ageRunway", "ageAndRunway", "age_and_runway"]) {
    if (!(key in bag)) continue;
    const parsed = parseAgeAndRunway(bag[key]);
    if (parsed) return parsed;
  }
  return null;
}

export function readAgeAndRunway(sources: Array<Record<string, unknown> | null | undefined>): AgeAndRunway | null {
  for (const source of sources) {
    if (!source) continue;
    for (const key of ["ageAndRunway", "age_and_runway", "ageRunway", "age_runway"]) {
      if (!(key in source)) continue;
      const parsed = parseAgeAndRunway(source[key]);
      if (parsed) return parsed;
    }
    const fromBreakdown = ageRunwayFromBreakdown(source.scoreBreakdown ?? source.score_breakdown ?? source.stayblzScoreBreakdown ?? source.stayblz_score_breakdown);
    if (fromBreakdown) return fromBreakdown;
  }
  return null;
}

export function resolveAgeAndRunway(entry: Pick<ClaimGradeSource, "ageAndRunway" | "age" | "careerStarts">): AgeAndRunway | null {
  if (entry.ageAndRunway) {
    const summary = entry.ageAndRunway.summary.trim() || ageRunwaySummary(entry.ageAndRunway.age ?? entry.age, entry.ageAndRunway.careerStarts ?? entry.careerStarts);
    return { ...entry.ageAndRunway, points: clampAgeRunwayPoints(entry.ageAndRunway.points), summary, label: "Age & runway" };
  }
  return computeAgeAndRunway(entry.age, entry.careerStarts);
}

const CATEGORY_ALIASES: Record<string, ClaimCategoryId> = {
  claimvalue: "claimValue",
  claim_value: "claimValue",
  "claim value": "claimValue",
  earnings: "claimValue",
  earningsstartvstag: "claimValue",
  racerecord: "raceRecord",
  race_record: "raceRecord",
  "race record": "raceRecord",
  form: "raceRecord",
  pedigreesire: "pedigreeSire",
  pedigree_sire: "pedigreeSire",
  "pedigree & sire": "pedigreeSire",
  pedigree: "pedigreeSire",
  sire: "pedigreeSire",
  blacktypefamily: "blackTypeFamily",
  black_type_family: "blackTypeFamily",
  "black type & family": "blackTypeFamily",
  blacktype: "blackTypeFamily",
  family: "blackTypeFamily",
  auctionmarket: "auctionMarket",
  auction_market: "auctionMarket",
  "auction market": "auctionMarket",
  sales: "auctionMarket",
  saleshistory: "auctionMarket",
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function str(value: unknown): string {
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function compactUsd(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1000) {
    const thousands = amount / 1000;
    const digits = Number.isInteger(thousands) ? 0 : 1;
    return `$${thousands.toLocaleString("en-US", { maximumFractionDigits: digits })}K`;
  }
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function timesTag(multiple: number): string {
  const rounded = Number.isInteger(multiple) ? String(multiple) : multiple.toFixed(1).replace(/\.0$/, "");
  return `${rounded}x`;
}

/** Map a 0–100 Stayblz Score onto the approved A+–D letter scale. */
export function letterGradeFromScore(score: number): LetterGrade {
  if (score >= 90) return "A+";
  if (score >= 85) return "A";
  if (score >= 80) return "A-";
  if (score >= 75) return "B+";
  if (score >= 70) return "B";
  if (score >= 65) return "B-";
  if (score >= 58) return "C+";
  if (score >= 50) return "C";
  if (score >= 42) return "C-";
  return "D";
}

export function parseLetterGrade(value: unknown): LetterGrade | "" {
  const token = str(value).toUpperCase().replace(/\s+/g, "");
  return (LETTER_GRADES as readonly string[]).includes(token) ? (token as LetterGrade) : "";
}

export function gradeBarPercent(grade: LetterGrade, score?: number | null): number {
  if (score != null && Number.isFinite(score)) return clampScore(score);
  const index = LETTER_GRADES.indexOf(grade);
  if (index < 0) return 30;
  return Math.round(100 - index * (70 / (LETTER_GRADES.length - 1)));
}

export function categoryIdOf(value: unknown): ClaimCategoryId | "" {
  const token = str(value).toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!token) return "";
  const compact = token.replace(/\s+/g, "");
  return CATEGORY_ALIASES[token] ?? CATEGORY_ALIASES[compact] ?? CATEGORY_ALIASES[str(value).toLowerCase()] ?? "";
}

export function categoryLabel(id: ClaimCategoryId): string {
  return CLAIM_CATEGORIES.find((row) => row.id === id)?.label ?? id;
}

function factorOf(entry: ClaimGradeSource, ids: string[]): ClaimGradeFactor | null {
  return entry.valueFactors.find((factor) => ids.includes(factor.id) && factor.value.trim() && !/^not on file/i.test(factor.value)) ?? null;
}

function factorScore(factor: ClaimGradeFactor | null): number | null {
  if (!factor) return null;
  if (factor.points != null && factor.weight != null && factor.weight > 0) return clampScore((factor.points / factor.weight) * 100);
  if (factor.points != null && factor.points >= 0 && factor.points <= 100) return factor.points;
  if (factor.tone === "strong") return 88;
  if (factor.tone === "good") return 76;
  if (factor.tone === "neutral") return 62;
  if (factor.tone === "weak") return 44;
  return null;
}

function scoreFromMultiple(multiple: number): number {
  if (multiple >= 8) return 94;
  if (multiple >= 6) return 88;
  if (multiple >= 4) return 82;
  if (multiple >= 3) return 76;
  if (multiple >= 2) return 71;
  if (multiple >= 1.5) return 66;
  if (multiple >= 1) return 60;
  if (multiple >= 0.6) return 52;
  if (multiple >= 0.3) return 45;
  return 36;
}

/** In-the-money share of starts. Never returns a value above 100: more top-three finishes than starts means the record was misread. */
function itmPercent(starts: number, wins: number, places: number, shows: number): number | null {
  if (!(starts > 0)) return null;
  const top3 = wins + places + shows;
  if (top3 > starts) return null;
  return (top3 / starts) * 100;
}

function recordParts(line: string): { starts: number | null; wins: number | null; itm: number | null } {
  const text = line.trim();
  // Stored Claim Game records read "11 sts: 3-5-3" (starts, then wins-places-shows).
  // Read the labeled start count first so the wins figure is not mistaken for starts.
  const labeled = /(\d+)\s*(?:sts?|starts?)\b\s*:?\s*(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)/i.exec(text);
  if (labeled) {
    const starts = Number(labeled[1]);
    const wins = Number(labeled[2]);
    const places = Number(labeled[3]);
    const shows = Number(labeled[4]);
    return { starts, wins, itm: itmPercent(starts, wins, places, shows) };
  }
  const dashed = /(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)(?:\s*[-–]\s*(\d+))?/.exec(text);
  if (dashed) {
    const starts = Number(dashed[1]);
    const wins = Number(dashed[2]);
    const places = Number(dashed[3]);
    const shows = dashed[4] != null ? Number(dashed[4]) : 0;
    return { starts, wins, itm: itmPercent(starts, wins, places, shows) };
  }
  const starts = /\b(\d+)\s*(?:sts?|starts?)\b/i.exec(text);
  const wins = /\b(\d+)\s*wins?\b/i.exec(text);
  const itm = /(\d+(?:\.\d+)?)\s*%\s*itm/i.exec(text);
  return {
    starts: starts ? Number(starts[1]) : null,
    wins: wins ? Number(wins[1]) : null,
    itm: itm ? Number(itm[1]) : null,
  };
}

function sexTrack(entry: ClaimGradeSource): string {
  return formatStayblzSexTrack(entry.sexTrackLabel) || sexTrackFromSex(entry.sexLabel || entry.sex) || formatStayblzSexTrack(entry.sexLabel || entry.sex);
}

function studFeeText(entry: ClaimGradeSource): string {
  const amount = entry.sireStudFeeLabel.trim()
    || (entry.sireStudFeeCents != null ? compactUsd(entry.sireStudFeeCents / 100) : "");
  if (!amount) return "";
  const farm = entry.sireFarmName.trim();
  return farm ? `${amount} · ${farm}` : amount;
}

function saleLine(entry: ClaimGradeSource): string {
  const lines = saleHistoryLines(entry.saleComps, 1);
  if (lines[0]) return lines[0];
  if (entry.salesHistoryText.trim() && !/^rna\b/i.test(entry.salesHistoryText)) return formatSaleHistoryText(entry.salesHistoryText);
  if (entry.salePriceUsd != null && entry.salePriceUsd > 0) return compactUsd(entry.salePriceUsd);
  return "";
}

function claimValueCategory(entry: ClaimGradeSource): ClaimCategoryGrade | null {
  const tag = entry.claimingPrice != null && entry.claimingPrice > 0 ? entry.claimingPrice : null;
  const earnings = entry.earningsUsd != null && entry.earningsUsd >= 0 ? entry.earningsUsd : null;
  const purse = entry.purseUsd != null && entry.purseUsd > 0 ? entry.purseUsd : null;
  const factor = factorOf(entry, ["earningsStartVsTag", "earningsPerStart"]);
  const commercial = entry.commercialValueEstimate;
  const hasData = earnings != null || purse != null || tag != null || Boolean(factor) || Boolean(commercial);
  if (!hasData) return null;
  if (earnings == null && purse == null && !factor && !commercial && tag != null) {
    // A claiming tag alone is not enough to rate Claim Value.
    return null;
  }

  const ratio = entry.earningsRatio ?? (earnings != null && tag != null ? earnings / tag : null);
  let detail = "";
  if (earnings != null && tag != null && ratio != null) {
    detail = `${compactUsd(earnings)} earned · ${timesTag(ratio)} ${compactUsd(tag)} tag`;
  } else if (earnings != null) {
    detail = `${compactUsd(earnings)} earned`;
  } else if (purse != null && tag != null) {
    detail = `${compactUsd(purse)} purse vs. ${compactUsd(tag)} tag`;
  } else if (factor) {
    detail = factor.value;
  } else if (purse != null) {
    detail = `${compactUsd(purse)} purse`;
  } else if (commercial && tag != null) {
    detail = `Commercial residual vs. ${compactUsd(tag)} tag`;
  } else if (commercial?.label) {
    detail = "Commercial residual on file";
  }
  if (!detail) return null;

  let score = factorScore(factor);
  if (score == null && ratio != null) score = scoreFromMultiple(ratio);
  if (score == null && purse != null && tag != null) score = scoreFromMultiple(purse / tag);
  if (score == null && commercial && tag != null) {
    const mid = commercial.lowUsd != null && commercial.highUsd != null
      ? (commercial.lowUsd + commercial.highUsd) / 2
      : commercial.lowUsd ?? commercial.highUsd;
    if (mid != null) score = scoreFromMultiple(mid / tag);
  }
  if (score == null) score = 62;
  const grade = letterGradeFromScore(score);
  return { id: "claimValue", label: "Claim Value", grade, detail, score, bar: gradeBarPercent(grade, score) };
}

function raceRecordCategory(entry: ClaimGradeSource): ClaimCategoryGrade | null {
  const record = entry.recordLine.trim();
  const form = factorOf(entry, ["formSoundnessWear", "raceRecord"]);
  const consistency = factorOf(entry, ["consistencyItm", "winRatio"]);
  const starts = entry.careerStarts;
  const layoff = entry.layoffDays;
  if (!record && !form && !consistency && starts == null && layoff == null) return null;

  const parsed = recordParts(record);
  const bits = [
    record,
    !record && starts != null ? `${starts} start${starts === 1 ? "" : "s"}` : "",
    parsed.itm != null && !/itm/i.test(record) ? `${parsed.itm.toFixed(1).replace(/\.0$/, "")}% ITM` : "",
    consistency && !record ? consistency.value : "",
    form && !record ? form.value : "",
    layoff != null ? `${layoff}d since last start` : "",
  ].filter(Boolean);
  const detail = bits[0] ? bits.slice(0, 2).join(" · ") : "";
  if (!detail) return null;

  let score = factorScore(form) ?? factorScore(consistency);
  if (score == null && parsed.starts && parsed.wins != null) {
    const winPct = (parsed.wins / parsed.starts) * 100;
    score = winPct >= 30 ? 86 : winPct >= 20 ? 76 : winPct >= 12 ? 66 : winPct >= 6 ? 54 : 42;
  }
  if (score == null && parsed.itm != null) {
    score = parsed.itm >= 50 ? 84 : parsed.itm >= 35 ? 74 : parsed.itm >= 20 ? 62 : 46;
  }
  if (score == null && starts != null) score = starts >= 8 ? 64 : 56;
  if (score == null) score = 58;
  if (entry.longLayoff) score = Math.max(36, score - 8);
  const grade = letterGradeFromScore(score);
  return { id: "raceRecord", label: "Race Record", grade, detail, score, bar: gradeBarPercent(grade, score) };
}

function pedigreeCategory(entry: ClaimGradeSource): ClaimCategoryGrade | null {
  const sire = entry.sire.trim();
  const dam = entry.dam.trim();
  const damSire = entry.damSire.trim();
  const fee = studFeeText(entry);
  const appeal = factorOf(entry, ["sireCommercialAppeal", "stallionFee"]);
  if (!sire && !dam && !damSire && !fee && !appeal && !entry.pedigree.trim()) return null;

  const track = sexTrack(entry);
  const bits = [
    track,
    entry.age != null ? `${entry.age}yo` : "",
    fee || appeal?.value || "",
    !fee && !appeal && sire ? sire : "",
  ].filter(Boolean);
  const detail = bits.join(" · ") || [sire, dam].filter(Boolean).join(" x ");
  if (!detail) return null;

  let score = factorScore(appeal);
  const feeUsd = entry.sireStudFeeCents != null ? entry.sireStudFeeCents / 100 : null;
  if (score == null && feeUsd != null) {
    score = feeUsd >= 75000 ? 90 : feeUsd >= 40000 ? 82 : feeUsd >= 20000 ? 74 : feeUsd >= 10000 ? 66 : 56;
  }
  if (score == null) score = 64;
  if (track === "Fillies & Mares") score = Math.min(100, score + 6);
  if (track === "Geldings") score = Math.max(40, score - 6);
  const grade = letterGradeFromScore(score);
  return { id: "pedigreeSire", label: "Pedigree & Sire", grade, detail, score, bar: gradeBarPercent(grade, score) };
}

export function firstDamLabel(text: string): string {
  const value = text.replace(/\s+/g, " ").trim();
  if (!value) return "";
  if (/^(first dam|dam)\b/i.test(value)) return value;
  return `First dam: ${value}`;
}

function sameBlackTypeText(left: string, right: string): boolean {
  const a = left.replace(/\s+/g, " ").trim().toLowerCase();
  const b = right.replace(/\s+/g, " ").trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/** One black-type line: own record plus a labeled first-dam record, without repeating the dam text. */
export function blackTypeDetail(entry: Pick<ClaimGradeSource, "ownBlackTypeText" | "damBlackTypeText" | "firstDamText" | "ownStakesWinner" | "ownStakesPlaced" | "ownBlackType" | "damStakesWinner" | "damStakesPlaced" | "damBlackType">): string {
  let own = entry.ownBlackTypeText.trim() || (entry.ownStakesWinner === true ? "Stakes winner" : entry.ownStakesPlaced === true ? "Stakes placed" : entry.ownBlackType ? "Black type" : "");
  const damRaw = entry.damBlackTypeText.trim() || entry.firstDamText.trim() || (entry.damStakesWinner === true ? "Stakes-winning dam" : entry.damStakesPlaced === true ? "Stakes-placed dam" : entry.damBlackType ? "Black-type dam" : "");
  if (own && /^first dam\b/i.test(own)) own = "";
  const dam = damRaw ? firstDamLabel(damRaw) : (/^first dam\b/i.test(entry.ownBlackTypeText.trim()) ? firstDamLabel(entry.ownBlackTypeText) : "");
  if (own && dam && sameBlackTypeText(own, damRaw || dam)) return dam;
  return [own, dam].filter(Boolean).join(" · ");
}

function blackTypeCategory(entry: ClaimGradeSource): ClaimCategoryGrade | null {
  const ownText = entry.ownBlackTypeText.trim();
  const damText = entry.damBlackTypeText.trim() || entry.firstDamText.trim();
  const ownFactor = factorOf(entry, ["ownBlackType", "stakesWins", "stakesPlaced"]);
  const familyFactor = factorOf(entry, ["femaleFamily", "siblings"]);
  const ownOnFile = entry.ownBlackType || Boolean(ownText) || entry.ownStakesWinner === true || entry.ownStakesPlaced === true || Boolean(ownFactor);
  const damOnFile = entry.damBlackType || Boolean(damText) || entry.damStakesWinner === true || entry.damStakesPlaced === true || Boolean(familyFactor);
  if (!ownOnFile && !damOnFile) return null;

  const detail = blackTypeDetail({
    ownBlackTypeText: ownText || ownFactor?.value || "",
    damBlackTypeText: damText || familyFactor?.value || "",
    firstDamText: entry.firstDamText,
    ownStakesWinner: entry.ownStakesWinner,
    ownStakesPlaced: entry.ownStakesPlaced,
    ownBlackType: entry.ownBlackType,
    damStakesWinner: entry.damStakesWinner,
    damStakesPlaced: entry.damStakesPlaced,
    damBlackType: entry.damBlackType,
  });
  if (!detail) return null;

  let score = factorScore(ownFactor) ?? factorScore(familyFactor);
  if (score == null) {
    if (entry.ownStakesWinner === true || /g1|grade 1/i.test(ownText)) score = 92;
    else if (entry.ownBlackType || entry.ownStakesPlaced === true) score = 78;
    else if (entry.damStakesWinner === true || /stakes/i.test(damText)) score = 70;
    else score = 62;
  }
  const grade = letterGradeFromScore(score);
  return { id: "blackTypeFamily", label: "Black Type & Family", grade, detail, score, bar: gradeBarPercent(grade, score) };
}

function auctionCategory(entry: ClaimGradeSource): ClaimCategoryGrade | null {
  const line = saleLine(entry);
  const saleFactor = factorOf(entry, ["salesHistoryVsTag", "salesHistory"]);
  const onFile = hasSaleHistory(entry.saleComps, entry.salePriceUsd) || Boolean(line) || Boolean(saleFactor);
  if (!onFile) return null;

  const tag = entry.claimingPrice != null && entry.claimingPrice > 0 ? entry.claimingPrice : null;
  const price = entry.salePriceUsd != null && entry.salePriceUsd > 0 ? entry.salePriceUsd : null;
  const ratio = entry.saleRatio ?? (price != null && tag != null ? price / tag : null);
  let detail = line || saleFactor?.value || "";
  if (detail && ratio != null && !/\bx\b|×/.test(detail)) detail = `${detail} · ${timesTag(ratio)} tag`;
  if (!detail) return null;

  let score = factorScore(saleFactor);
  if (score == null && ratio != null) score = scoreFromMultiple(ratio);
  if (score == null && price != null) score = price >= 100000 ? 86 : price >= 40000 ? 74 : 62;
  if (score == null) score = 60;
  const grade = letterGradeFromScore(score);
  return { id: "auctionMarket", label: "Auction Market", grade, detail, score, bar: gradeBarPercent(grade, score) };
}

function computedCategories(entry: ClaimGradeSource): ClaimCategoryGrade[] {
  return [
    claimValueCategory(entry),
    raceRecordCategory(entry),
    pedigreeCategory(entry),
    blackTypeCategory(entry),
    auctionCategory(entry),
  ].filter((row): row is ClaimCategoryGrade => row != null);
}

function backendCategory(entry: ClaimGradeSource, id: ClaimCategoryId, fallback: ClaimCategoryGrade | undefined): ClaimCategoryGrade | null {
  const sent = entry.categoryGrades.find((row) => row.id === id);
  if (!sent && !fallback) return null;
  if (entry.missingCategories.includes(id) && !fallback) return null;
  let detail = sent?.detail.trim() || fallback?.detail || "";
  if (id === "blackTypeFamily") {
    const cleaned = blackTypeDetail(entry);
    if (cleaned) detail = cleaned;
    else if (detail) detail = detail.replace(/\s·\s/g, " · ");
  } else if (id === "auctionMarket" && detail) {
    detail = formatSaleHistoryText(detail);
  }
  if (!detail) return fallback ?? null;
  const score = sent?.score ?? fallback?.score ?? null;
  const grade = sent?.grade || (score != null ? letterGradeFromScore(score) : fallback?.grade) || "";
  if (!grade) return fallback ?? null;
  const resolvedScore = score ?? fallback?.score ?? gradeBarPercent(grade);
  return {
    id,
    label: categoryLabel(id),
    grade,
    detail,
    score: resolvedScore,
    bar: gradeBarPercent(grade, resolvedScore),
  };
}

function entryScore(entry: ClaimGradeSource): number | null {
  const candidates = [entry.stayblzScore, entry.overallScore, entry.pickScore, entry.relativeValueScore, entry.valueScore];
  for (const score of candidates) {
    if (score != null && score >= 0 && score <= 100) return score;
  }
  return null;
}

function basedOnLine(count: number): string {
  if (count <= 0) return "";
  return `Based on ${count} categor${count === 1 ? "y" : "ies"}`;
}

function missingLine(ids: ClaimCategoryId[]): string {
  if (!ids.length) return "";
  return `Not on file: ${ids.map(categoryLabel).join(", ")}`;
}

/** Build the Claim Game grade card from backend fields plus real entry data. */
export function claimGameGradeView(entry: ClaimGradeSource): ClaimGameGradeView | null {
  const computed = computedCategories(entry);
  const computedById = new Map(computed.map((row) => [row.id, row]));
  const categories = CLAIM_CATEGORIES
    .map((def) => backendCategory(entry, def.id, computedById.get(def.id)))
    .filter((row): row is ClaimCategoryGrade => row != null);
  const populated = new Set(categories.map((row) => row.id));
  const missing = CLAIM_CATEGORIES.map((row) => row.id).filter((id) => !populated.has(id));
  const score = entryScore(entry);
  const backendGrade = parseLetterGrade(entry.overallGrade);
  const average = categories.length
    ? categories.reduce((sum, row) => sum + row.score, 0) / categories.length
    : null;
  const overallGrade = backendGrade || (score != null ? letterGradeFromScore(score) : average != null ? letterGradeFromScore(average) : "");
  if (score == null && !overallGrade && !categories.length) return null;
  const tierLabel = entry.valueTierLabel.trim();
  return {
    score,
    overallGrade,
    tierLabel,
    basedOn: basedOnLine(categories.length),
    populatedCount: categories.length,
    categories,
    missing,
    missingLine: missingLine(missing),
    sexTrackLabel: sexTrack(entry),
    claimingTagBasis: entry.claimingTagBasis.trim(),
    poolRank: /^top\s+\d+/i.test(entry.valueTierPhrase) ? entry.valueTierPhrase : "",
    ageAndRunway: resolveAgeAndRunway(entry),
  };
}

export function parseCategoryGrades(value: unknown): ClaimCategoryGradeInput[] {
  const rows: ClaimCategoryGradeInput[] = [];
  const push = (idRaw: unknown, body: unknown) => {
    const id = categoryIdOf(idRaw);
    if (!id) return;
    if (typeof body === "string" || typeof body === "number") {
      const grade = parseLetterGrade(body);
      const score = num(body);
      if (!grade && score == null) return;
      rows.push({ id, grade, detail: "", score: score != null && score >= 0 && score <= 100 ? score : null });
      return;
    }
    const obj = record(body);
    if (!obj) return;
    const grade = parseLetterGrade(obj.grade ?? obj.letter ?? obj.letterGrade ?? obj.letter_grade ?? obj.rating);
    const detail = str(obj.detail ?? obj.summary ?? obj.value ?? obj.text ?? obj.note ?? obj.displayValue ?? obj.display_value);
    const score = num(obj.score ?? obj.points ?? obj.valueScore ?? obj.value_score);
    if (!grade && !detail && score == null) return;
    rows.push({
      id,
      grade,
      detail,
      score: score != null && score >= 0 && score <= 100 ? score : null,
    });
  };

  if (Array.isArray(value)) {
    value.forEach((item) => {
      const obj = record(item);
      if (!obj) return;
      push(obj.id ?? obj.key ?? obj.category ?? obj.name ?? obj.label, obj);
    });
    return rows;
  }
  const bag = record(value);
  if (!bag) return rows;
  Object.entries(bag).forEach(([key, body]) => push(key, body));
  return rows;
}

export function parseMissingCategories(value: unknown): ClaimCategoryId[] {
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,;/]/) : [];
  const ids = list.map((item) => {
    if (typeof item === "string") return categoryIdOf(item);
    const obj = record(item);
    return obj ? categoryIdOf(obj.id ?? obj.key ?? obj.category ?? obj.label ?? obj.name) : "";
  }).filter((id): id is ClaimCategoryId => Boolean(id));
  return [...new Set(ids)];
}
