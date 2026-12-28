import { api } from "../../api";
import type { RacePurseFields } from "./raceMoney";
import {
  STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
  STAYBLZ_DATA_MEETINGS_TIMEOUT_MS,
  STAYBLZ_DATA_STATUS_TIMEOUT_MS,
} from "./stayblzDataLoad";
import { horseInUsRacing, isUsRacingCountry, isUsTrack, usCountriesOnly } from "./usRacing";

/** Stayblz Data → FormFav: form, results, predictions and stats served by /api/stayblz-data/formfav (signed in). */

export type RaceCode = "gallops" | "harness" | "greyhounds";

export interface MeetingRace extends RacePurseFields {
  number: number | null;
  name: string | null;
  distance: string | null;
  raceClass: string | null;
  abandoned: boolean;
  startTime: string | null;
  timezone: string | null;
  runners: number | null;
  conditions?: string | null;
  wagers?: string | null;
  surface?: string | null;
  sexRestriction?: string | null;
  sex_restriction?: string | null;
}
export interface Meeting {
  /** The day, code and time zone FormFav lists this meeting under (needed to open its races). */
  date: string;
  raceCode: RaceCode;
  timezone: string;
  track: string | null;
  slug: string | null;
  country: string | null;
  abandoned: boolean;
  races: MeetingRace[];
}
/** Present when the answer is not a live FormFav response. */
export interface SavedMark {
  saved?: boolean;
  stale?: boolean;
  /** When Stayblz stored this copy. Null when the clock time was not kept. */
  savedAt?: string | null;
  source?: string;
}
export interface Meetings extends SavedMark {
  from: string;
  to: string;
  /** Some of FormFav's lookups failed: the list may be missing meetings. */
  partial: boolean;
  meetings: Meeting[];
}

/** starts/wins/places + win and place rates as fractions (0.19 = 19%). */
export interface StatLine {
  starts?: number | null;
  wins?: number | null;
  places?: number | null;
  winPercent?: number | null;
  placePercent?: number | null;
}
export interface Runner extends RacePurseFields {
  number: number | null;
  name: string | null;
  jockey: string | null;
  trainer: string | null;
  weight: number | null;
  /** Rider's weight allowance. Not the claiming price — that is `claimingPrice`. */
  claim: number | null;
  barrier: number | null;
  age: number | null;
  sex: string | null;
  sire: string | null;
  dam: string | null;
  damSire?: string | null;
  careerPrizeMoney: string | null;
  form: string | null;
  last20Starts: string | null;
  scratched: boolean;
  stats: { overall?: StatLine | null; track?: StatLine | null; firstUp?: StatLine | null; secondUp?: StatLine | null } | null;
  speedMap: { runningStyle?: string | null; earlySpeedIndex?: number | null; settlingPosition?: number | null } | null;
  classProfile: { currentRating?: number | null; peakRating?: number | null; trend?: string | null } | null;
  badges: { label: string | null; sentiment: string | null; detail: string | null }[];
}
export interface PersonSeasonStats {
  starts?: number | null;
  winPct?: number | null;
  itmPct?: number | null;
}
export interface RaceForm extends RacePurseFields {
  date: string | null;
  track: string | null;
  raceNumber: number | null;
  raceName: string | null;
  distance: string | null;
  condition: string | null;
  weather: string | null;
  raceClass: string | null;
  abandoned: boolean;
  startTime: string | null;
  timezone: string | null;
  prizeMoney: string | null;
  numberOfRunners: number | null;
  runners: Runner[];
  conditions?: string | null;
  wagers?: string | null;
  surface?: string | null;
  sexRestriction?: string | null;
  sex_restriction?: string | null;
}
export interface Predictions {
  confidence: string | null;
  modelVersion: string | null;
  predictedAt: string | null;
  runners: { number: number | null; name: string | null; winProb: number | null; placeProb: number | null; rank: number | null }[];
}
export interface Results {
  status: string | null;
  updatedAt: string | null;
  revised: boolean;
  placings: (RacePurseFields & {
    number: number | null;
    name: string | null;
    jockey: string | null;
    trainer: string | null;
    barrier: number | null;
    position: number | null;
    margin: string | null;
    scratched: boolean;
    startingPrice: number | null;
  })[];
}
export interface RaceDetail extends SavedMark {
  form: RaceForm;
  predictions: Predictions | null;
  results: Results | null;
}

export interface RunnerHit {
  id: number | null;
  name: string | null;
  country: string | null;
  totalStarts: number | null;
  lastRaceDate: string | null;
  sire: string | null;
  dam: string | null;
}
export interface SearchResults<T> {
  query: string | null;
  results: T[];
}

/** Rows FormFav sends in stats tables; every field may be missing. */
export type StatRow = Record<string, string | number | boolean | null | undefined>;

export interface PersonStats extends SavedMark {
  kind: "jockey" | "trainer";
  name: string | null;
  raceCode: string | null;
  totalStarts: number | null;
  totalWins: number | null;
  winRate: number | null;
  placeRate: number | null;
  ambiguous: boolean;
  bestCondition: string | null;
  worstCondition: string | null;
  tracks: StatRow[] | null;
  conditions: StatRow[] | null;
  /** Newer servers: FormFav has no stats for this person (answered because Stayblz knows them, or ?older=1). */
  noStats?: boolean;
  /** False for someone only FormFav's search knows: FormFav gives no country for people. */
  countryConfirmed?: boolean;
  /** Their record in the Stayblz race history (US & Canada, since the history began). */
  history?: { name: string; rides: number; wins: number; places: number; tracks: number; firstRide: string | null; lastRide: string | null } | null;
}
export interface RunnerStats {
  runner: StatRow | null;
  career: StatRow | null;
  distances: StatRow[] | null;
  conditions: StatRow[] | null;
  venues: StatRow[] | null;
  spells: StatRow[] | null;
  jockeys: StatRow[] | null;
  classProfile: StatRow | null;
  runningStyle: StatRow | null;
  formTrend: StatRow | null;
  trialForm: StatRow | null;
  sire: StatRow | null;
}
export interface TrackBias {
  venue: string | null;
  raceCode: string | null;
  totalRaces: number | null;
  expectedWinRate: number | null;
  strongestBarrier: number | null;
  weakestBarrier: number | null;
  biasStrength: string | null;
  barriers: StatRow[] | null;
  distances: {
    category: string | null;
    minDistance: number | null;
    maxDistance: number | null;
    totalRaces: number | null;
    strongestBarrier: number | null;
    weakestBarrier: number | null;
    biasStrength: string | null;
  }[];
}

export type Country = "us" | "ca";
const US_ONLY: Country[] = ["us"];
export type Zone = "America/New_York" | "America/Los_Angeles";
export interface MeetingsQuery {
  from: string;
  to: string;
  codes: RaceCode[];
  zones: Zone[];
  countries: Country[];
}
export interface RaceWhere {
  date: string;
  code: RaceCode;
  tz: string;
  track: string;
  race: number;
  country: string;
}

// ── A–Z lists built from FormFav's US/Canada cards (about the last 30 days and the next 1–2) ─────────────────────────
export type IndexCode = "gallops" | "harness";
export interface ListMeta extends SavedMark {
  /** The first build since the server started is still running: the list may be short. */
  building: boolean;
  updatedAt: string | null;
  coverage: { from: string; to: string };
}
export interface ListPage<T> extends ListMeta {
  records: T[];
  nextOffset: number | null;
  total: number;
}
export interface ListParams {
  offset: number;
  limit?: number;
  q?: string;
  codes: IndexCode[];
  countries: Country[];
}
export interface HorseRow {
  name: string;
  code: IndexCode;
  countries: string[];
  /** Runs in races that have been run (scratchings left out). */
  starts: number;
  wins: number;
  places: number;
  lastStart: {
    date: string;
    track: string | null;
    slug: string;
    position: number | null;
    /** Newer servers: enough to open the race and say "1st of 9". */
    raceNumber?: number | null;
    code?: IndexCode;
    country?: string;
    timezone?: string;
    fieldSize?: number | null;
  } | null;
  nextEntry: {
    date: string;
    track: string | null;
    slug: string;
    country: string;
    code: IndexCode;
    timezone: string;
    raceNumber: number | null;
    startTime: string | null;
  } | null;
  jockey: string | null;
  trainer: string | null;
  sire?: string | null;
  dam?: string | null;
  damSire?: string | null;
}
export interface HorseStart {
  date: string;
  code: IndexCode;
  timezone: string;
  track: string | null;
  slug: string;
  country: string;
  raceNumber: number | null;
  raceName: string | null;
  /** As FormFav writes it, e.g. "1308m" (newer servers). */
  distance?: string | null;
  startTime: string | null;
  status: string | null;
  position: number | null;
  /** Runners not scratched (newer servers). */
  fieldSize?: number | null;
  scratched: boolean;
  jockey: string | null;
  trainer: string | null;
}
export interface HorseDetail extends HorseRow {
  history: HorseStart[];
  /** Newer servers: false when the horse is only in the Stayblz race history (not raced in the last 30 days). */
  inWindow?: boolean;
  /** Its Stayblz race-history record (window + older runs), null without older runs. */
  archive?: { since: string; starts: number; wins: number; places: number } | null;
}

// ── Older horses and people (not in the 30-day window): Stayblz race history, then FormFav's search ─────────────────
export interface OlderHorse {
  kind: "horse";
  key: string;
  name: string;
  code: IndexCode;
  lastDate: string | null;
  starts: number | null;
  wins?: number;
  places?: number;
  /** FormFav results: its runner id (career stats, and the one to track), country and pedigree. */
  runnerId?: number | null;
  country?: string | null;
  sire?: string | null;
  dam?: string | null;
  /** history = in the Stayblz race history (with its runs); formfav = FormFav's profile only. */
  source: "history" | "formfav";
  countryConfirmed: boolean;
}
export interface OlderPerson {
  kind: "jockey" | "trainer";
  key: string;
  name: string;
  lastDate: string | null;
  rides: number | null;
  wins?: number;
  source: "history" | "formfav";
  countryConfirmed: boolean;
}
export interface PersonRow {
  kind: "jockey" | "trainer";
  name: string;
  rides: number;
  wins: number;
  places: number;
  winRate: number | null;
  upcoming: number;
  tracks: number;
  lastRide: string | null;
}

// ── Dashboard overview (from the same index; no FormFav calls) ─────────────────────────────────────────────────────
export interface OverviewRace extends RacePurseFields {
  date: string;
  code: IndexCode;
  timezone: string;
  track: string | null;
  slug: string;
  country: string;
  raceNumber: number | null;
  raceName: string | null;
  raceClass: string | null;
  distance: string | null;
  startTime: string | null;
  /** Runners not scratched. */
  runners: number;
  stakes: boolean;
}
export interface OverviewResult extends OverviewRace {
  placings: { position: number; name: string; jockey: string | null; trainer: string | null }[];
}
export interface OverviewHorse extends HorseRow {
  winRate: number;
  /** Last five finishes, newest first, e.g. "1-3-1-5-2" (0 = 10th or worse). */
  form: string;
}
export interface Overview extends ListMeta {
  today: string;
  tracks: { slug: string; name: string | null; country: string; codes: IndexCode[] }[];
  counts: { meetingsToday: number; racesToday: number; resultsToday: number; stakesAhead: number };
  upcoming: OverviewRace[];
  results: OverviewResult[];
  stakes: { upcoming: OverviewRace[]; results: OverviewResult[] };
  leaders: { horses: OverviewHorse[]; jockeys: PersonRow[]; trainers: PersonRow[] };
  inForm: OverviewHorse[];
}

const base = "/api/stayblz-data/formfav";
const listQs = (p: ListParams) =>
  qs({ offset: p.offset, limit: p.limit, q: p.q, codes: p.codes.join(","), countries: US_ONLY.join(",") });

function usMeetings(body: Meetings): Meetings {
  return { ...body, meetings: (body.meetings ?? []).filter((meeting) => isUsTrack(meeting)) };
}

function usHorseRow<T extends HorseRow>(row: T): T | null {
  if (!horseInUsRacing(row.countries)) return null;
  if (row.nextEntry && !isUsTrack(row.nextEntry)) return null;
  if (row.lastStart && row.lastStart.country && !isUsTrack(row.lastStart)) return null;
  return { ...row, countries: usCountriesOnly(row.countries).length ? usCountriesOnly(row.countries) : ["us"] };
}

function usHorsePage(page: ListPage<HorseRow>): ListPage<HorseRow> {
  const records = (page.records ?? []).map(usHorseRow).filter((row): row is HorseRow => !!row);
  return { ...page, records, total: records.length === (page.records ?? []).length ? page.total : records.length };
}

function usHorseDetail(detail: HorseDetail): HorseDetail {
  const history = (detail.history ?? []).filter((start) => isUsTrack(start));
  const lastStart = detail.lastStart && isUsTrack(detail.lastStart) ? detail.lastStart : history.find((start) => start.status !== "pending") ?? null;
  const nextEntry = detail.nextEntry && isUsTrack(detail.nextEntry) ? detail.nextEntry : null;
  return {
    ...detail,
    countries: usCountriesOnly(detail.countries).length ? usCountriesOnly(detail.countries) : ["us"],
    history,
    lastStart,
    nextEntry,
  };
}

function usOverviewRace<T extends OverviewRace>(row: T) {
  return isUsTrack(row);
}

function usOverview(body: Overview): Overview {
  const upcoming = (body.upcoming ?? []).filter(usOverviewRace);
  const results = (body.results ?? []).filter(usOverviewRace);
  return {
    ...body,
    tracks: (body.tracks ?? []).filter((track) => isUsTrack(track)),
    upcoming,
    results,
    stakes: {
      upcoming: (body.stakes?.upcoming ?? []).filter(usOverviewRace),
      results: (body.stakes?.results ?? []).filter(usOverviewRace),
    },
    leaders: {
      horses: (body.leaders?.horses ?? []).map(usHorseRow).filter((row): row is OverviewHorse => !!row),
      jockeys: body.leaders?.jockeys ?? [],
      trainers: body.leaders?.trainers ?? [],
    },
    inForm: (body.inForm ?? []).map(usHorseRow).filter((row): row is OverviewHorse => !!row),
  };
}
const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "") p.set(k, String(v));
  return p.toString();
};

/** One successful card per race for this page session. A miss or a rate limit is not stored. */
const raceDetails = new Map<string, RaceDetail>();
const raceLoads = new Map<string, Promise<RaceDetail>>();

export function raceDetailKey(where: RaceWhere) {
  return `${where.date}|${where.track}|${where.code}|${where.race}|${where.country}|${where.tz}`;
}

export function cachedRaceDetail(where: RaceWhere): RaceDetail | null {
  return raceDetails.get(raceDetailKey(where)) ?? null;
}

/** Start the race card request now so a click does not wait for the dialog effect. */
export function prefetchRaceDetail(where: RaceWhere): void {
  void loadRaceDetail(where);
}

function racePath(where: RaceWhere) {
  return `${base}/race?${qs({ date: where.date, track: where.track, race: where.race, race_code: where.code, country: where.country, timezone: where.tz })}`;
}

function loadRaceDetail(where: RaceWhere): Promise<RaceDetail> {
  const key = raceDetailKey(where);
  const saved = raceDetails.get(key);
  if (saved) return Promise.resolve(saved);
  const pending = raceLoads.get(key);
  if (pending) return pending;
  const load = api
    .get<RaceDetail>(racePath(where), { timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS })
    .then((detail) => {
      raceDetails.set(key, detail);
      return detail;
    })
    .finally(() => {
      if (raceLoads.get(key) === load) raceLoads.delete(key);
    });
  raceLoads.set(key, load);
  return load;
}

function withSignal<T>(load: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return load;
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    load.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export const formFav = {
  status: (fresh = false, signal?: AbortSignal) =>
    api.get<{ enabled: boolean }>(`${base}/status`, {
      ...(fresh ? { cache: "reload" as const } : {}),
      signal,
      timeoutMs: STAYBLZ_DATA_STATUS_TIMEOUT_MS,
    }),
  meetings: (q: MeetingsQuery, signal?: AbortSignal, fresh = false) =>
    api
      .get<Meetings>(
        `${base}/meetings?${qs({ from: q.from, to: q.to, race_codes: q.codes.join(","), timezones: q.zones.join(","), countries: US_ONLY.join(",") })}`,
        { signal, timeoutMs: STAYBLZ_DATA_MEETINGS_TIMEOUT_MS, ...(fresh ? { cache: "reload" as const } : {}) },
      )
      .then(usMeetings),
  race: (w: RaceWhere, signal?: AbortSignal) => {
    if (signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
    return withSignal(loadRaceDetail(w), signal);
  },
  prefetchRace: prefetchRaceDetail,
  searchRunners: (q: string, code: RaceCode, signal?: AbortSignal) =>
    api
      .get<SearchResults<RunnerHit>>(`${base}/search?${qs({ kind: "runner", q, race_code: code })}`, {
        signal,
        timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
      })
      .then((body) => ({ ...body, results: (body.results ?? []).filter((row) => isUsRacingCountry(row.country)) })),
  person: (kind: "jockey" | "trainer", name: string, code?: RaceCode, older?: boolean, signal?: AbortSignal) =>
    api.get<PersonStats>(`${base}/${kind}/${encodeURIComponent(name)}?${qs({ race_code: code, older: older ? 1 : undefined })}`, {
      signal,
      timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
    }),
  olderHorses: (q: string, codes: IndexCode[], signal?: AbortSignal) =>
    api
      .get<{ query: string; records: OlderHorse[] }>(`${base}/older?${qs({ kind: "horse", q, codes: codes.join(",") })}`, {
        signal,
        timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
      })
      .then((body) => ({
        ...body,
        records: (body.records ?? []).filter((horse) => !horse.country || isUsRacingCountry(horse.country)),
      })),
  olderPeople: (kind: "jockey" | "trainer", q: string, signal?: AbortSignal) =>
    api.get<{ query: string; records: OlderPerson[] }>(`${base}/older?${qs({ kind, q })}`, {
      signal,
      timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
    }),
  horses: (p: ListParams, signal?: AbortSignal) =>
    api.get<ListPage<HorseRow>>(`${base}/horses?${listQs(p)}`, { signal, timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS }).then(usHorsePage),
  horse: (name: string, code: IndexCode, signal?: AbortSignal) =>
    api.get<HorseDetail>(`${base}/horse?${qs({ name, code })}`, { signal, timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS }).then(usHorseDetail),
  people: (kind: "jockey" | "trainer", p: ListParams, signal?: AbortSignal) =>
    api.get<ListPage<PersonRow>>(`${base}/people?${qs({ kind })}&${listQs(p)}`, {
      signal,
      timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
    }),
  overview: (q: { track?: string }, signal?: AbortSignal, fresh = false) =>
    api
      .get<Overview>(`${base}/overview?${qs({ track: q.track })}`, { signal, timeoutMs: 30_000, cache: fresh ? "reload" : undefined })
      .then(usOverview),
  runner: (id: number, signal?: AbortSignal) =>
    api.get<RunnerStats>(`${base}/runner/${id}`, { signal, timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS }),
  trackBias: (slug: string, code?: RaceCode, country?: string, signal?: AbortSignal) =>
    api.get<TrackBias>(`${base}/track-bias/${encodeURIComponent(slug)}?${qs({ race_code: code, country })}`, {
      signal,
      timeoutMs: STAYBLZ_DATA_DETAIL_TIMEOUT_MS,
    }),
};
