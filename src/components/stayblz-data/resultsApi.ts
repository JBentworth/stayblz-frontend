import { api } from "../../api";
import { isUsTrack } from "./usRacing";

/** Stayblz Data Results archive from backend PR #208. Signed in. Hidden unless /api/features sends resultsArchive. */

export const RESULTS_DEFAULT_DAYS = 7;
export const RESULTS_LOOKBACK_DAYS = 14;

export interface ResultRunner {
  finish: number | null;
  name: string;
  post: number | null;
  program: string | null;
  margin: string | null;
  running: string[] | null;
  odds: string | null;
  jockey: string | null;
  trainer: string | null;
  owner: string | null;
  weight: string | null;
  sire: string | null;
  time: string | null;
}

export interface WpsPayout {
  horse: string;
  program: string | null;
  win: string | null;
  place: string | null;
  show: string | null;
}

export interface ExoticPayout {
  betType: string;
  base: string | null;
  combo: string | null;
  payout: string | null;
  pool: string | null;
}

export interface ResultWinner {
  race: number;
  horse: string;
  payout: string | null;
  label: string;
}

export interface ResultRaceChart {
  raceNumber: number;
  distance: string | null;
  surface: string | null;
  trackCondition: string | null;
  raceClass: string | null;
  purse: string | null;
  offTime: string | null;
  finalTime: string | null;
  starters: number | null;
  winner: string | null;
  winPayout: string | null;
  source?: string;
  fractionalSplits?: string[];
  finishingOrder?: ResultRunner[];
  wpsPayouts?: WpsPayout[];
  exoticPayouts?: ExoticPayout[];
  scratches?: string[];
  tripNote?: string | null;
  chartUrl?: string | null;
}

export interface ResultTrack {
  track: string;
  slug: string;
  code: string | null;
  country: string | null;
  breed: string | null;
  raceCode: string | null;
  raceCount: number;
  winners: ResultWinner[];
  races: ResultRaceChart[];
}

export interface ResultDay {
  date: string;
  trackCount: number;
  raceCount: number;
  tracks: ResultTrack[];
}

export interface ResultsList {
  from: string;
  to: string;
  days: ResultDay[];
}

export interface ResultSearchHit {
  date: string;
  track: string;
  slug: string;
  raceNumber: number;
  match: string;
  horse: string | null;
  jockey: string | null;
  trainer: string | null;
  winner: ResultWinner | null;
}

export interface ResultSearch {
  query: string;
  results: ResultSearchHit[];
}

const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  return p.toString();
};

function usResultsList(body: ResultsList): ResultsList {
  const days = (body.days ?? [])
    .map((day) => {
      const tracks = (day.tracks ?? []).filter((track) => isUsTrack(track));
      return {
        ...day,
        tracks,
        trackCount: tracks.length,
        raceCount: tracks.reduce((sum, track) => sum + (track.raceCount || track.races?.length || 0), 0),
      };
    })
    .filter((day) => day.tracks.length > 0);
  return { ...body, days };
}

export const resultsArchive = {
  list: (q: { from?: string; to?: string }, signal?: AbortSignal) =>
    api.get<ResultsList>(`/api/stayblz-data/results?${qs({ from: q.from, to: q.to })}`, { signal, timeoutMs: 20_000 }).then(usResultsList),
  track: (date: string, slug: string, signal?: AbortSignal) =>
    api
      .get<ResultTrack & { date: string }>(`/api/stayblz-data/results/${encodeURIComponent(date)}/${encodeURIComponent(slug)}`, {
        signal,
        timeoutMs: 20_000,
      })
      .then((track) => {
        if (!isUsTrack(track)) throw new Error("That track is not listed.");
        return track;
      }),
  search: (q: string, signal?: AbortSignal) =>
    api
      .get<ResultSearch>(`/api/stayblz-data/results/search?${qs({ q })}`, { signal, timeoutMs: 20_000 })
      .then((body) => ({ ...body, results: (body.results ?? []).filter((hit) => isUsTrack(hit)) })),
};
