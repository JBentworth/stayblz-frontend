import { useEffect, useRef, useState } from "react";
import { onAccountChange } from "../../accountMemory";
import { api } from "../../api";
import { errorText } from "../stayblz-data/detail";
import { formFav, type HorseRow, type IndexCode, type Overview } from "../stayblz-data/formfavApi";
import { virtualHorsePath } from "../virtual/api";

/* ==========================================================================
   Dashboard data: FormFav US/Canada overview (/api/stayblz-data/formfav/overview) and "Your horses"
   (/api/my-racing/race-watch: linked Virtual Stayblz horses from your list and your stables, plus your own horses).
   ========================================================================== */

export type WatchList =
  | { kind: "personal"; id: string; source: string }
  | { kind: "stable"; id: string; source: string; stableId: string; stableName: string }
  | { kind: "owned"; id: string; role: "lead" | "coowner" };

export type WatchHorse = {
  key: string;
  name: string;
  sire?: string | null;
  dam?: string | null;
  damSire?: string | null;
  /** Linked to race data (owned horses can be listed without a link). */
  linked: boolean;
  raceData: { name: string; code: IndexCode } | null;
  coverImageId: string | null;
  lists: WatchList[];
  /** What race data has on it now; null when linked but with no runs in the window. */
  race: {
    starts: number;
    wins: number;
    places: number;
    lastStart: HorseRow["lastStart"];
    nextEntry: HorseRow["nextEntry"];
    trainer: string | null;
    jockey: string | null;
    recent: { date: string; position: number | null; track: string | null; fieldSize: number | null }[];
    /** Newer servers: no run in the last 30 days, so the last run(s) come from the Stayblz race history. */
    fromHistory?: boolean;
  } | null;
};
export type RaceWatch = { horses: WatchHorse[]; building: boolean; updatedAt: string | null };

/** True only when the stored horse name is missing. Any stored name, including "Xs Nme", is shown as-is. */
export function horseNameMissing(name: string | null | undefined) {
  return name == null || name === "";
}

export const raceWatch = (signal?: AbortSignal, fresh = false, background = false) =>
  api.get<RaceWatch>("/api/my-racing/race-watch", {
    signal,
    timeoutMs: 8_000,
    cache: fresh ? "reload" : undefined,
    background,
  });

const overviewMemory = new Map<string, Overview>();
let statusMemory: boolean | null = null;
let watchMemory: RaceWatch | null = null;

function overviewKey(track: string) {
  return track || "";
}

function readOverview(track: string) {
  return overviewMemory.get(overviewKey(track)) ?? null;
}

function writeOverview(track: string, value: Overview) {
  overviewMemory.set(overviewKey(track), value);
}

onAccountChange(() => {
  overviewMemory.clear();
  statusMemory = null;
  watchMemory = null;
});

/** Where a row opens: your own horse's profile, else your list's copy, else the stable's. */
export function watchHref(h: WatchHorse) {
  const first = h.lists[0];
  if (!first) return "/my-racing?tab=virtual";
  if (first.kind === "owned") return `/community/horses/${first.id}`;
  if (first.kind === "personal") return virtualHorsePath("personal", first.id);
  return `/workspace/virtual?stable=${encodeURIComponent(first.stableId)}&horse=${first.id}`;
}

export type Finish = "win" | "place" | "out";
/** Green = won, gold = 2nd/3rd, grey = unplaced. */
export const finishOf = (position: number | null | undefined): Finish | null =>
  position === null || position === undefined ? null : position === 1 ? "win" : position <= 3 ? "place" : "out";

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

/** YYYY-MM-DD `n` days from `iso`. */
export const shiftIso = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Stop waiting on a first-time race-data build after this long. */
export const RACE_BUILDING_TIMEOUT_MS = 30_000;
const RACE_BUILDING_POLL_MS = 5_000;

/**
 * The dashboard's race data. Keeps the last answer when a refresh fails; while the server's first index build runs
 * (`building`), checks again every 5 s. After 30 s the page stops waiting and asks the owner to retry.
 */
export function useFormFavOverview(track: string, version: number) {
  const cached = readOverview(track);
  const [enabled, setEnabled] = useState<boolean | null>(statusMemory);
  const [data, setData] = useState<Overview | null>(cached);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(!cached);
  const [again, setAgain] = useState(0);
  const [buildingTimedOut, setBuildingTimedOut] = useState(false);
  const buildingSince = useRef(0);
  useEffect(() => {
    const held = readOverview(track);
    if (held) setData(held);
    if (statusMemory !== null) setEnabled(statusMemory);
    const c = new AbortController();
    let timer = 0;
    setRefreshing(true);
    setError("");
    const fresh = version > 0;
    (async () => {
      try {
        const [status, overview] = await Promise.all([
          formFav.status(fresh),
          formFav.overview({ track: track || undefined }, c.signal, fresh),
        ]);
        if (c.signal.aborted) return;
        statusMemory = status.enabled;
        setEnabled(status.enabled);
        const o = overview;
        if (!o || !Array.isArray(o.upcoming) || !Array.isArray(o.results) || !o.leaders || !o.stakes)
          throw new Error("Race data couldn't be loaded.");
        writeOverview(track, o);
        setData(o);
        if (o.building) {
          if (!buildingSince.current) buildingSince.current = Date.now();
          if (Date.now() - buildingSince.current >= RACE_BUILDING_TIMEOUT_MS) {
            setBuildingTimedOut(true);
            setError("Race data is taking too long to load.");
            return;
          }
          setBuildingTimedOut(false);
          timer = window.setTimeout(() => setAgain((n) => n + 1), RACE_BUILDING_POLL_MS);
        } else {
          buildingSince.current = 0;
          setBuildingTimedOut(false);
        }
      } catch (e) {
        if (!c.signal.aborted) setError(errorText(e, "Race data couldn't be loaded."));
      } finally {
        if (!c.signal.aborted) setRefreshing(false);
      }
    })();
    return () => {
      c.abort();
      window.clearTimeout(timer);
    };
  }, [track, version, again]);
  useEffect(() => {
    buildingSince.current = 0;
    setBuildingTimedOut(false);
  }, [track, version]);
  return { enabled, data, error, refreshing, buildingTimedOut };
}

/** "Your horses" for the dashboard; `version` reloads it. Polls while race data is still building, then times out. */
export function useRaceWatch(version: number) {
  const [data, setData] = useState<RaceWatch | null>(watchMemory);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!watchMemory);
  const [again, setAgain] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [buildingTimedOut, setBuildingTimedOut] = useState(false);
  const buildingSince = useRef(0);
  useEffect(() => {
    if (watchMemory) setData(watchMemory);
    const c = new AbortController();
    let timer = 0;
    setLoading(!watchMemory);
    setError("");
    (async () => {
      try {
        const found = await raceWatch(c.signal, version > 0 || attempt > 0);
        if (c.signal.aborted) return;
        if (!found || !Array.isArray(found.horses)) throw new Error("Your horses couldn't be loaded.");
        watchMemory = found;
        setData(found);
        if (found.building) {
          if (!buildingSince.current) buildingSince.current = Date.now();
          if (Date.now() - buildingSince.current >= RACE_BUILDING_TIMEOUT_MS) {
            setBuildingTimedOut(true);
            setError("Race data is taking too long to load.");
            return;
          }
          setBuildingTimedOut(false);
          timer = window.setTimeout(() => setAgain((n) => n + 1), RACE_BUILDING_POLL_MS);
        } else {
          buildingSince.current = 0;
          setBuildingTimedOut(false);
        }
      } catch (e) {
        if (!c.signal.aborted) setError(errorText(e, "Your horses couldn't be loaded."));
      } finally {
        if (!c.signal.aborted) setLoading(false);
      }
    })();
    return () => {
      c.abort();
      window.clearTimeout(timer);
    };
  }, [version, again, attempt]);
  useEffect(() => {
    buildingSince.current = 0;
    setBuildingTimedOut(false);
  }, [version, attempt]);
  return {
    data,
    error,
    loading,
    buildingTimedOut,
    retry: () => setAttempt((n) => n + 1),
  };
}
