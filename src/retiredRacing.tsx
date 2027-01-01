import { useEffect, useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { api } from "./api";
import { useFeatureGate } from "./features/flags";
import PageLoading from "./components/ui/PageLoading";

const KEEP = ["date", "track", "race", "from", "to", "q"] as const;

function keptSearch(search: string, extra?: Record<string, string>) {
  const incoming = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const next = new URLSearchParams();
  for (const key of KEEP) {
    const value = incoming.get(key);
    if (value) next.set(key, value);
  }
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value && !next.has(key)) next.set(key, value);
    }
  }
  const query = next.toString();
  return query ? `?${query}` : "";
}

export function stayblzDataTarget(search: string, extra?: Record<string, string>) {
  const results = extra?.view === "results" || extra?.mode === "results";
  const next = { ...extra };
  delete next.view;
  delete next.mode;
  return `${results ? "/stayblz-data/results" : "/stayblz-data/entries"}${keptSearch(search, next)}`;
}

export function nominationsStakesTarget() {
  return "/nominations?tab=shop";
}

/** Old Entries, Speed figures, Betting, and racing-record lists open Stayblz Data. */
export function StayblzDataRedirect({ extra }: { extra?: Record<string, string> }) {
  const { search } = useLocation();
  return <Navigate to={stayblzDataTarget(search, extra)} replace />;
}

export function ResultsRedirect() {
  return <StayblzDataRedirect extra={{ mode: "results" }} />;
}

export function StatisticsRedirect() {
  return <StayblzDataRedirect extra={{ tab: "stats" }} />;
}

export function RacingRecordsRedirect() {
  const { pathname, search } = useLocation();
  if (pathname === "/racing-records/workouts" || pathname.startsWith("/racing-records/workouts/")) {
    return <Navigate to="/workouts" replace />;
  }
  if (pathname === "/racing-records/horses" || pathname.startsWith("/racing-records/horses/")) {
    return <StayblzDataRedirect extra={{ tab: "horses" }} />;
  }
  if (
    pathname === "/racing-records/jockeys" ||
    pathname.startsWith("/racing-records/jockeys/") ||
    pathname === "/racing-records/trainers" ||
    pathname.startsWith("/racing-records/trainers/")
  ) {
    return <StayblzDataRedirect extra={{ tab: "stats" }} />;
  }
  if (pathname === "/racing-records/results" || pathname.startsWith("/racing-records/results/")) {
    return <StayblzDataRedirect extra={{ mode: "results" }} />;
  }
  if (pathname === "/racing-records/stakes" || pathname.startsWith("/racing-records/stakes/")) {
    return <StakesRedirect />;
  }
  return <Navigate to={stayblzDataTarget(search)} replace />;
}

/** Standalone /stakes stays hidden while stakesPage is off. */
export function StakesRedirect() {
  const { flags, settled } = useFeatureGate();
  if (!settled && !flags.nominationsCalendar) return <PageLoading />;
  if (flags.nominationsCalendar) return <Navigate to={nominationsStakesTarget()} replace />;
  return <Navigate to="/stayblz-data/entries" replace />;
}

export function RacingHorseRedirect() {
  const { id = "" } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/h/${encodeURIComponent(id)}${search}`} replace />;
}

export function RacingPersonRedirect() {
  return <StayblzDataRedirect extra={{ tab: "stats" }} />;
}

type RacePayload = {
  race?: { number?: number };
  day?: { date?: string };
  track?: { name?: string; code?: string };
};

type DayPayload = {
  day?: { date?: string; track?: { name?: string; code?: string } };
};

function raceViewTarget(date?: string, track?: string, race?: number) {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (track) params.set("track", track);
  if (race && race > 0) params.set("race", String(race));
  const query = params.toString();
  return query ? `/stayblz-data/entries?${query}` : "/stayblz-data/entries";
}

/** Old race detail opens the Stayblz Data race view when the published card can be read. */
export function RacingRaceRedirect() {
  const { id = "" } = useParams();
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api
      .get<RacePayload>(`/api/public/racing/races/${encodeURIComponent(id)}`)
      .then((body) => {
        if (!live) return;
        setTo(raceViewTarget(body.day?.date, body.track?.name || body.track?.code, body.race?.number));
      })
      .catch(() => {
        if (live) setTo("/stayblz-data/entries");
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (!to) return <PageLoading />;
  return <Navigate to={to} replace />;
}

export function RacingDayRedirect() {
  const { id = "" } = useParams();
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api
      .get<DayPayload>(`/api/public/racing/days/${encodeURIComponent(id)}`)
      .then((body) => {
        if (!live) return;
        setTo(raceViewTarget(body.day?.date, body.day?.track?.name || body.day?.track?.code));
      })
      .catch(() => {
        if (live) setTo("/stayblz-data/entries");
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (!to) return <PageLoading />;
  return <Navigate to={to} replace />;
}
