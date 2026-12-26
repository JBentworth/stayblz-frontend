import { claimTag, entryIsClaiming, entryIsOpenRace, type ClaimBoard, type ClaimEntry } from "./parse";
import { entryScore } from "./cardDisplay";

/** The backend warm cache is the current week plus the upcoming days, 14 in all. */
export const RACE_WINDOW_DAYS = 14;

export const RACE_PAGE_SIZES = [10, 15, 20] as const;
export type RacePageSize = (typeof RACE_PAGE_SIZES)[number];
export const DEFAULT_RACE_PAGE_SIZE: RacePageSize = 15;

export type RaceSort = "hottest" | "date" | "price";
export const DEFAULT_RACE_SORT: RaceSort = "hottest";
export type RaceKind = "" | "claiming" | "open";
export type RaceSex = "" | "fm" | "ce" | "gelding";
export type RaceSignal = "own" | "dam" | "drop" | "breeding";
/** All includes optional claimers. Straight hides them. Optional shows only optional-claiming races. */
export type OptionalClaimFilter = "all" | "straight" | "optional";
export const OPTIONAL_CLAIM_FILTERS: { id: OptionalClaimFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "straight", label: "Straight claiming" },
  { id: "optional", label: "Optional only" },
];
export const MIN_SCORE_STEP = 5;

export const RACE_SIGNALS: { id: RaceSignal; label: string }[] = [
  { id: "own", label: "Own black type" },
  { id: "dam", label: "1st-dam black type" },
  { id: "drop", label: "Class drop" },
  { id: "breeding", label: "Breeding upside" },
];

export type RaceEntriesQuery = {
  limit: number;
  offset: number;
  sort: RaceSort;
  sire?: string;
  track?: string;
  date?: string;
  claimingOnly?: boolean;
  race?: RaceKind;
  sex?: RaceSex;
  signals?: RaceSignal[];
  minClaim?: number | null;
  maxClaim?: number | null;
  minScore?: number | null;
  optionalClaim?: OptionalClaimFilter;
};

/** Canonical first-page Race Entries query. Prefetch, cache, and the tab must share this. */
export const DEFAULT_RACE_ENTRIES_QUERY: RaceEntriesQuery = {
  limit: DEFAULT_RACE_PAGE_SIZE,
  offset: 0,
  sort: DEFAULT_RACE_SORT,
};

export type RaceKindCounts = { any: number; claiming: number; open: number };

export type RequirementIcon = "trophy" | "crown" | "arrow" | "spark" | "tag";

export type RequirementBadge = {
  id: "own" | "dam" | "class" | "breeding" | "claim";
  label: string;
  detail: string;
  icon: RequirementIcon;
};

export type RacePageView = {
  entries: ClaimEntry[];
  total: number;
  sires: string[];
  tracks: string[];
  /** True when this payload is already one server page. */
  serverPaged: boolean;
  hasMore: boolean;
  /** Race-type counts for the other active filters. Null when the payload is only one server page. */
  raceCounts: RaceKindCounts | null;
};

export function racePageCount(total: number, pageSize: number): number {
  const size = pageSize > 0 ? pageSize : DEFAULT_RACE_PAGE_SIZE;
  if (total <= 0) return 1;
  return Math.ceil(total / size);
}

/** One board request for the 14-day window. No page loop. */
export function raceEntriesQuery(query: RaceEntriesQuery): string {
  const params = new URLSearchParams();
  params.set("days", String(RACE_WINDOW_DAYS));
  params.set("limit", String(query.limit));
  params.set("offset", String(query.offset));
  params.set("sort", query.sort);
  if (query.sire?.trim()) params.set("sire", query.sire.trim());
  if (query.track?.trim()) params.set("track", query.track.trim());
  if (query.date?.trim()) params.set("date", query.date.trim());
  if (query.claimingOnly || query.race === "claiming") params.set("claimingOnly", "1");
  if (query.race === "open") params.set("nonClaiming", "1");
  if (query.sex) params.set("sex", query.sex);
  if (query.signals?.length) params.set("signal", query.signals.join(","));
  if (query.minClaim != null) params.set("minClaim", String(query.minClaim));
  if (query.maxClaim != null) params.set("maxClaim", String(query.maxClaim));
  if (query.minScore != null && query.minScore > 0) params.set("minScore", String(query.minScore));
  if (query.optionalClaim === "optional") {
    params.set("optionalClaiming", "optional");
    params.set("optionalOnly", "1");
  }
  if (query.optionalClaim === "straight") {
    params.set("optionalClaiming", "straight");
    params.set("excludeOptional", "1");
  }
  return params.toString();
}

export function describeRaceFilters(query: RaceEntriesQuery, dateLabel: (day: string) => string = (day) => day): string[] {
  const labels: string[] = [];
  if (query.track?.trim()) labels.push(query.track.trim());
  if (query.date?.trim()) labels.push(dateLabel(query.date.trim()) || query.date.trim());
  if (query.race === "claiming" || query.claimingOnly) labels.push("Claiming only");
  if (query.race === "open") labels.push("Non-claiming");
  const moneyLabel = (amount: number) => `$${amount.toLocaleString("en-US")}`;
  if (query.minClaim != null && query.maxClaim != null) labels.push(`${moneyLabel(query.minClaim)}–${moneyLabel(query.maxClaim)}`);
  else if (query.minClaim != null) labels.push(`From ${moneyLabel(query.minClaim)}`);
  else if (query.maxClaim != null) labels.push(`Up to ${moneyLabel(query.maxClaim)}`);
  if (query.sire?.trim()) labels.push(query.sire.trim());
  if (query.sex === "fm") labels.push("Fillies & Mares");
  if (query.sex === "ce") labels.push("Intact Males");
  if (query.sex === "gelding") labels.push("Geldings");
  for (const signal of query.signals ?? []) {
    const label = RACE_SIGNALS.find((item) => item.id === signal)?.label;
    if (label) labels.push(label);
  }
  if (query.minScore != null && query.minScore > 0) labels.push(`${query.minScore}+`);
  if (query.optionalClaim === "straight") labels.push("Straight claiming");
  if (query.optionalClaim === "optional") labels.push("Optional only");
  return labels;
}

export function raceFilterCount(query: RaceEntriesQuery): number {
  return describeRaceFilters(query).length;
}

function readRaceKind(raw: string | null): RaceKind {
  const token = (raw ?? "").trim().toLowerCase();
  if (token === "claiming" || token === "claim") return "claiming";
  if (token === "open" || token === "non-claiming" || token === "nonclaiming") return "open";
  return "";
}

function readRaceSex(raw: string | null): RaceSex {
  const token = (raw ?? "").trim().toLowerCase();
  if (token === "fm" || token === "f" || token === "m") return "fm";
  if (token === "ce" || token === "c" || token === "h") return "ce";
  if (token === "gelding" || token === "g") return "gelding";
  return "";
}

function readRaceSignals(raw: string | null): RaceSignal[] {
  if (!raw) return [];
  const allowed = new Set(RACE_SIGNALS.map((row) => row.id));
  return raw.split(",").map((part) => part.trim().toLowerCase()).filter((part): part is RaceSignal => allowed.has(part as RaceSignal));
}

function readMoney(raw: string | null): number | null {
  if (!raw || !raw.trim()) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export type RaceEntryChoice = {
  track: string;
  date: string;
  sire: string;
  race: RaceKind;
  sex: RaceSex;
  signals: RaceSignal[];
  minClaim: number | null;
  maxClaim: number | null;
  minScore: number;
  optionalClaim: OptionalClaimFilter;
};

export const EMPTY_RACE_CHOICE: RaceEntryChoice = {
  track: "",
  date: "",
  sire: "",
  race: "",
  sex: "",
  signals: [],
  minClaim: null,
  maxClaim: null,
  minScore: 0,
  optionalClaim: "all",
};

export function clampMinScore(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0;
  const stepped = Math.round(value / MIN_SCORE_STEP) * MIN_SCORE_STEP;
  return Math.min(100, Math.max(0, stepped));
}

export function minScoreReadout(value: number): string {
  return value > 0 ? `${value}+` : "Any";
}

function readOptionalClaim(params: URLSearchParams): OptionalClaimFilter {
  const token = (params.get("optionalClaim") ?? params.get("optional") ?? "").trim().toLowerCase();
  if (token === "straight" || token === "exclude" || token === "0") return "straight";
  if (token === "optional" || token === "only" || token === "1") return "optional";
  if (params.get("excludeOptional") === "1" || params.get("optionalClaiming") === "0" || params.get("optionalClaiming") === "straight") return "straight";
  if (params.get("optionalOnly") === "1" || params.get("optionalClaiming") === "1" || params.get("optionalClaiming") === "optional") return "optional";
  return "all";
}

/** Race Entries filters from the address, so a reload keeps the same board. */
export function raceChoiceFromSearch(params: URLSearchParams): RaceEntryChoice {
  return {
    track: (params.get("track") ?? "").trim(),
    date: (params.get("date") ?? "").trim(),
    sire: (params.get("sire") ?? "").trim(),
    race: readRaceKind(params.get("race") ?? params.get("raceType")),
    sex: readRaceSex(params.get("sex")),
    signals: readRaceSignals(params.get("signal") ?? params.get("signals")),
    minClaim: readMoney(params.get("minClaim")),
    maxClaim: readMoney(params.get("maxClaim")),
    minScore: clampMinScore(readMoney(params.get("minScore"))),
    optionalClaim: readOptionalClaim(params),
  };
}

export function writeRaceChoice(params: URLSearchParams, choice: RaceEntryChoice): URLSearchParams {
  const copy = new URLSearchParams(params);
  const setOrDelete = (key: string, value: string) => {
    if (value) copy.set(key, value);
    else copy.delete(key);
  };
  setOrDelete("track", choice.track.trim());
  setOrDelete("date", choice.date.trim());
  setOrDelete("sire", choice.sire.trim());
  setOrDelete("race", choice.race);
  copy.delete("raceType");
  setOrDelete("sex", choice.sex);
  setOrDelete("signal", choice.signals.join(","));
  copy.delete("signals");
  if (choice.minClaim != null) copy.set("minClaim", String(choice.minClaim));
  else copy.delete("minClaim");
  if (choice.maxClaim != null) copy.set("maxClaim", String(choice.maxClaim));
  else copy.delete("maxClaim");
  if (choice.minScore > 0) copy.set("minScore", String(choice.minScore));
  else copy.delete("minScore");
  if (choice.optionalClaim && choice.optionalClaim !== "all") copy.set("optionalClaim", choice.optionalClaim);
  else copy.delete("optionalClaim");
  copy.delete("optional");
  copy.delete("optionalOnly");
  copy.delete("excludeOptional");
  copy.delete("optionalClaiming");
  return copy;
}

function sexGroup(entry: ClaimEntry): Exclude<RaceSex, ""> | "" {
  const sex = entry.sex.trim().toLowerCase();
  const label = entry.sexLabel.trim().toLowerCase();
  const blob = `${sex} ${label}`.trim();
  if (entry.breeding === "gelding" || sex === "g" || /\bgelding\b/.test(blob)) return "gelding";
  if (sex === "f" || sex === "m" || /\bfilly\b/.test(blob) || /\bmare\b/.test(blob)) return "fm";
  if (sex === "c" || sex === "h" || /\bcolt\b/.test(blob) || /\bentire\b/.test(blob) || /\bridgling\b/.test(blob) || /\bhorse\b/.test(blob)) return "ce";
  return "";
}

function signalOn(entry: ClaimEntry, signal: RaceSignal): boolean {
  if (signal === "own") return entry.ownBlackType === true;
  if (signal === "dam") return entry.damBlackType === true;
  if (signal === "drop") return entry.classDrop;
  return entry.breedingUpside;
}

function signalMatches(entry: ClaimEntry, signals: RaceSignal[] | undefined): boolean {
  if (!signals?.length) return true;
  return signals.some((signal) => signalOn(entry, signal));
}

function inClaimRange(entry: ClaimEntry, query: RaceEntriesQuery): boolean {
  if (query.minClaim == null && query.maxClaim == null) return true;
  if (entry.claimingPrice == null) return false;
  if (query.minClaim != null && entry.claimingPrice < query.minClaim) return false;
  if (query.maxClaim != null && entry.claimingPrice > query.maxClaim) return false;
  return true;
}

export function raceKindCounts(entries: ClaimEntry[], query: RaceEntriesQuery): RaceKindCounts {
  const rows = entries.filter((entry) => entryMatchesRaceQuery(entry, { ...query, race: "", claimingOnly: false }));
  return {
    any: rows.length,
    claiming: rows.filter((entry) => entryIsClaiming(entry)).length,
    open: rows.filter((entry) => !entryIsClaiming(entry)).length,
  };
}

export function entryMatchesRaceQuery(entry: ClaimEntry, query: RaceEntriesQuery): boolean {
  const sire = query.sire?.trim().toLowerCase() ?? "";
  if (sire && entry.sire.toLowerCase() !== sire) return false;
  const track = query.track?.trim().toLowerCase() ?? "";
  if (track && entry.track.toLowerCase() !== track.toLowerCase()) return false;
  if (query.date && !entry.raceDate.startsWith(query.date)) return false;
  if ((query.claimingOnly || query.race === "claiming") && !entryIsClaiming(entry)) return false;
  if (query.race === "open" && entryIsClaiming(entry)) return false;
  if (query.sex && sexGroup(entry) !== query.sex) return false;
  if (!signalMatches(entry, query.signals)) return false;
  if (!inClaimRange(entry, query)) return false;
  const minScore = query.minScore ?? 0;
  if (minScore > 0) {
    const score = entryScore(entry);
    // A present score must clear the slider. A missing score stays, so a
    // server-filtered page is not dropped just because stayblzScore was omitted.
    if (score != null && score < minScore) return false;
  }
  if (query.optionalClaim === "optional" && !entry.isOptionalClaiming) return false;
  if (query.optionalClaim === "straight" && entry.isOptionalClaiming) return false;
  return true;
}

function heat(entry: ClaimEntry): number {
  const score = entry.valueScore ?? 0;
  const flags =
    (entry.ownBlackType ? 4 : 0) +
    (entry.damBlackType ? 3 : 0) +
    (entry.classDrop ? 2 : 0) +
    (entry.breedingUpside ? 1 : 0) +
    (entry.standout ? 1 : 0);
  return score * 100 + flags;
}

export function sortRaceEntries(entries: ClaimEntry[], sort: RaceSort): ClaimEntry[] {
  const rows = entries.slice();
  rows.sort((left, right) => {
    if (sort === "date") {
      return left.raceDate.localeCompare(right.raceDate) || left.postTime.localeCompare(right.postTime) || left.horseName.localeCompare(right.horseName);
    }
    if (sort === "price") {
      const leftPrice = left.claimingPrice ?? -1;
      const rightPrice = right.claimingPrice ?? -1;
      return rightPrice - leftPrice || left.horseName.localeCompare(right.horseName);
    }
    return heat(right) - heat(left) || left.horseName.localeCompare(right.horseName);
  });
  return rows;
}

function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  const rows: string[] = [];
  names.forEach((name) => {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) return;
    seen.add(key);
    rows.push(trimmed);
  });
  return rows.sort((a, b) => a.localeCompare(b));
}

function boardEntries(board: ClaimBoard): ClaimEntry[] {
  if (board.orderedEntries.length) return board.orderedEntries;
  const tiers = board.valueTiers.length ? board.valueTiers : board.tiers;
  return tiers.flatMap((tier) => tier.entries);
}

/**
 * Prefer a server page. When the payload is the whole window, or a filter the
 * server ignored, filter, sort, and slice here.
 */
export function presentRacePage(board: ClaimBoard, query: RaceEntriesQuery): RacePageView {
  const all = boardEntries(board);
  const sires = uniqueNames(board.availableSires.length ? board.availableSires : all.map((entry) => entry.sire));
  const tracks = uniqueNames(board.tracks.length ? board.tracks : all.map((entry) => entry.track));
  const wholeWindow = all.length > query.limit || (board.totalEntries <= all.length && !board.hasMore);
  const honored = all.every((entry) => entryMatchesRaceQuery(entry, query));
  let rows = honored ? all.slice() : all.filter((entry) => entryMatchesRaceQuery(entry, query));
  const minScore = query.minScore ?? 0;
  if (wholeWindow && minScore > 0) {
    rows = rows.filter((entry) => {
      const score = entryScore(entry);
      return score != null && score >= minScore;
    });
  }
  if (wholeWindow || !honored) rows = sortRaceEntries(rows, query.sort);
  if (wholeWindow) {
    const localScoreFilter = minScore > 0;
    const total = honored && !localScoreFilter ? Math.max(board.totalEntries, rows.length) : rows.length;
    return {
      entries: rows.slice(query.offset, query.offset + query.limit),
      total,
      sires,
      tracks,
      serverPaged: false,
      hasMore: false,
      raceCounts: raceKindCounts(all, query),
    };
  }
  return {
    entries: rows,
    total: honored ? Math.max(board.totalEntries, rows.length) : rows.length,
    sires,
    tracks,
    serverPaged: honored,
    hasMore: honored && board.hasMore,
    raceCounts: null,
  };
}

export function isWholeWindow(board: ClaimBoard, limit: number): boolean {
  const count = boardEntries(board).length;
  return count > limit || (board.totalEntries <= count && !board.hasMore);
}

function sexKind(entry: ClaimEntry): "filly" | "mare" | "" {
  const sex = `${entry.sex} ${entry.sexLabel}`.trim().toLowerCase();
  if (entry.breeding === "gelding" || /\bgelding\b/.test(sex) || sex === "g") return "";
  if (/\bfilly\b/.test(sex) || sex === "f") return "filly";
  if (/\bmare\b/.test(sex) || sex === "m") return "mare";
  return "";
}

function breedingLabel(entry: ClaimEntry): string {
  const sex = sexKind(entry);
  if (!entry.breedingUpside && !sex) return "";
  if (entry.breedingUpside && sex === "filly") return "Breeding upside · Filly";
  if (entry.breedingUpside && sex === "mare") return "Breeding upside · Mare";
  if (entry.breedingUpside) return "Breeding upside";
  return sex === "filly" ? "Filly" : "Mare";
}

export function requirementBadges(entry: ClaimEntry): RequirementBadge[] {
  const badges: RequirementBadge[] = [];
  if (entry.ownBlackType || entry.ownBlackTypeText.trim()) {
    badges.push({ id: "own", label: "Own black type", detail: entry.ownBlackTypeText.trim(), icon: "trophy" });
  }
  if (entry.damBlackType || entry.firstDamText.trim() || entry.damBlackTypeText.trim()) {
    badges.push({
      id: "dam",
      label: "1st-dam black type",
      detail: (entry.firstDamText || entry.damBlackTypeText).trim(),
      icon: "crown",
    });
  }
  if (entry.classDrop) badges.push({ id: "class", label: "Class drop", detail: "", icon: "arrow" });
  const breeding = breedingLabel(entry);
  if (breeding) badges.push({ id: "breeding", label: breeding, detail: "", icon: "spark" });
  if (!entryIsOpenRace(entry) && (entry.isClaiming === true || entry.claimingPrice != null || entry.claimingLabel.trim())) {
    const tag = claimTag(entry);
    badges.push({
      id: "claim",
      label: tag ? (/claim/i.test(tag) ? tag : `Claim ${tag}`) : "Claiming race",
      detail: "",
      icon: "tag",
    });
  }
  return badges;
}
