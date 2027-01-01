import type { RaceRecord } from "../components/community/api";

type RaceRow = RaceRecord & { raceNumber?: number | null; race_number?: number | null };

function raceNumberOf(race: RaceRow): string {
  if (typeof race.raceNumber === "number" && Number.isFinite(race.raceNumber)) return String(race.raceNumber);
  if (typeof race.race_number === "number" && Number.isFinite(race.race_number)) return String(race.race_number);
  const fromName = /\brace\s*(\d+)\b/i.exec(race.raceName || "");
  return fromName ? fromName[1] : "";
}

/** Keep the first row for each date + track + race number. */
export function dedupePerformanceHistory(records: RaceRecord[]): RaceRecord[] {
  const seen = new Set<string>();
  const unique: RaceRecord[] = [];
  for (const race of records) {
    const date = (race.raceDate || "").slice(0, 10);
    const track = (race.track || "").trim().replace(/\s+/g, " ").toLowerCase();
    const number = raceNumberOf(race);
    const key = number ? `${date}|${track}|${number}` : `${date}|${track}|${(race.raceName || "").trim().toLowerCase()}|${race.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(race);
  }
  return unique;
}

export function isMissingSection(reason: unknown): boolean {
  return Boolean(reason && typeof reason === "object" && "status" in reason && Number((reason as { status?: number }).status) === 404);
}
