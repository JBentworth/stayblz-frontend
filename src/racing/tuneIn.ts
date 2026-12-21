import { liveTvHref, matchLiveBroadcast, type LiveBroadcast } from "../tv/liveBroadcasts";

export type TuneInRace = {
  date: string;
  track: string;
  slug: string;
  race: number;
  horse: string;
  code: string;
  country: string;
  tz: string;
  name: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(value: string | null) {
  return (value ?? "").trim();
}

/** Reads a tune-in address. Missing race facts stay empty so the page can say so. */
export function readTuneIn(params: URLSearchParams): TuneInRace | null {
  const date = text(params.get("date"));
  const slug = text(params.get("track") || params.get("slug"));
  const race = Number(params.get("race"));
  const horse = text(params.get("horse") || params.get("highlight"));
  if (!DATE.test(date) || !slug || !Number.isInteger(race) || race < 1 || !horse) return null;
  return {
    date,
    slug,
    track: slug,
    race,
    horse,
    code: text(params.get("code")) || "gallops",
    country: text(params.get("country")) || "us",
    tz: text(params.get("tz")) || "America/New_York",
    name: text(params.get("name")) || slug.replace(/-/g, " "),
  };
}

export function entriesHref(race: TuneInRace) {
  const params = new URLSearchParams();
  params.set("from", race.date);
  params.set("to", race.date);
  params.set("date", race.date);
  params.set("track", race.slug);
  params.set("race", String(race.race));
  params.set("highlight", race.horse);
  params.set("code", race.code);
  params.set("country", race.country);
  params.set("tz", race.tz);
  return `/stayblz-data?${params.toString()}`;
}

export function watchHref(race: TuneInRace, live: LiveBroadcast) {
  const href = liveTvHref(live);
  const params = new URLSearchParams(href.split("?")[1] ?? "");
  params.set("race", String(race.race));
  params.set("highlight", race.horse);
  return `/tv?${params.toString()}`;
}

/** Live track broadcast for this race, or null when Stayblz does not have that race on air. */
export function watchBroadcast(race: TuneInRace, broadcasts: readonly LiveBroadcast[]) {
  return matchLiveBroadcast(race.name, broadcasts) ?? matchLiveBroadcast(race.slug.replace(/-/g, " "), broadcasts);
}

export function tuneInDestination(race: TuneInRace, broadcasts: readonly LiveBroadcast[]) {
  const live = watchBroadcast(race, broadcasts);
  return live ? watchHref(race, live) : entriesHref(race);
}

export function tuneInPath(race: TuneInRace) {
  const params = new URLSearchParams();
  params.set("date", race.date);
  params.set("track", race.slug);
  params.set("race", String(race.race));
  params.set("horse", race.horse);
  params.set("code", race.code);
  params.set("country", race.country);
  params.set("tz", race.tz);
  if (race.name) params.set("name", race.name);
  return `/my-racing/tune-in?${params.toString()}`;
}
