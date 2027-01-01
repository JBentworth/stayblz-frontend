import { isTrackCondition } from "../../share/horseHistory";

const GOING =
  /^(fast|good|firm|yielding|soft|heavy|muddy|sloppy|frozen|slow|wet(?:\s+fast)?|sealed)(?:\s+to\s+(?:fast|good|firm|yielding|soft|heavy|muddy|sloppy|slow))?$/i;

/** Track going such as Fast or Good. Race books such as "Open | 3 year olds and up" are not going. */
export function isTrackGoing(value: string | null | undefined): boolean {
  const text = (value ?? "").trim();
  if (!text) return false;
  return isTrackCondition(text) || GOING.test(text);
}

export function splitConditionRows<T extends Record<string, unknown>>(
  rows: T[] | null | undefined,
  field = "condition",
): { track: T[]; race: T[] } {
  const track: T[] = [];
  const race: T[] = [];
  for (const row of rows ?? []) {
    const label = typeof row[field] === "string" ? row[field] : "";
    if (!label.trim()) continue;
    if (isTrackGoing(label)) track.push(row);
    else race.push(row);
  }
  return { track, race };
}
