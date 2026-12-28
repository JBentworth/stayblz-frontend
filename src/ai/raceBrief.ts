/** Race Briefing context taken from the page. Blank fields are left off. */

import { fmtDay } from "../appTime";

export type RaceContext = {
  horseName: string;
  trackName: string;
  raceDate: string;
  raceNumber: number;
  raceName: string;
  mode: "pre_race" | "post_race";
  form: Record<string, string | number>;
};

function clip(value: string | undefined, max: number): string {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : "";
}

/** A race the page already showed. Null when the track, date, or race number is missing. */
export function raceContext(prefill: Record<string, string>): RaceContext | null {
  const trackName = clip(prefill.track, 80);
  const raceDate = /^(\d{4}-\d{2}-\d{2})/.exec((prefill.date ?? "").trim())?.[1] ?? "";
  const raceNumber = Number((prefill.raceNumber ?? "").trim());
  if (!trackName || !raceDate || !Number.isInteger(raceNumber) || raceNumber < 1 || raceNumber > 99) return null;
  const form: Record<string, string | number> = {};
  const raceName = clip(prefill.race, 500);
  const distance = clip(prefill.distance, 80);
  const raceClass = clip(prefill.raceClass, 120);
  const surface = clip(prefill.surface, 40);
  if (raceName) form.raceName = raceName;
  if (distance) form.distance = distance;
  if (raceClass) form.raceClass = raceClass;
  if (surface) form.surface = surface;
  const runners = Number((prefill.runners ?? "").trim());
  if (Number.isInteger(runners) && runners >= 0 && runners <= 40) form.runners = runners;
  return {
    horseName: clip(prefill.horse, 80),
    trackName,
    raceDate,
    raceNumber,
    raceName,
    mode: prefill.mode === "post_race" ? "post_race" : "pre_race",
    form,
  };
}

export function raceBriefingBody(context: RaceContext): Record<string, unknown> {
  const body: Record<string, unknown> = {
    trackName: context.trackName,
    raceDate: context.raceDate,
    raceNumber: context.raceNumber,
    mode: context.mode,
  };
  if (context.horseName) body.horseName = context.horseName;
  if (Object.keys(context.form).length) body.form = context.form;
  return body;
}

function numberedRace(raceNumber: number): string {
  return `Race ${raceNumber}`;
}

/** True when the stored race name is blank or only repeats the race number. */
export function isBareRaceNumber(name: string, raceNumber: number): boolean {
  const trimmed = name.trim();
  if (!trimmed) return true;
  const n = String(raceNumber);
  return new RegExp(`^(?:race\\s*#?\\s*|r\\s*)?${n}$`, "i").test(trimmed);
}

export function raceContextParts(context: RaceContext): string[] {
  const numbered = numberedRace(context.raceNumber);
  const raceLabel = isBareRaceNumber(context.raceName, context.raceNumber) ? numbered : context.raceName.trim();
  const parts = [context.horseName, raceLabel, context.trackName];
  if (raceLabel !== numbered) parts.push(numbered);
  parts.push(fmtDay(context.raceDate) || context.raceDate);
  return parts.filter(Boolean);
}

export function raceContextDate(context: RaceContext): string {
  return fmtDay(context.raceDate) || context.raceDate;
}

export function raceContextLine(context: RaceContext): string {
  return raceContextParts(context).join(" · ");
}
