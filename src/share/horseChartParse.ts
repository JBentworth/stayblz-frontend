/**
 * Parse in-app race chart rows. Kept free of the API client so unit checks can import it.
 */
import type { HorseHistoryRace } from "./horseHistory";

export type RaceChartRunner = {
  finish: number | null;
  name: string;
  margin: string;
  odds: string;
  jockey: string;
  trainer: string;
  time: string;
};

export type RaceChart = {
  date: string;
  track: string;
  raceNumber: number | null;
  raceClass: string;
  distance: string;
  surface: string;
  condition: string;
  finalTime: string;
  winnerTime: string;
  field: number | null;
  runners: RaceChartRunner[];
  source: string;
  /** The chart route said the full field is not available. */
  unavailable?: boolean;
};

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] != null && row[key] !== "") return row[key];
  }
  return undefined;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function oddsLabel(value: unknown): string {
  const label = text(value);
  if (label) return label;
  const n = num(value);
  return n == null ? "" : String(n);
}

export function parseChartRunner(value: unknown, index: number): RaceChartRunner | null {
  const row = rec(value);
  if (!row) {
    const name = text(value);
    return name ? { finish: index + 1, name, margin: "", odds: "", jockey: "", trainer: "", time: "" } : null;
  }
  const name = text(pick(row, ["name", "horse", "horseName", "horse_name"]));
  if (!name) return null;
  return {
    finish: num(pick(row, ["finish", "position", "finishPosition", "finish_position", "place"])) ?? (row.scratched === true ? null : index + 1),
    name,
    margin: text(pick(row, ["margin", "beaten", "lengths", "marginLengths", "margin_lengths"])),
    odds: oddsLabel(pick(row, ["odds", "finalOdds", "final_odds", "startingPrice", "starting_price", "sp"])),
    jockey: text(pick(row, ["jockey", "jockeyName", "jockey_name"])),
    trainer: text(pick(row, ["trainer", "trainerName", "trainer_name"])),
    time: text(pick(row, ["time", "finalTime", "final_time", "horseTime", "horse_time"])),
  };
}

function runnersFrom(value: unknown): RaceChartRunner[] {
  const root = rec(value);
  const rows = list(
    Array.isArray(value)
      ? value
      : root
        ? pick(root, ["finishOrder", "finish_order", "runners", "finishingOrder", "finishing_order", "placings", "results", "order", "horses", "chart"])
        : [],
  );
  return rows.map((row, index) => parseChartRunner(row, index)).filter((row): row is RaceChartRunner => !!row);
}

export function parseRaceChart(value: unknown, race?: HorseHistoryRace | null): RaceChart | null {
  if (value == null) return null;
  const root = rec(value);
  const runners = runnersFrom(value);
  if (!root && !runners.length) return null;
  const row = root ?? {};
  const date = text(pick(row, ["date", "raceDate", "race_date"])) || race?.date || "";
  const track = text(pick(row, ["track", "trackName", "track_name"])) || race?.track || "";
  const raceNumber = num(pick(row, ["raceNumber", "race_number", "race"])) ?? race?.raceNumber ?? null;
  if (!runners.length && !date && !track && raceNumber == null) return null;
  return {
    date,
    track,
    raceNumber,
    raceClass: text(pick(row, ["raceClass", "race_class", "raceType", "race_type", "class"])) || race?.raceClass || "",
    distance: text(pick(row, ["distance", "distanceLabel", "distance_label"])) || race?.distance || "",
    surface: text(pick(row, ["surface"])) || race?.surface || "",
    condition: text(pick(row, ["condition", "trackCondition", "track_condition", "going"])) || race?.condition || "",
    finalTime: text(pick(row, ["finalTime", "final_time", "time"])) || race?.finalTime || "",
    winnerTime: text(pick(row, ["winnerTime", "winner_time", "winningTime", "winning_time"])) || race?.winnerTime || "",
    field: num(pick(row, ["field", "fieldSize", "field_size", "starters"])) ?? race?.field ?? (runners.length || null),
    runners,
    source: text(pick(row, ["source"])) || race?.source || "",
  };
}

export function chartFromRace(race: HorseHistoryRace, horseName: string): RaceChart {
  const embedded = parseRaceChart(race.chart, race);
  if (embedded?.runners.length) return embedded;
  const self: RaceChartRunner | null = horseName
    ? {
        finish: race.finish,
        name: horseName,
        margin: "",
        odds: race.odds,
        jockey: race.jockey,
        trainer: race.trainer,
        time: race.finalTime || race.winnerTime,
      }
    : null;
  return {
    date: race.date,
    track: race.track,
    raceNumber: race.raceNumber,
    raceClass: race.raceClass || race.raceType,
    distance: race.distance,
    surface: race.surface,
    condition: race.condition,
    finalTime: race.finalTime,
    winnerTime: race.winnerTime,
    field: race.field,
    runners: embedded?.runners.length ? embedded.runners : self ? [self] : [],
    source: race.source,
  };
}
