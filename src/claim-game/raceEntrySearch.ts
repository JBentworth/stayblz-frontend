import { peekListReturn } from "../listReturn";
import {
  DEFAULT_RACE_PAGE_SIZE,
  DEFAULT_RACE_SORT,
  EMPTY_RACE_CHOICE,
  RACE_PAGE_SIZES,
  raceChoiceFromSearch,
  writeRaceChoice,
  type RaceEntriesQuery,
  type RaceEntryChoice,
  type RacePageSize,
  type RaceSort,
} from "./raceEntryRules";

export type RaceChoice = RaceEntryChoice;
export { EMPTY_RACE_CHOICE };

export type RaceEntriesView = {
  choice: RaceChoice;
  sort: RaceSort;
  page: number;
  pageSize: RacePageSize;
};

const ENTRIES_SEARCH_KEY = "stayblz.claimGame.entriesSearch";
const RACE_KEYS = ["race", "raceType", "sex", "signal", "signals", "track", "date", "sire", "minClaim", "maxClaim", "minScore", "optionalClaim", "optionalOnly", "excludeOptional", "optionalClaiming", "sort", "claimingOnly", "nonClaiming"] as const;

function readPageSize(raw: string | null): RacePageSize {
  const size = Number(raw);
  return (RACE_PAGE_SIZES as readonly number[]).includes(size) ? (size as RacePageSize) : DEFAULT_RACE_PAGE_SIZE;
}

function readPage(raw: string | null): number {
  const page = Number.parseInt(raw || "1", 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

function readSort(raw: string | null): RaceSort {
  return raw === "date" || raw === "price" || raw === "hottest" ? raw : DEFAULT_RACE_SORT;
}

export function readRaceChoice(params: URLSearchParams): RaceChoice {
  const choice = raceChoiceFromSearch(params);
  // Older callers read one `sex` token. A comma list stays readable there too.
  return { ...choice, sex: choice.sexes.join(",") };
}

export function readRaceEntriesView(params: URLSearchParams): RaceEntriesView {
  return {
    choice: readRaceChoice(params),
    sort: readSort(params.get("sort")),
    page: readPage(params.get("page")),
    pageSize: readPageSize(params.get("perPage")),
  };
}

export function raceEntriesQueryFromView(view: RaceEntriesView): RaceEntriesQuery {
  return {
    limit: view.pageSize,
    offset: (view.page - 1) * view.pageSize,
    sort: view.sort,
    ...view.choice,
  };
}

export function hasRaceEntriesView(params: URLSearchParams): boolean {
  return RACE_KEYS.some((key) => {
    const value = params.get(key);
    return Boolean(value && value !== "hottest");
  }) || params.has("page") || params.has("perPage");
}

/** Write Race Entries filters, sort, and paging into the current Claim Game address. */
export function writeRaceEntriesSearch(current: URLSearchParams, view: RaceEntriesView): URLSearchParams {
  const copy = writeRaceChoice(current, view.choice);
  copy.delete("claimingOnly");
  copy.delete("nonClaiming");
  if (view.sort === DEFAULT_RACE_SORT) copy.delete("sort");
  else copy.set("sort", view.sort);
  if (view.page <= 1) copy.delete("page");
  else copy.set("page", String(view.page));
  if (view.pageSize === DEFAULT_RACE_PAGE_SIZE) copy.delete("perPage");
  else copy.set("perPage", String(view.pageSize));
  return copy;
}

export function rememberRaceEntriesSearch(params: URLSearchParams) {
  try {
    sessionStorage.setItem(ENTRIES_SEARCH_KEY, params.toString());
  } catch {
    /* Storage blocked. */
  }
}

export function readRememberedRaceEntriesSearch(): URLSearchParams | null {
  try {
    const raw = sessionStorage.getItem(ENTRIES_SEARCH_KEY);
    if (raw == null) return null;
    return new URLSearchParams(raw);
  } catch {
    return null;
  }
}

/**
 * Use the address first. When Back lands on Claim Game without the saved query,
 * reuse the last Race Entries search from this tab if a list return is pending.
 */
export function raceEntriesSearchForReturn(params: URLSearchParams): URLSearchParams {
  if (hasRaceEntriesView(params)) return params;
  const pending = peekListReturn();
  if (!pending?.href.startsWith("/claim-game")) return params;
  const saved = readRememberedRaceEntriesSearch();
  if (!saved || !hasRaceEntriesView(saved)) return params;
  const copy = new URLSearchParams(params);
  saved.forEach((value, key) => {
    if (key === "tab" || key === "window") return;
    copy.set(key, value);
  });
  if (!copy.get("tab")) copy.set("tab", "entries");
  return copy;
}
