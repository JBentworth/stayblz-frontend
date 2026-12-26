/**
 * Stayblz Score (0–100) display model.
 * Reads backend-authoritative fields. Missing factors stay "Not on file (neutral)".
 * Nothing here invents a score, a factor value, or a confidence band.
 */

import { normalizeRaceSexRestriction } from "../components/stayblz-data/raceSexRestriction";

export const MISSING_FACTOR = "Not on file (neutral)";

export const STAYBLZ_TIER_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  5: "Elite",
  4: "Strong",
  3: "Solid",
  2: "Playable",
  1: "Caution",
};

export const STAYBLZ_FACTORS: { id: string; label: string; keys: string[] }[] = [
  { id: "earningsStartVsTag", label: "Earnings/start vs tag", keys: ["earningsStartVsTag", "earnings_start_vs_tag", "earningsPerStartVsTag", "earnings_per_start_vs_tag", "earningsVsTag", "earnings_vs_tag"] },
  { id: "formSoundnessWear", label: "Form/soundness/wear", keys: ["formSoundnessWear", "form_soundness_wear", "formSoundness", "form_soundness", "soundnessWear", "soundness_wear"] },
  { id: "consistencyItm", label: "Consistency ITM %", keys: ["consistencyItm", "consistency_itm", "itmPercent", "itm_percent", "itmPct", "itm_pct", "consistency"] },
  { id: "ownBlackType", label: "Own black type", keys: ["ownBlackType", "own_black_type", "ownBlacktype"] },
  { id: "femaleFamily", label: "Female family", keys: ["femaleFamily", "female_family", "family", "damFamily", "dam_family"] },
  { id: "sireCommercialAppeal", label: "Sire commercial appeal", keys: ["sireCommercialAppeal", "sire_commercial_appeal", "sireAppeal", "sire_appeal", "sireCommercial", "sire_commercial"] },
  { id: "salesHistoryVsTag", label: "Sales history vs tag", keys: ["salesHistoryVsTag", "sales_history_vs_tag", "saleVsTag", "sale_vs_tag", "salesVsTag", "sales_vs_tag"] },
];

export const LEGACY_FACTORS: { id: string; label: string; keys: string[] }[] = [
  { id: "stallionFee", label: "Stallion Fee", keys: ["stallionFee", "stallion_fee", "sireFee", "sire_fee", "studFee", "stud_fee"] },
  { id: "raceRecord", label: "Race Record", keys: ["raceRecord", "race_record", "record"] },
  { id: "salesHistory", label: "Sales History", keys: ["salesHistory", "sales_history", "sales"] },
  { id: "siblings", label: "Siblings", keys: ["siblings", "sibling"] },
  { id: "stakesWins", label: "Stakes Wins", keys: ["stakesWins", "stakes_wins"] },
  { id: "stakesPlaced", label: "Stakes Placed", keys: ["stakesPlaced", "stakes_placed"] },
  { id: "winRatio", label: "Win Ratio", keys: ["winRatio", "win_ratio"] },
  { id: "earningsPerStart", label: "Earnings / Start", keys: ["earningsPerStart", "earnings_per_start", "earningsStart", "earnings_start"] },
];

export type FactorTone = "strong" | "good" | "neutral" | "weak" | "unavailable";
export type DataConfidence = "High" | "Medium" | "Low" | "";
export type FactorMode = "seven" | "eight" | "legacy";

export type StayblzFactor = {
  id: string;
  label: string;
  tone: FactorTone;
  value: string;
  note: string;
  points: number | null;
  weight: number | null;
  onFile: boolean;
};

export type StayblzScoreView = {
  score: number | null;
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  poolRank: string;
  confidence: DataConfidence;
  factorsOnFile: number | null;
  factorsTotal: number | null;
  confidenceLine: string;
  sexTrackLabel: string;
  claimingTagBasis: string;
  factors: StayblzFactor[];
  mode: FactorMode;
  line: string;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function pick(obj: Record<string, unknown> | null, keys: string[]): string {
  if (!obj) return "";
  for (const key of keys) {
    const value = str(obj[key]);
    if (value) return value;
  }
  return "";
}

function firstPresent(sources: Array<Record<string, unknown> | null>, keys: string[]): unknown {
  for (const source of sources) {
    if (!source) continue;
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) return source[key];
    }
  }
  return undefined;
}

function scoreInRange(value: unknown): number | null {
  const n = num(value);
  if (n != null && n >= 0 && n <= 100) return n;
  const obj = record(value);
  if (!obj) return null;
  return scoreInRange(obj.overall ?? obj.score ?? obj.value ?? obj.pickScore ?? obj.pick_score);
}

function tierOf(value: unknown): 1 | 2 | 3 | 4 | 5 | null {
  const n = num(value);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  const token = str(value).toLowerCase();
  if (token === "elite" || token === "elite value" || token === "rare standout") return 5;
  if (token === "strong" || token === "strong value") return 4;
  if (token === "solid" || token === "solid value") return 3;
  if (token === "playable") return 2;
  if (token === "caution" || token === "caution/watchlist" || token === "watchlist") return 1;
  return null;
}

/** Backend cutoffs: 85 Elite, 70 Strong, 55 Solid, 40 Playable, else Caution. */
export function tierFromStayblzScore(score: number | null): 1 | 2 | 3 | 4 | 5 | null {
  if (score == null) return null;
  if (score >= 85) return 5;
  if (score >= 70) return 4;
  if (score >= 55) return 3;
  if (score >= 40) return 2;
  return 1;
}

export function factorTone(value: unknown): FactorTone {
  const token = str(value).toLowerCase().replace(/[\s_]+/g, "-");
  if (token === "strong" || token === "elite") return "strong";
  if (token === "good" || token === "solid") return "good";
  if (token === "neutral" || token === "fair") return "neutral";
  if (token === "weak" || token === "watch-out" || token === "watchout") return "weak";
  return "unavailable";
}

function confidenceOf(value: unknown): DataConfidence {
  const token = str(value).toLowerCase();
  if (token === "high") return "High";
  if (token === "medium" || token === "med") return "Medium";
  if (token === "low") return "Low";
  return "";
}

export function sexTrackFromSex(sex: string): string {
  const token = sex.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (!token) return "";
  if (token === "fillies mares" || token === "fillies and mares") return "Fillies & Mares";
  if (token === "intact males" || token === "intact male") return "Intact Males";
  if (token === "geldings" || token === "gelding") return "Geldings";
  if (/\b(filly|mare|fillies)\b/.test(token) || token === "f" || token === "m") return "Fillies & Mares";
  if (/\bgelding/.test(token) || token === "g") return "Geldings";
  if (/\b(colt|horse|ridgling|stallion|intact)\b/.test(token) || token === "c" || token === "h" || token === "r") return "Intact Males";
  return "";
}

function titleCaseCode(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const SEX_TRACK_CODES: Record<string, string> = {
  fillies_mares: "Fillies & Mares",
  fillies_and_mares: "Fillies & Mares",
  intact_males: "Intact Males",
  intact_male: "Intact Males",
  geldings: "Geldings",
  gelding: "Geldings",
};

/** Human label for a score-card sex track or race-eligibility code such as `fillies_mares`. */
export function formatStayblzSexTrack(value: string): string {
  const raw = value.replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const mappedCode = SEX_TRACK_CODES[raw.toLowerCase().replace(/[\s-]+/g, "_")];
  if (mappedCode) return mappedCode;
  const coded = /[_-]/.test(raw) || raw === raw.toLowerCase();
  if (coded) {
    const race = normalizeRaceSexRestriction(raw);
    if (race) return race;
    if (/[_-]/.test(raw)) return titleCaseCode(raw);
  }
  const mapped = sexTrackFromSex(raw);
  if (mapped) return mapped;
  const race = normalizeRaceSexRestriction(raw);
  if (race) return race;
  if (/[_-]/.test(raw)) return titleCaseCode(raw);
  return raw;
}

function sexTrackLabelOf(sources: Array<Record<string, unknown> | null>, sex: string): string {
  const sent = sources.map((source) => pick(source, ["sexTrackLabel", "sex_track_label", "sexTrack", "sex_track", "scoreTrack", "score_track"])).find(Boolean) ?? "";
  if (sent) return formatStayblzSexTrack(sent);
  return sexTrackFromSex(sex) || formatStayblzSexTrack(sex);
}

/** True when two factor strings are the same after trim and case folding. */
export function sameFactorText(left: string, right: string): boolean {
  const a = left.replace(/\s+/g, " ").trim().toLowerCase();
  const b = right.replace(/\s+/g, " ").trim().toLowerCase();
  return Boolean(a) && a === b;
}

function distinctFactorNote(value: string, note: string): string {
  const trimmed = note.replace(/\s+/g, " ").trim();
  if (!trimmed || sameFactorText(value, trimmed)) return "";
  return trimmed;
}

function sourcesFrom(body: unknown): Array<Record<string, unknown> | null> {
  const root = record(body);
  if (!root) return [];
  const horse = record(root.horse);
  const pickCard = record(root.pickCard) ?? record(root.pick_card) ?? record(horse?.pickCard) ?? record(horse?.pick_card);
  const value = record(root.value) ?? record(horse?.value);
  const stayblz = record(root.stayblz) ?? record(horse?.stayblz);
  const score = record(root.stayblzScore) ?? record(root.stayblz_score) ?? record(horse?.stayblzScore) ?? record(horse?.stayblz_score);
  return [root, horse, pickCard, value, stayblz, score];
}

function breakdownOf(sources: Array<Record<string, unknown> | null>): Record<string, unknown> | null {
  const raw = firstPresent(sources, ["scoreBreakdown", "score_breakdown", "stayblzScoreBreakdown", "stayblz_score_breakdown"]);
  return record(raw);
}

function factorList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const bag = record(raw);
  if (!bag) return [];
  if (Array.isArray(bag.factors)) return bag.factors;
  return [];
}

function matchDef(defs: { id: string; label: string; keys: string[] }[], idToken: string, label: string, index: number) {
  const byKey = defs.find((entry) => entry.id === idToken || entry.keys.includes(idToken) || entry.label.toLowerCase() === label.toLowerCase());
  return byKey ?? defs[index] ?? null;
}

function looksLikeSeven(factors: unknown[], total: number | null): boolean {
  if (total === 7) return true;
  if (total === 8) return false;
  const ids = factors.flatMap((item) => {
    const row = record(item);
    return row ? [str(row.id ?? row.key ?? row.factor).toLowerCase()] : [];
  });
  return STAYBLZ_FACTORS.some((def) => ids.some((id) => def.id.toLowerCase() === id || def.keys.includes(id)));
}

function looksLikeEight(factors: unknown[], total: number | null): boolean {
  if (total === 8) return true;
  const ids = factors.flatMap((item) => {
    const row = record(item);
    return row ? [str(row.id ?? row.key ?? row.factor).toLowerCase()] : [];
  });
  return LEGACY_FACTORS.some((def) => ids.some((id) => def.id.toLowerCase() === id || def.keys.includes(id)));
}

function parseFactor(def: { id: string; label: string }, value: unknown): StayblzFactor {
  if (value == null) {
    return { id: def.id, label: def.label, tone: "unavailable", value: MISSING_FACTOR, note: "", points: null, weight: null, onFile: false };
  }
  if (typeof value === "string" || typeof value === "number") {
    const textValue = str(value);
    const missing = !textValue || /^not on file/i.test(textValue);
    return {
      id: def.id,
      label: def.label,
      tone: missing ? "unavailable" : "neutral",
      value: missing ? MISSING_FACTOR : textValue,
      note: "",
      points: null,
      weight: null,
      onFile: !missing,
    };
  }
  const obj = record(value);
  if (!obj) {
    return { id: def.id, label: def.label, tone: "unavailable", value: MISSING_FACTOR, note: "", points: null, weight: null, onFile: false };
  }
  const display = pick(obj, ["displayValue", "display_value", "value", "text", "display", "amount", "labelValue", "label_value"]);
  const tone = factorTone(obj.tone ?? obj.tier ?? obj.scale ?? obj.rating ?? obj.level ?? obj.band);
  const points = num(obj.score ?? obj.points ?? obj.earned ?? obj.point);
  const weight = num(obj.maxWeight ?? obj.max_weight ?? obj.weight ?? obj.max);
  const unavailable = tone === "unavailable" || obj.available === false || obj.onFile === false || obj.on_file === false;
  const missing = unavailable || !display || /^not on file/i.test(display);
  return {
    id: def.id,
    label: pick(obj, ["label", "name"]) || def.label,
    tone: missing ? "unavailable" : tone,
    value: missing ? MISSING_FACTOR : display,
    note: distinctFactorNote(missing ? MISSING_FACTOR : display, pick(obj, ["note", "detail", "basis", "summary"])),
    points: missing ? null : points,
    weight,
    onFile: !missing,
  };
}

function fillFactors(defs: { id: string; label: string; keys: string[] }[], raw: unknown): StayblzFactor[] {
  const found = new Map<string, StayblzFactor>();
  const list = factorList(raw);
  if (list.length) {
    list.forEach((item, index) => {
      const row = record(item);
      const idToken = row ? pick(row, ["id", "key", "factor"]) : "";
      const label = row ? pick(row, ["label", "name"]) : "";
      const def = matchDef(defs, idToken, label, index);
      if (!def) return;
      found.set(def.id, parseFactor(def, item));
    });
  } else {
    const bag = record(raw);
    if (bag) {
      defs.forEach((def) => {
        const key = def.keys.find((name) => name in bag);
        if (!key) return;
        found.set(def.id, parseFactor(def, bag[key]));
      });
    }
  }
  return defs.map((def) => found.get(def.id) ?? parseFactor(def, null));
}

function poolRankLine(phrase: string, topPercent: number | null): string {
  if (/^top\s+\d+/i.test(phrase)) return phrase;
  if (topPercent != null && topPercent > 0) {
    const rounded = Number.isInteger(topPercent) ? String(topPercent) : topPercent.toFixed(1).replace(/\.0$/, "");
    return `Top ${rounded}% of this week's pool`;
  }
  return "";
}

function claimingBasis(sources: Array<Record<string, unknown> | null>, claimingPrice: number | null): string {
  const sent = sources.map((source) => pick(source, ["claimingTagBasis", "claiming_tag_basis", "tagBasis", "tag_basis", "scoreBasis", "score_basis", "claimingLabel", "claiming_label"])).find(Boolean) ?? "";
  if (sent) return sent;
  if (claimingPrice != null && claimingPrice > 0) {
    return `Claiming tag ${claimingPrice.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}`;
  }
  return "";
}

function confidenceLine(confidence: DataConfidence, onFile: number | null, total: number | null): string {
  const count = onFile != null && total != null ? `${onFile} of ${total} factors on file` : onFile != null ? `${onFile} factors on file` : "";
  return [confidence ? `${confidence} confidence` : "", count].filter(Boolean).join(" · ");
}

export function parseStayblzScore(body: unknown, extras: { sex?: string; claimingPrice?: number | null; topPercent?: number | null; valueTierPhrase?: string } = {}): StayblzScoreView | null {
  const sources = sourcesFrom(body);
  if (!sources.length) return null;
  const breakdown = breakdownOf(sources);
  const stayblzScore = scoreInRange(firstPresent(sources, ["stayblzScore", "stayblz_score"]));
  const overallScore = scoreInRange(firstPresent(sources, ["overallScore", "overall_score", "overallValueScore", "overall_value_score"]));
  const relative = scoreInRange(firstPresent(sources, ["relativeValueScore", "relative_value_score"]));
  const rawFactors = breakdown?.factors ?? firstPresent(sources, ["valueFactors", "value_factors", "factorScale", "factor_scale", "factors"]);
  const factorItems = factorList(rawFactors ?? breakdown);
  const totalHint = num(firstPresent(sources, ["factorsTotalCount", "factors_total_count", "factorsTotal", "factors_total"]))
    ?? num(breakdown?.factorsTotalCount ?? breakdown?.factors_total_count ?? breakdown?.factorsTotal);
  const seven = looksLikeSeven(factorItems, totalHint) || totalHint === 7 || (stayblzScore != null && totalHint !== 8 && !looksLikeEight(factorItems, totalHint));
  const eight = !seven && (looksLikeEight(factorItems, totalHint) || (overallScore != null && factorItems.length > 0));
  const score = stayblzScore ?? overallScore ?? relative;
  const backendTier = tierOf(firstPresent(sources, ["valueTier", "value_tier", "stayblzTier", "stayblz_tier"]));
  const tier = backendTier ?? tierFromStayblzScore(score);
  if (score == null && !tier && !breakdown && !seven) return null;
  const resolvedTier = tier ?? 1;
  const backendLabel = sources.map((source) => pick(source, ["valueTierLabel", "value_tier_label", "stayblzTierLabel", "stayblz_tier_label", "tierLabel", "tier_label"])).find(Boolean) ?? "";
  const label = backendLabel || STAYBLZ_TIER_LABELS[resolvedTier];
  const phrase = extras.valueTierPhrase
    || sources.map((source) => pick(source, ["valueTierPhrase", "value_tier_phrase", "poolRank", "pool_rank"])).find(Boolean)
    || "";
  const topPercent = extras.topPercent ?? num(firstPresent(sources, ["topPercent", "top_percent"]));
  const mode: FactorMode = seven ? "seven" : eight ? "eight" : "legacy";
  const defs = mode === "seven" ? STAYBLZ_FACTORS : LEGACY_FACTORS;
  const factors = mode === "legacy" && !factorItems.length ? [] : fillFactors(defs, rawFactors ?? breakdown);
  const onFileSent = num(firstPresent(sources, ["factorsOnFile", "factors_on_file", "factorsAvailableCount", "factors_available_count", "factorsAvailable", "factors_available"]))
    ?? num(breakdown?.factorsAvailableCount ?? breakdown?.factors_available_count ?? breakdown?.factorsOnFile);
  const onFile = onFileSent ?? (factors.length ? factors.filter((factor) => factor.onFile).length : null);
  const total = totalHint ?? (mode === "seven" ? 7 : mode === "eight" ? 8 : factors.length || null);
  const confidence = confidenceOf(firstPresent(sources, ["dataConfidence", "data_confidence", "scoreConfidence", "score_confidence", "confidence"]));
  const sex = extras.sex || sources.map((source) => pick(source, ["sex", "sexLabel", "sex_label"])).find(Boolean) || "";
  const claimingPrice = extras.claimingPrice ?? num(firstPresent(sources, ["claimingPrice", "claiming_price"]));
  return {
    score,
    tier: resolvedTier,
    label,
    poolRank: poolRankLine(phrase, topPercent),
    confidence,
    factorsOnFile: onFile,
    factorsTotal: total,
    confidenceLine: confidenceLine(confidence, onFile, total),
    sexTrackLabel: sexTrackLabelOf(sources, sex),
    claimingTagBasis: claimingBasis(sources, claimingPrice),
    factors,
    mode,
    line: score != null ? `${Math.round(score)} / 100` : label,
  };
}

/** Public horse pages show the card only when the payload actually sent Stayblz Score fields. */
export function publicStayblzScore(body: unknown, extras: { sex?: string; claimingPrice?: number | null } = {}): StayblzScoreView | null {
  const sources = sourcesFrom(body);
  const hasStayblz = firstPresent(sources, ["stayblzScore", "stayblz_score"]) !== undefined;
  const hasBreakdown = firstPresent(sources, ["scoreBreakdown", "score_breakdown", "stayblzScoreBreakdown", "stayblz_score_breakdown"]) !== undefined;
  if (!hasStayblz && !hasBreakdown) return null;
  return parseStayblzScore(body, extras);
}

export function pointsLabel(factor: StayblzFactor): string {
  if (!factor.onFile) return "";
  if (factor.points != null && factor.weight != null) return `${trimNum(factor.points)} / ${trimNum(factor.weight)}`;
  if (factor.points != null) return trimNum(factor.points);
  if (factor.weight != null) return `Weight ${trimNum(factor.weight)}`;
  return "";
}

function trimNum(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");
}
