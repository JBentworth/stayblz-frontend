import { claimTag, entryIsClaiming, entryIsOpenRace, type ClaimBoard, type ClaimEntry } from "./parse";

/** The backend warm cache is the current week plus the upcoming days, 14 in all. */
export const RACE_WINDOW_DAYS = 14;

export const RACE_PAGE_SIZES = [10, 15, 20] as const;
export type RacePageSize = (typeof RACE_PAGE_SIZES)[number];
export const DEFAULT_RACE_PAGE_SIZE: RacePageSize = 15;

export type RaceSort = "hottest" | "date" | "price";
export type RaceKind = "" | "claiming" | "open";
export type RaceSex = "fm" | "ce" | "gelding";
export type RaceSignal = "own" | "dam" | "drop" | "breeding";

export const RACE_SEXES: { id: RaceSex; label: string }[] = [
  { id: "fm", label: "Mares & Fillies" },
  { id: "ce", label: "Colts & Entires" },
  { id: "gelding", label: "Geldings" },
];

export const RACE_SIGNALS: { id: RaceSignal; label: string }[] = [
  { id: "own", label: "Own black type" },
  { id: "dam", label: "1st-dam black type" },
  { id: "drop", label: "Class drop" },
  { id: "breeding", label: "Breeding upside" },
];

const RACE_SEX_IDS = RACE_SEXES.map((item) => item.id);

/** Reads a sex filter from an array, a single token, or a comma list such as `fm,ce`. */
export function readRaceSexes(raw: unknown): RaceSex[] {
  const tokens = Array.isArray(raw)
    ? raw.flatMap((item) => String(item ?? "").split(","))
    : String(raw ?? "").split(",");
  const seen = new Set<RaceSex>();
  for (const token of tokens) {
    const id = token.trim().toLowerCase() as RaceSex;
    if (RACE_SEX_IDS.includes(id)) seen.add(id);
  }
  return RACE_SEX_IDS.filter((id) => seen.has(id));
}

export function raceSexesFromQuery(query: { sex?: unknown; sexes?: unknown }): RaceSex[] {
  if (query.sexes != null && query.sexes !== "") return readRaceSexes(query.sexes);
  return readRaceSexes(query.sex);
}

export type RaceEntriesQuery = {
  limit: number;
  offset: number;
  sort: RaceSort;
  sire?: string;
  track?: string;
  date?: string;
  claimingOnly?: boolean;
  race?: RaceKind;
  /** Single token or comma list kept for older callers. Prefer `sexes`. */
  sex?: string;
  sexes?: RaceSex[];
  signals?: RaceSignal[];
  minClaim?: number | null;
  maxClaim?: number | null;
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
  const sexes = raceSexesFromQuery(query);
  if (sexes.length) params.set("sex", sexes.join(","));
  if (query.signals?.length) params.set("signal", query.signals.join(","));
  if (query.minClaim != null) params.set("minClaim", String(query.minClaim));
  if (query.maxClaim != null) params.set("maxClaim", String(query.maxClaim));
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
  for (const sex of raceSexesFromQuery(query)) {
    const label = RACE_SEXES.find((item) => item.id === sex)?.label;
    if (label) labels.push(label);
  }
  for (const signal of query.signals ?? []) {
    const label = RACE_SIGNALS.find((item) => item.id === signal)?.label;
    if (label) labels.push(label);
  }
  return labels;
}

export function raceFilterCount(query: RaceEntriesQuery): number {
  return describeRaceFilters(query).length;
}

function sexGroup(entry: ClaimEntry): RaceSex | "" {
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
  const sexes = raceSexesFromQuery(query);
  if (sexes.length && !sexes.includes(sexGroup(entry) as RaceSex)) return false;
  if (!signalMatches(entry, query.signals)) return false;
  if (!inClaimRange(entry, query)) return false;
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
  if (wholeWindow || !honored) rows = sortRaceEntries(rows, query.sort);
  if (wholeWindow) {
    const total = honored ? Math.max(board.totalEntries, rows.length) : rows.length;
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
