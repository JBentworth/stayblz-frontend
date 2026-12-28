import type { RaceClass } from "./types";

/** Spec: 1st 10, 2nd 7, 3rd 5, 4th 3, 5th 1. Sixth and worse earn no finish points. */
export const BASE_FINISH_POINTS: Record<number, number> = {
  1: 10,
  2: 7,
  3: 5,
  4: 3,
  5: 1,
};

export const PURSE_WEIGHTS: Record<number, number> = {
  1: 35,
  2: 18,
  3: 12,
  4: 9,
  5: 7,
  6: 5.5,
  7: 4.5,
  8: 3.5,
  9: 3,
  10: 2.5,
};

export function baseFinishPoints(finish: number): number {
  return BASE_FINISH_POINTS[finish] ?? 0;
}

export function classMultiplier(raceClass: string): number {
  const key = raceClass.trim().toLowerCase();
  if (key === "maiden" || key === "claiming") return 1;
  if (key === "allowance" || key === "trial") return 1.25;
  if (key === "stakes" || key === "graded") return 1.5;
  return 1;
}

/** +0.5 pts per horse beaten, max +5.0. */
export function fieldBonus(finish: number, fieldSize: number): number {
  const beaten = Math.max(0, fieldSize - finish);
  return Math.min(5, beaten * 0.5);
}

export function formatMultiplier(multiplier: number): string {
  return Number.isInteger(multiplier) ? `${multiplier.toFixed(1)}x` : `${multiplier}x`;
}

export function rawRacePoints(finish: number, raceClass: string, fieldSize: number): number {
  const base = baseFinishPoints(finish);
  return roundPoints(base * classMultiplier(raceClass) + fieldBonus(finish, fieldSize));
}

/**
 * Race Points = (Base Finish Points × Class Multiplier) + Field Bonus.
 * Disqualified or ineligible starts store the race with 0 points.
 */
export function awardedRacePoints(input: {
  finish: number;
  raceClass: string;
  fieldSize: number;
  disqualified?: boolean;
  eligible?: boolean;
  sustainingPaid?: boolean;
}): number {
  if (input.disqualified) return 0;
  if (input.eligible === false || input.sustainingPaid === false) return 0;
  return rawRacePoints(input.finish, input.raceClass, input.fieldSize);
}

export function pointBreakdown(input: {
  finish: number;
  raceClass: string;
  fieldSize: number;
  awarded?: number;
}): string {
  const base = baseFinishPoints(input.finish);
  const multiplier = classMultiplier(input.raceClass);
  const bonus = fieldBonus(input.finish, input.fieldSize);
  const raw = rawRacePoints(input.finish, input.raceClass, input.fieldSize);
  const awarded = input.awarded ?? raw;
  const formula = `${base} pts base × ${formatMultiplier(multiplier)} ${input.raceClass} + ${bonus.toFixed(1)} field bonus = ${raw.toFixed(1)} pts`;
  if (awarded === 0 && raw > 0) return `${formula} · 0 pts counted`;
  return formula;
}

export function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

export function purseShare(rank: number, divisionPool: number): number {
  const weight = PURSE_WEIGHTS[rank];
  if (!weight) return 0;
  return Math.round(divisionPool * (weight / 100) * 100) / 100;
}

export function asRaceClass(value: string): RaceClass {
  const match = (["Maiden", "Claiming", "Allowance", "Trial", "Stakes", "Graded"] as const).find(
    (item) => item.toLowerCase() === value.trim().toLowerCase(),
  );
  return match ?? "Maiden";
}
