import { peekApiGet } from "../apiGetCache";
import { claimApi } from "./api";
import { parseBoard, type ClaimBoard } from "./parse";
import {
  DEFAULT_RACE_PAGE_SIZE,
  RACE_PAGE_SIZES,
  raceEntriesQuery,
  type RaceEntriesQuery,
  type RacePageSize,
  type RaceSort,
} from "./raceEntryRules";

function readPageSize(raw: string | null): RacePageSize {
  const size = Number(raw);
  return (RACE_PAGE_SIZES as readonly number[]).includes(size) ? (size as RacePageSize) : DEFAULT_RACE_PAGE_SIZE;
}

function readPage(raw: string | null): number {
  const page = Number.parseInt(raw || "1", 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

/** Default Race Entries query from the current address, matching the first paint. */
export function raceEntriesQueryFromSearch(params: URLSearchParams): RaceEntriesQuery {
  const pageSize = readPageSize(params.get("perPage"));
  const page = readPage(params.get("page"));
  return {
    limit: pageSize,
    offset: (page - 1) * pageSize,
    sort: "hottest" as RaceSort,
  };
}

export function raceEntriesPath(query: RaceEntriesQuery): string {
  return `/api/claim-game/board?${raceEntriesQuery(query)}`;
}

/** Last good board payload for this query, if the GET cache still holds it. */
export function peekRaceEntriesBoard(query: RaceEntriesQuery): ClaimBoard | null {
  const raw = peekApiGet<unknown>(raceEntriesPath(query));
  return raw === undefined ? null : parseBoard(raw);
}

/** Start the Race Entries board read now, without waiting for the tab panel to mount. */
export function prefetchRaceEntriesBoard(query: RaceEntriesQuery = { limit: DEFAULT_RACE_PAGE_SIZE, offset: 0, sort: "hottest" }) {
  return claimApi.raceEntries(query).catch(() => null);
}
