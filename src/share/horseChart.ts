/**
 * In-app race chart for a public horse page.
 * Reads chart rows already on the history payload, then tries public chart routes.
 * A missing route or field stays empty so the sheet can still show this horse's own start.
 */
import { api, ApiError } from "../api";
import { formFav, type IndexCode, type RaceDetail } from "../components/stayblz-data/formfavApi";
import { chartFromRace, parseRaceChart, type RaceChart } from "./horseChartParse";
import type { HorseHistoryRace } from "./horseHistory";

export type { RaceChart, RaceChartRunner } from "./horseChartParse";
export { chartFromRace, parseRaceChart } from "./horseChartParse";

function chartFromFormFav(detail: RaceDetail, race: HorseHistoryRace, horseName: string): RaceChart | null {
  const placings = detail.results?.placings ?? [];
  const runners = placings
    .filter((row) => !row.scratched && (row.name || row.position != null))
    .map((row, index) => ({
      finish: row.position ?? index + 1,
      name: (row.name ?? "").trim(),
      margin: (row.margin ?? "").trim(),
      odds: row.startingPrice == null ? "" : String(row.startingPrice),
      jockey: (row.jockey ?? "").trim(),
      trainer: (row.trainer ?? "").trim(),
      time: "",
    }))
    .filter((row) => row.name);
  if (!runners.length) return chartFromRace(race, horseName);
  return {
    date: detail.form.date || race.date,
    track: detail.form.track || race.track,
    raceNumber: detail.form.raceNumber ?? race.raceNumber,
    raceClass: detail.form.raceClass || race.raceClass,
    distance: detail.form.distance || race.distance,
    surface: detail.form.surface || race.surface,
    condition: detail.form.condition || race.condition,
    finalTime: race.finalTime,
    winnerTime: race.winnerTime,
    field: detail.form.numberOfRunners ?? race.field ?? runners.length,
    runners,
    source: "formfav",
  };
}

async function quietGet(path: string, signal?: AbortSignal): Promise<unknown> {
  try {
    return await api.get<unknown>(path, { signal, background: true });
  } catch (error) {
    if (chartUnavailable(error)) throw error;
    return null;
  }
}

function chartUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && (error.code === "chart_unavailable" || /chart unavailable/i.test(error.message));
}

function unavailableChart(race: HorseHistoryRace): RaceChart {
  return { ...chartFromRace(race, ""), runners: [], unavailable: true };
}

function chartQuery(code: string, name: string, race: HorseHistoryRace): string {
  const params = new URLSearchParams();
  if (code) params.set("code", code);
  if (name) params.set("name", name);
  if (race.date) params.set("date", race.date);
  if (race.track) params.set("track", race.track);
  if (race.raceNumber != null) {
    params.set("raceNumber", String(race.raceNumber));
    params.set("race", String(race.raceNumber));
  }
  return params.toString();
}

function trackSlug(track: string): string {
  return track.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Load the fullest chart available. Missing routes fall back to this horse's stored start. */
export async function loadRaceChart(input: {
  code: string;
  name: string;
  race: HorseHistoryRace;
  signedIn: boolean;
  signal?: AbortSignal;
}): Promise<RaceChart> {
  const fallback = chartFromRace(input.race, input.name);
  if (fallback.runners.length > 1) return fallback;
  const query = chartQuery(input.code, input.name, input.race);
  const paths = [
    input.race.chartPath,
    `/api/public/racing-horses/history/chart?${query}`,
    `/api/public/racing-horses/chart?${query}`,
    `/api/public/racing-horses/races/chart?${query}`,
  ].filter((path): path is string => !!path && path.startsWith("/api/"));
  for (const path of paths) {
    if (input.signal?.aborted) return fallback;
    try {
      const parsed = parseRaceChart(await quietGet(path, input.signal), input.race);
      if (parsed?.runners.length) return parsed;
    } catch (error) {
      if (chartUnavailable(error)) return unavailableChart(input.race);
      return fallback;
    }
  }
  if (input.signedIn && input.race.date && input.race.raceNumber != null && input.race.track) {
    try {
      const code: IndexCode = input.code === "harness" ? "harness" : "gallops";
      const detail = await formFav.race(
        {
          date: input.race.date,
          code,
          tz: "America/New_York",
          track: trackSlug(input.race.track),
          race: input.race.raceNumber,
          country: "us",
        },
        input.signal,
      );
      const parsed = chartFromFormFav(detail, input.race, input.name);
      if (parsed?.runners.length) return parsed;
    } catch {
      /* Signed-out visitors and missing race cards keep the stored start. */
    }
  }
  return fallback;
}
