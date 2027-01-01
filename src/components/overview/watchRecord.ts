import type { WatchHorse } from "./raceWatch";

type StartLike = { date?: string | null; position?: number | null };

function isoDay(value: string | null | undefined) {
  const day = (value ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
}

function startKey(row: StartLike) {
  return `${isoDay(row.date)}|${row.position ?? ""}`;
}

/** Starts, wins, and top-three finishes from runs dated inside the last 30 days. */
export function recordFromStarts(starts: StartLike[], from: string, today: string) {
  const seen = new Set<string>();
  let count = 0;
  let wins = 0;
  let places = 0;
  for (const row of starts) {
    const day = isoDay(row.date);
    if (!day || day < from || day > today) continue;
    const key = startKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    count += 1;
    if (row.position === 1) wins += 1;
    if (row.position != null && row.position <= 3) places += 1;
  }
  return { starts: count, wins, places };
}

/**
 * Dashboard 30-day record. Prefer the API counts when they already include the
 * listed last start. When the API says 0–0–0 but a last start or recent finish
 * falls inside the window, count those runs so the card matches What's new.
 */
export function watchWindowRecord(horse: WatchHorse, from: string, today: string) {
  const race = horse.race;
  if (!race) return { starts: 0, wins: 0, places: 0 };
  const listed = [...(race.recent ?? []), race.lastStart].filter((row): row is NonNullable<typeof row> => !!row);
  const fromListed = recordFromStarts(listed, from, today);
  if (fromListed.starts > race.starts) return fromListed;
  return { starts: race.starts, wins: race.wins, places: race.places };
}
