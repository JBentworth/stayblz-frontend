import { onAccountChange } from "../accountMemory";
import { peekApiGet } from "../apiGetCache";
import { claimApi } from "./api";
import { parseBoard, type ClaimBoard } from "./parse";
import {
  DEFAULT_RACE_ENTRIES_QUERY,
  DEFAULT_RACE_PAGE_SIZE,
  RACE_PAGE_SIZES,
  raceChoiceFromSearch,
  raceEntriesQuery,
  type RaceEntriesQuery,
  type RacePageSize,
  type RaceSort,
} from "./raceEntryRules";

/** Warm Race Entries answers stay reusable for one minute, including after the tab unmounts. */
export const RACE_ENTRIES_CACHE_TTL_MS = 60_000;

type CacheHit = { at: number; board: ClaimBoard };

const boards = new Map<string, CacheHit>();
const inflight = new Map<string, Promise<ClaimBoard | null>>();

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
    ...raceChoiceFromSearch(params),
  };
}

export function raceEntriesPath(query: RaceEntriesQuery): string {
  return `/api/claim-game/board?${raceEntriesQuery(query)}`;
}

export function raceEntriesCacheKey(query: RaceEntriesQuery): string {
  return raceEntriesQuery(query);
}

function readModuleBoard(query: RaceEntriesQuery): ClaimBoard | null {
  const key = raceEntriesCacheKey(query);
  const hit = boards.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > RACE_ENTRIES_CACHE_TTL_MS) {
    boards.delete(key);
    return null;
  }
  return hit.board;
}

function writeModuleBoard(query: RaceEntriesQuery, board: ClaimBoard) {
  boards.set(raceEntriesCacheKey(query), { at: Date.now(), board });
}

/** Last good board payload for this query, if the 60s cache still holds it. */
export function peekRaceEntriesBoard(query: RaceEntriesQuery): ClaimBoard | null {
  const held = readModuleBoard(query);
  if (held) return held;
  const raw = peekApiGet<unknown>(raceEntriesPath(query));
  if (raw === undefined) return null;
  const parsed = parseBoard(raw);
  if (parsed) writeModuleBoard(query, parsed);
  return parsed;
}

export function rememberRaceEntriesBoard(query: RaceEntriesQuery, board: ClaimBoard | null) {
  if (board) writeModuleBoard(query, board);
}

/**
 * Load one Race Entries page. A fresh 60s cache hit returns immediately.
 * In-flight reads are shared, and a tab unmount does not cancel the shared request.
 */
export function forgetRaceEntriesBoard(query: RaceEntriesQuery) {
  boards.delete(raceEntriesCacheKey(query));
}

export function loadRaceEntriesBoard(query: RaceEntriesQuery, signal?: AbortSignal, fresh = false): Promise<ClaimBoard | null> {
  if (!fresh) {
    const cached = peekRaceEntriesBoard(query);
    if (cached) return Promise.resolve(cached);
  }
  const key = raceEntriesCacheKey(query);
  let pending = inflight.get(key);
  if (!pending) {
    pending = claimApi
      .raceEntries(query)
      .then((board) => {
        rememberRaceEntriesBoard(query, board);
        return board;
      })
      .finally(() => {
        if (inflight.get(key) === pending) inflight.delete(key);
      });
    inflight.set(key, pending);
  }
  if (!signal) return pending;
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    pending!.then(
      (board) => {
        signal.removeEventListener("abort", onAbort);
        if (signal.aborted) reject(new DOMException("Aborted", "AbortError"));
        else resolve(board);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/** Start the Race Entries board read now, without waiting for the tab panel to mount. */
export function prefetchRaceEntriesBoard(query: RaceEntriesQuery = DEFAULT_RACE_ENTRIES_QUERY) {
  return loadRaceEntriesBoard(query).catch(() => null);
}

export function clearRaceEntriesCache() {
  boards.clear();
  inflight.clear();
}

onAccountChange(clearRaceEntriesCache);
