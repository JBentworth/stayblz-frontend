import { onAccountChange } from "../accountMemory";
import { peekApiGet } from "../apiGetCache";
import { claimApi } from "./api";
import { parseBoard, type ClaimBoard } from "./parse";
import {
  DEFAULT_RACE_ENTRIES_QUERY,
  EMPTY_RACE_CHOICE,
  raceChoiceFromSearch,
  raceEntriesQuery,
  raceFilterCount,
  type RaceEntriesQuery,
} from "./raceEntryRules";
import { raceEntriesQueryFromView, raceEntriesSearchForReturn, readRaceEntriesView } from "./raceEntrySearch";

/** Warm Race Entries answers stay reusable across a horse-profile visit, including after the tab unmounts. */
export const RACE_ENTRIES_CACHE_TTL_MS = 10 * 60_000;

type CacheHit = { at: number; board: ClaimBoard };

const boards = new Map<string, CacheHit>();
const inflight = new Map<string, Promise<ClaimBoard | null>>();

/** Race Entries query from the current address, matching the first paint. */
export function raceEntriesQueryFromSearch(params: URLSearchParams): RaceEntriesQuery {
  const viewParams = raceEntriesSearchForReturn(params);
  const view = readRaceEntriesView(viewParams);
  return {
    ...raceEntriesQueryFromView(view),
    ...raceChoiceFromSearch(viewParams),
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

function peekExactBoard(query: RaceEntriesQuery): ClaimBoard | null {
  const held = readModuleBoard(query);
  if (held) return held;
  const raw = peekApiGet<unknown>(raceEntriesPath(query));
  if (raw === undefined) return null;
  const parsed = parseBoard(raw);
  if (parsed) writeModuleBoard(query, parsed);
  return parsed;
}

/** Unfiltered window stored for this page size and sort, used when a filtered key is still empty. */
function unfilteredQuery(query: RaceEntriesQuery): RaceEntriesQuery {
  return {
    ...EMPTY_RACE_CHOICE,
    limit: query.limit,
    offset: 0,
    sort: query.sort,
  };
}

/**
 * Last good board for this filter set. A filtered reload falls back to the
 * unfiltered cached window so cards can paint while the filtered read runs.
 * The fallback is not stored under the filtered key.
 */
export function peekRaceEntriesBoard(query: RaceEntriesQuery): ClaimBoard | null {
  const exact = peekExactBoard(query);
  if (exact) return exact;
  if (raceFilterCount(query) === 0 && query.offset === 0) return null;
  return peekExactBoard(unfilteredQuery(query));
}

export function rememberRaceEntriesBoard(query: RaceEntriesQuery, board: ClaimBoard | null) {
  if (board) writeModuleBoard(query, board);
}

/**
 * Load one Race Entries page. A fresh warm-cache hit returns immediately.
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
      .raceEntries(query, undefined, { refresh: fresh, background: fresh })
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
