import { fmtDay } from "../../appTime";
import { dateLabel } from "../racing/format";
import { clock } from "../stayblz-data/formfavUi";
import type { HorseRow, HorseStart, IndexCode, Predictions, RaceForm, RaceWhere, Runner, StatLine } from "../stayblz-data/formfavApi";
import { formatRaceAmount, positiveAmount, raceMoneyView } from "../stayblz-data/raceMoney";
import { morningLineLabel, readRunnerCard } from "../stayblz-data/runnerSheet";
import { usDistance } from "../stayblz-data/usDistance";

export type NextEntry = NonNullable<HorseRow["nextEntry"]>;

const NOT_ON_FILE = "Not on file";

export function namesMatch(a: string | null | undefined, b: string | null | undefined) {
  const left = (a ?? "").trim().toLowerCase();
  const right = (b ?? "").trim().toLowerCase();
  return !!left && left === right;
}

export function whereFromEntry(next: NextEntry, history: HorseStart[] | undefined): RaceWhere | null {
  const start = history?.find((row) => row.date === next.date && row.slug === next.slug && row.raceNumber === next.raceNumber);
  if (start?.raceNumber != null) {
    return { date: start.date, code: start.code, tz: start.timezone, track: start.slug, race: start.raceNumber, country: start.country };
  }
  if (next.raceNumber == null || !next.date || !next.slug || !next.code || !next.country || !next.timezone) return null;
  return { date: next.date, code: next.code, tz: next.timezone, track: next.slug, race: next.raceNumber, country: next.country };
}

export function raceSurface(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const value = row.surface ?? row.trackSurface ?? row.track_surface;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function raceDayLabel(day: string | null | undefined) {
  if (!day) return null;
  return fmtDay(day, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) || dateLabel(day, "short");
}

export function postTimeLabel(startTime: string | null | undefined) {
  return clock(startTime ?? null);
}

export function distanceLabel(distance: string | null | undefined) {
  const text = usDistance(distance);
  return text || null;
}

export function moneyLine(form: RaceForm | null) {
  if (!form) return { purse: null as string | null, claim: null as string | null };
  const view = raceMoneyView(form);
  const prize = !view.purse && form.prizeMoney ? positiveAmount(form.prizeMoney) : null;
  return {
    purse: view.purse ?? (prize !== null ? formatRaceAmount(prize) : form.prizeMoney?.trim() || null),
    claim: view.claim,
  };
}

export function earningsLabel(value: string | null | undefined) {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const amount = positiveAmount(raw);
  return amount !== null ? formatRaceAmount(amount) : raw;
}

export function careerRecord(stats: Runner["stats"] | null | undefined) {
  const overall = stats?.overall;
  if (overall && overall.starts != null) return formatRecord(overall);
  return null;
}

function formatRecord(line: StatLine) {
  const starts = line.starts ?? 0;
  const wins = line.wins ?? 0;
  if (line.places != null) return `${starts}-${wins}-${line.places}`;
  return `${starts} starts · ${wins} wins`;
}

export function pedigreeLine(sire: string | null | undefined, dam: string | null | undefined) {
  const left = (sire ?? "").trim();
  const right = (dam ?? "").trim();
  if (left && right) return `${left} × ${right}`;
  if (left) return left;
  if (right) return right;
  return null;
}

export function ageSexLabel(age: string | number | null | undefined, sex: string | null | undefined) {
  const ageText = age === null || age === undefined || age === "" ? "" : String(age).trim();
  const sexText = (sex ?? "").trim();
  if (ageText && sexText) return `${ageText} · ${sexText}`;
  return ageText || sexText || null;
}

export function formLabel(form: string | null | undefined, last20: string | null | undefined) {
  return (form ?? "").trim() || (last20 ?? "").trim() || null;
}

export function morningLine(raw: unknown) {
  const odds = readRunnerCard(raw).odds;
  return odds ? morningLineLabel(odds) : null;
}

export function asRunner(raw: unknown): Partial<Runner> {
  return raw && typeof raw === "object" ? (raw as Partial<Runner>) : {};
}

export function findRunner(runners: unknown[], names: string[]) {
  return runners.find((raw) => names.some((name) => namesMatch(readRunnerCard(raw).name, name))) ?? null;
}

export function predictionFor(predictions: Predictions | null | undefined, names: string[], program: number | null) {
  if (!predictions?.runners.length) return null;
  return (
    predictions.runners.find((row) => program !== null && row.number === program) ??
    predictions.runners.find((row) => names.some((name) => namesMatch(row.name, name))) ??
    null
  );
}

export function modelLine(pred: { rank: number | null; winProb: number | null; placeProb: number | null } | null) {
  if (!pred) return null;
  const parts = [
    pred.rank != null ? `Rank ${pred.rank}` : "",
    pred.winProb != null ? `${Math.round(pred.winProb * 100)}% win` : "",
    pred.placeProb != null ? `${Math.round(pred.placeProb * 100)}% place` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export function angleTags(raw: unknown) {
  return readRunnerCard(raw)
    .badges.map((badge) => badge.label?.trim() ?? "")
    .filter(Boolean);
}

export function onFile(value: string | null | undefined) {
  return value?.trim() ? value.trim() : NOT_ON_FILE;
}

export function horseCode(code: string | null | undefined): IndexCode | null {
  return code === "gallops" || code === "harness" ? code : null;
}

export { NOT_ON_FILE };
