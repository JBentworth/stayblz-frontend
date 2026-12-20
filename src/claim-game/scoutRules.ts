/**
 * My Scout Rules for Claim Game weekly picks.
 * Client-side filtering and closest-match backfill keep the board useful
 * even when GET/PUT /api/claim-game/preferences is not on the server yet.
 */
import type { ClaimEntry } from "./parse";

export type SexRule = "horse_colt" | "mare_filly" | "gelding";
export type BlackTypeRule = "any" | "own_or_dam" | "own_only";
export type MatchType = "exact" | "closest";

export type ScoutRules = {
  sexes: SexRule[];
  blackType: BlackTypeRule;
  maxStarts: number | null;
  maxClaimTag: number | null;
  maxAge: number | null;
};

export type ScoutRuleId = "sex" | "blackType" | "maxStarts" | "maxClaimTag" | "maxAge";

export type RankedPick = ClaimEntry & {
  matchType: MatchType;
  missedRules: string[];
};

export type ScoutBoard = {
  picks: RankedPick[];
  exactCount: number;
  closestCount: number;
  rulesSummary: string[];
  mostRestrictiveRule: ScoutRuleId | null;
  mostRestrictiveLabel: string;
  hint: string;
};

export const DEFAULT_SCOUT_RULES: ScoutRules = {
  sexes: ["horse_colt", "mare_filly", "gelding"],
  blackType: "any",
  maxStarts: null,
  maxClaimTag: null,
  maxAge: null,
};

export const SCOUT_RULES_STORAGE_KEY = "stayblz.claimGame.scoutRules";

export const SEX_OPTIONS: { id: SexRule; label: string }[] = [
  { id: "horse_colt", label: "Horses & Colts" },
  { id: "mare_filly", label: "Mares & Fillies" },
  { id: "gelding", label: "Geldings" },
];

export const BLACK_TYPE_OPTIONS: { id: BlackTypeRule; label: string }[] = [
  { id: "any", label: "Any" },
  { id: "own_or_dam", label: "Own or Dam Black-Type" },
  { id: "own_only", label: "Own Black-Type Only" },
];

export const STARTS_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: "Any" },
  { value: 5, label: "≤ 5" },
  { value: 10, label: "≤ 10" },
  { value: 15, label: "≤ 15" },
  { value: 20, label: "≤ 20" },
];

export const CLAIM_TAG_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: "Any" },
  { value: 15000, label: "≤ $15k" },
  { value: 25000, label: "≤ $25k" },
  { value: 50000, label: "≤ $50k" },
  { value: 100000, label: "≤ $100k" },
];

export const AGE_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: "Any" },
  { value: 4, label: "≤ 4yo" },
  { value: 6, label: "≤ 6yo" },
  { value: 8, label: "≤ 8yo" },
];

export const SCOUT_PRESETS: { id: string; label: string; rules: Partial<ScoutRules> }[] = [
  {
    id: "breeding",
    label: "Breeding Prospects (No Geldings)",
    rules: { sexes: ["horse_colt", "mare_filly"], blackType: "any" },
  },
  {
    id: "light",
    label: "Lightly Raced (≤ 10 starts)",
    rules: { maxStarts: 10 },
  },
  {
    id: "black",
    label: "Black-Type Only",
    rules: { blackType: "own_or_dam" },
  },
];

const ALL_SEXES: SexRule[] = ["horse_colt", "mare_filly", "gelding"];

/** API labels for each local sex bucket. These are filter names, not credentials. */
const SEX_API_TOKEN: Record<SexRule, "colt_horse" | "filly_mare" | "gelding"> = {
  horse_colt: "colt_horse",
  mare_filly: "filly_mare",
  gelding: "gelding",
};

function sexRuleFromToken(item: unknown): SexRule | null {
  const token = String(item).trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (token === "horse_colt" || token === "colt_horse" || token === "horse" || token === "colt" || token === "c" || token === "h") {
    return "horse_colt";
  }
  if (token === "mare_filly" || token === "filly_mare" || token === "mare" || token === "filly" || token === "f" || token === "m" || token === "fm") {
    return "mare_filly";
  }
  if (token === "gelding" || token === "g") return "gelding";
  return null;
}

function selectedSexes(sexes: SexRule[]): SexRule[] {
  const chosen = sexes.length ? sexes : ALL_SEXES;
  return ALL_SEXES.filter((sex) => chosen.includes(sex));
}

function sexApiTokens(sexes: SexRule[]): Array<"colt_horse" | "filly_mare" | "gelding"> {
  return selectedSexes(sexes).map((sex) => SEX_API_TOKEN[sex]);
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.replace(/[$,\s]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function sexRuleOf(entry: ClaimEntry): SexRule {
  if (entry.breeding === "gelding" || /gelding/i.test(entry.sex) || /gelding/i.test(entry.sexLabel)) return "gelding";
  if (/filly|mare/i.test(entry.sex) || /filly|mare/i.test(entry.sexLabel)) return "mare_filly";
  return "horse_colt";
}

/** Career starts from a dedicated field, else from a record line such as `11 sts: 3-5-3`. */
export function careerStartsOf(entry: ClaimEntry): number | null {
  if (entry.careerStarts != null && Number.isFinite(entry.careerStarts)) return entry.careerStarts;
  const line = entry.recordLine.trim();
  if (!line) return null;
  const match =
    /^(\d+)\s*sts?\b/i.exec(line) ||
    /\b(\d+)\s*starts?\b/i.exec(line) ||
    /\((\d+)[-\s]*(\d+)[-\s]*(\d+)[-\s]*(\d+)\)/.exec(line);
  if (match?.[1] && !match[2]) return Number(match[1]);
  if (match?.[1] && match[2] && match[3] && match[4]) {
    return Number(match[1]) + Number(match[2]) + Number(match[3]) + Number(match[4]);
  }
  const winPlace = /(\d+)\s*-\s*(\d+)\s*-\s*(\d+)/.exec(line);
  if (winPlace && /^\d+\s*sts?/i.test(line) === false) return null;
  return null;
}

export function normalizeScoutRules(value: unknown): ScoutRules {
  const obj = record(value) ?? {};
  const nested = record(obj.rules) ?? record(obj.preferences) ?? record(obj.scoutRules) ?? obj;
  const sexesRaw = nested.sexes ?? nested.sex ?? nested.allowedSexes ?? nested.allowed_sexes;
  let sexes: SexRule[] = ALL_SEXES.slice();
  if (Array.isArray(sexesRaw)) {
    const mapped = sexesRaw.map(sexRuleFromToken).filter((item): item is SexRule => item != null);
    if (mapped.length) sexes = ALL_SEXES.filter((sex) => mapped.includes(sex));
  } else if (typeof nested.includeGeldings === "boolean" || typeof nested.include_geldings === "boolean") {
    const include = nested.includeGeldings === true || nested.include_geldings === true;
    sexes = include ? ALL_SEXES.slice() : ["horse_colt", "mare_filly"];
  } else if (typeof nested.excludeGeldings === "boolean" || typeof nested.exclude_geldings === "boolean") {
    const exclude = nested.excludeGeldings === true || nested.exclude_geldings === true;
    sexes = exclude ? ["horse_colt", "mare_filly"] : ALL_SEXES.slice();
  }

  const blackRaw = String(nested.blackType ?? nested.black_type ?? nested.blackTypeRule ?? "any").toLowerCase();
  let blackType: BlackTypeRule = "any";
  if (blackRaw === "own_only" || blackRaw === "own" || blackRaw === "own_black_type_only") blackType = "own_only";
  else if (blackRaw === "own_or_dam" || blackRaw === "black_type" || blackRaw === "any_black_type" || blackRaw === "own_or_dam_black_type") blackType = "own_or_dam";

  return {
    sexes,
    blackType,
    maxStarts: num(nested.maxStarts ?? nested.max_starts ?? nested.maxCareerStarts ?? nested.max_career_starts),
    maxClaimTag: num(nested.maxClaimTag ?? nested.max_claim_tag ?? nested.maxClaimingTag ?? nested.max_claiming_tag ?? nested.maxClaimPrice ?? nested.max_claim_price),
    maxAge: num(nested.maxAge ?? nested.max_age),
  };
}

export function scoutRulesActive(rules: ScoutRules): boolean {
  const sexActive = rules.sexes.length > 0 && rules.sexes.length < ALL_SEXES.length;
  return sexActive || rules.blackType !== "any" || rules.maxStarts != null || rules.maxClaimTag != null || rules.maxAge != null;
}

export function rulesSummaryChips(rules: ScoutRules): string[] {
  if (!scoutRulesActive(rules)) return [];
  const chips: string[] = [];
  if (rules.sexes.length && rules.sexes.length < ALL_SEXES.length) {
    if (!rules.sexes.includes("gelding") && rules.sexes.includes("horse_colt") && rules.sexes.includes("mare_filly")) chips.push("No geldings");
    else chips.push(rules.sexes.map((id) => SEX_OPTIONS.find((row) => row.id === id)?.label ?? id).join(" · "));
  }
  if (rules.blackType === "own_only") chips.push("Own black-type");
  else if (rules.blackType === "own_or_dam") chips.push("Black-type");
  if (rules.maxStarts != null) chips.push(`≤ ${rules.maxStarts} starts`);
  if (rules.maxClaimTag != null) {
    const thousands = rules.maxClaimTag >= 1000 ? `$${(rules.maxClaimTag / 1000).toFixed(rules.maxClaimTag % 1000 === 0 ? 0 : 1)}k` : `$${rules.maxClaimTag}`;
    chips.push(`≤ ${thousands}`);
  }
  if (rules.maxAge != null) chips.push(`≤ ${rules.maxAge}yo`);
  return chips;
}

export function rulesBody(rules: ScoutRules): Record<string, unknown> {
  const sexes = selectedSexes(rules.sexes);
  return {
    allowedSexes: sexApiTokens(sexes),
    sexes,
    blackType: rules.blackType,
    maxStarts: rules.maxStarts,
    maxClaimPrice: rules.maxClaimTag,
    maxClaimTag: rules.maxClaimTag,
    maxAge: rules.maxAge,
  };
}

export function rulesQuery(rules: ScoutRules, limit = 20): string {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (!scoutRulesActive(rules)) return params.toString();
  if (rules.sexes.length && rules.sexes.length < ALL_SEXES.length) params.set("allowedSexes", sexApiTokens(rules.sexes).join(","));
  if (rules.blackType !== "any") params.set("blackType", rules.blackType);
  if (rules.maxStarts != null) params.set("maxStarts", String(rules.maxStarts));
  if (rules.maxClaimTag != null) params.set("maxClaimPrice", String(rules.maxClaimTag));
  if (rules.maxAge != null) params.set("maxAge", String(rules.maxAge));
  return params.toString();
}

export function readStoredScoutRules(): ScoutRules {
  try {
    const raw = localStorage.getItem(SCOUT_RULES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCOUT_RULES, sexes: ALL_SEXES.slice() };
    return normalizeScoutRules(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SCOUT_RULES, sexes: ALL_SEXES.slice() };
  }
}

export function writeStoredScoutRules(rules: ScoutRules): void {
  try {
    const sexes = selectedSexes(rules.sexes);
    localStorage.setItem(
      SCOUT_RULES_STORAGE_KEY,
      JSON.stringify({
        sexes,
        allowedSexes: sexApiTokens(sexes),
        blackType: rules.blackType,
        maxStarts: rules.maxStarts,
        maxClaimTag: rules.maxClaimTag,
        maxClaimPrice: rules.maxClaimTag,
        maxAge: rules.maxAge,
      }),
    );
  } catch {
    /* Private mode can block storage. The in-memory rules still apply. */
  }
}

export function ruleLabel(id: ScoutRuleId, rules: ScoutRules): string {
  if (id === "sex") {
    if (!rules.sexes.includes("gelding") && rules.sexes.includes("horse_colt") && rules.sexes.includes("mare_filly")) return "No geldings";
    return "Sex filter";
  }
  if (id === "blackType") {
    if (rules.blackType === "own_only") return "Own black-type only";
    if (rules.blackType === "own_or_dam") return "Own or dam black-type";
    return "Black-type";
  }
  if (id === "maxStarts") return rules.maxStarts != null ? `≤ ${rules.maxStarts} starts` : "Max starts";
  if (id === "maxClaimTag") {
    if (rules.maxClaimTag == null) return "Max claiming tag";
    const thousands = rules.maxClaimTag >= 1000 ? `$${(rules.maxClaimTag / 1000).toFixed(rules.maxClaimTag % 1000 === 0 ? 0 : 1)}k` : `$${rules.maxClaimTag}`;
    return `≤ ${thousands} claiming tag`;
  }
  if (rules.maxAge != null) return `≤ ${rules.maxAge}yo`;
  return "Max age";
}

function sexMiss(entry: ClaimEntry, rules: ScoutRules): string | null {
  if (!rules.sexes.length || rules.sexes.length >= ALL_SEXES.length) return null;
  const sex = sexRuleOf(entry);
  if (rules.sexes.includes(sex)) return null;
  if (sex === "gelding") return "Gelding";
  if (sex === "mare_filly") return "Mare / filly";
  return "Horse / colt";
}

/** Closest-match backfill may miss other rules, but never a sex the user turned off. */
export function failsSexRule(entry: ClaimEntry, rules: ScoutRules): boolean {
  return Boolean(sexMiss(entry, rules));
}

export function scoutBoardHint(exactCount: number, closestCount: number, restrictiveLabel = ""): string {
  if (closestCount <= 0) return "";
  const exactBit = exactCount === 1 ? "1 exact match" : `${exactCount} exact matches`;
  const closestBit = closestCount === 1 ? "1 closest match" : `${closestCount} closest matches`;
  const shown = exactCount > 0 ? `Showing ${exactBit} plus ${closestBit}.` : `Showing ${closestBit}.`;
  return restrictiveLabel ? `${shown} Relaxing '${restrictiveLabel}' opens up more picks.` : shown;
}

function blackMiss(entry: ClaimEntry, rules: ScoutRules): string | null {
  if (rules.blackType === "any") return null;
  if (rules.blackType === "own_only") return entry.ownBlackType ? null : "No own black type";
  return entry.ownBlackType || entry.damBlackType ? null : "No black type";
}

function startsMiss(entry: ClaimEntry, rules: ScoutRules): string | null {
  if (rules.maxStarts == null) return null;
  const starts = careerStartsOf(entry);
  if (starts == null || starts <= rules.maxStarts) return null;
  return `${starts} starts (limit ${rules.maxStarts})`;
}

function tagMiss(entry: ClaimEntry, rules: ScoutRules): string | null {
  if (rules.maxClaimTag == null) return null;
  if (entry.claimingPrice == null || entry.claimingPrice <= rules.maxClaimTag) return null;
  const tag = entry.claimingPrice >= 1000 ? `$${(entry.claimingPrice / 1000).toFixed(entry.claimingPrice % 1000 === 0 ? 0 : 1)}k` : `$${entry.claimingPrice}`;
  const limit = rules.maxClaimTag >= 1000 ? `$${(rules.maxClaimTag / 1000).toFixed(rules.maxClaimTag % 1000 === 0 ? 0 : 1)}k` : `$${rules.maxClaimTag}`;
  return `${tag} tag (limit ${limit})`;
}

function ageMiss(entry: ClaimEntry, rules: ScoutRules): string | null {
  if (rules.maxAge == null) return null;
  if (entry.age == null || entry.age <= rules.maxAge) return null;
  return `${entry.age}yo (limit ${rules.maxAge})`;
}

export function missedRulesFor(entry: ClaimEntry, rules: ScoutRules): string[] {
  return [sexMiss(entry, rules), blackMiss(entry, rules), startsMiss(entry, rules), tagMiss(entry, rules), ageMiss(entry, rules)].filter(
    (item): item is string => Boolean(item),
  );
}

export function passesScoutRules(entry: ClaimEntry, rules: ScoutRules): boolean {
  return missedRulesFor(entry, rules).length === 0;
}

function ruleDistance(entry: ClaimEntry, rules: ScoutRules): number {
  let distance = 0;
  const sex = sexMiss(entry, rules);
  if (sex) distance += 40;
  if (blackMiss(entry, rules)) distance += rules.blackType === "own_only" ? 28 : 22;
  const starts = careerStartsOf(entry);
  if (rules.maxStarts != null && starts != null && starts > rules.maxStarts) distance += Math.min(30, starts - rules.maxStarts);
  else if (rules.maxStarts != null && starts == null) distance += 8;
  if (rules.maxClaimTag != null && entry.claimingPrice != null && entry.claimingPrice > rules.maxClaimTag) {
    distance += Math.min(30, Math.round((entry.claimingPrice - rules.maxClaimTag) / 5000));
  }
  if (rules.maxAge != null && entry.age != null && entry.age > rules.maxAge) distance += Math.min(20, (entry.age - rules.maxAge) * 4);
  else if (rules.maxAge != null && entry.age == null) distance += 6;
  return distance;
}

function scorePick(entry: ClaimEntry): number {
  return entry.valueScore ?? -1;
}

/** Count how many candidates each active rule blocks, then name the heaviest one. */
export function mostRestrictiveRule(pool: ClaimEntry[], rules: ScoutRules): { id: ScoutRuleId; label: string } | null {
  if (!scoutRulesActive(rules)) return null;
  const counts: { id: ScoutRuleId; count: number }[] = [];
  if (rules.sexes.length && rules.sexes.length < ALL_SEXES.length) {
    counts.push({ id: "sex", count: pool.filter((entry) => sexMiss(entry, rules)).length });
  }
  if (rules.blackType !== "any") {
    counts.push({ id: "blackType", count: pool.filter((entry) => blackMiss(entry, rules)).length });
  }
  if (rules.maxStarts != null) {
    counts.push({ id: "maxStarts", count: pool.filter((entry) => startsMiss(entry, rules)).length });
  }
  if (rules.maxClaimTag != null) {
    counts.push({ id: "maxClaimTag", count: pool.filter((entry) => tagMiss(entry, rules)).length });
  }
  if (rules.maxAge != null) {
    counts.push({ id: "maxAge", count: pool.filter((entry) => ageMiss(entry, rules)).length });
  }
  counts.sort((left, right) => right.count - left.count);
  const top = counts[0];
  if (!top || top.count <= 0) return null;
  return { id: top.id, label: ruleLabel(top.id, rules) };
}

export function loosenRule(rules: ScoutRules, id: ScoutRuleId): ScoutRules {
  const next = { ...rules, sexes: rules.sexes.slice() };
  if (id === "sex") next.sexes = ALL_SEXES.slice();
  if (id === "blackType") {
    if (rules.blackType === "own_only") next.blackType = "own_or_dam";
    else next.blackType = "any";
  }
  if (id === "maxStarts") {
    const steps = [5, 10, 15, 20];
    if (rules.maxStarts == null) next.maxStarts = null;
    else {
      const higher = steps.find((step) => step > rules.maxStarts!);
      next.maxStarts = higher ?? null;
    }
  }
  if (id === "maxClaimTag") {
    const steps = [15000, 25000, 50000, 100000];
    if (rules.maxClaimTag == null) next.maxClaimTag = null;
    else {
      const higher = steps.find((step) => step > rules.maxClaimTag!);
      next.maxClaimTag = higher ?? null;
    }
  }
  if (id === "maxAge") {
    const steps = [4, 6, 8];
    if (rules.maxAge == null) next.maxAge = null;
    else {
      const higher = steps.find((step) => step > rules.maxAge!);
      next.maxAge = higher ?? null;
    }
  }
  return next;
}

/**
 * Exact matches first. When they fall short of `limit`, backfill closest matches
 * that still keep every selected sex. A horse whose sex was turned off stays off
 * the board, even if that leaves fewer than `limit` picks.
 */
export function applyScoutRules(pool: ClaimEntry[], rules: ScoutRules, limit = 20): ScoutBoard {
  const summary = rulesSummaryChips(rules);
  if (!scoutRulesActive(rules)) {
    return {
      picks: pool.slice(0, limit).map((entry) => ({ ...entry, matchType: "exact" as const, missedRules: [] })),
      exactCount: Math.min(pool.length, limit),
      closestCount: 0,
      rulesSummary: summary,
      mostRestrictiveRule: null,
      mostRestrictiveLabel: "",
      hint: "",
    };
  }

  const exact = pool
    .filter((entry) => passesScoutRules(entry, rules))
    .slice()
    .sort((left, right) => scorePick(right) - scorePick(left) || (left.standoutRank ?? 999) - (right.standoutRank ?? 999));
  const seen = new Set(exact.map((entry) => entry.id));
  const closest = pool
    .filter((entry) => !seen.has(entry.id) && !failsSexRule(entry, rules))
    .map((entry) => ({ entry, distance: ruleDistance(entry, rules), missed: missedRulesFor(entry, rules) }))
    .sort((left, right) => left.distance - right.distance || scorePick(right.entry) - scorePick(left.entry))
    .map((row) => row.entry);

  const picks: RankedPick[] = [];
  for (const entry of exact) {
    if (picks.length >= limit) break;
    picks.push({ ...entry, matchType: "exact", missedRules: [] });
  }
  for (const entry of closest) {
    if (picks.length >= limit) break;
    picks.push({ ...entry, matchType: "closest", missedRules: missedRulesFor(entry, rules) });
  }

  const exactCount = picks.filter((pick) => pick.matchType === "exact").length;
  const closestCount = picks.filter((pick) => pick.matchType === "closest").length;
  const restrictive = mostRestrictiveRule(pool, rules);
  const hint = scoutBoardHint(exactCount, closestCount, restrictive?.label ?? "");

  return {
    picks,
    exactCount,
    closestCount,
    rulesSummary: summary,
    mostRestrictiveRule: restrictive?.id ?? null,
    mostRestrictiveLabel: restrictive?.label ?? "",
    hint,
  };
}

/** Prefer server match metadata when present; otherwise fall back to client ranking. */
export function enrichPicksFromApi(
  picks: ClaimEntry[],
  rules: ScoutRules,
  meta: { rulesSummary?: string[]; exactCount?: number | null; closestCount?: number | null; mostRestrictiveRule?: string; mostRestrictiveLabel?: string; hint?: string } = {},
  pool: ClaimEntry[] = picks,
  limit = 20,
): ScoutBoard {
  const hasServerMatch = picks.some((pick) => pick.matchType === "exact" || pick.matchType === "closest");
  if (!scoutRulesActive(rules)) {
    return applyScoutRules(pool.length ? pool : picks, rules, limit);
  }
  if (!hasServerMatch) return applyScoutRules(pool.length ? pool : picks, rules, limit);

  const ranked = picks
    .filter((pick) => !failsSexRule(pick, rules))
    .slice(0, limit)
    .map((pick) => ({
      ...pick,
      matchType: (pick.matchType === "closest" ? "closest" : "exact") as MatchType,
      missedRules: pick.missedRules.length ? pick.missedRules : missedRulesFor(pick, rules),
    }));
  const exactCount = ranked.filter((pick) => pick.matchType === "exact").length;
  const closestCount = ranked.filter((pick) => pick.matchType === "closest").length;
  const restrictive = mostRestrictiveRule(pool.length ? pool : picks, rules);
  const summary = meta.rulesSummary?.length ? meta.rulesSummary : rulesSummaryChips(rules);
  const hint = scoutBoardHint(exactCount, closestCount, meta.mostRestrictiveLabel || restrictive?.label || "");
  return {
    picks: ranked,
    exactCount,
    closestCount,
    rulesSummary: summary,
    mostRestrictiveRule: restrictive?.id ?? null,
    mostRestrictiveLabel: meta.mostRestrictiveLabel || restrictive?.label || "",
    hint,
  };
}
