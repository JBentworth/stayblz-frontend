export type VerifyHorseOption = { horseId: string; horseName: string };

const PLACEHOLDER_HORSE_NAMES = new Set([
  "pending",
  "unnamed",
  "unknown",
  "tbd",
  "placeholder",
  "n/a",
  "na",
  "none",
  "horse pending",
  "pending horse",
  "unnamed horse",
]);

export function normalizeHorseName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isPlaceholderHorseName(name: string): boolean {
  const normalized = normalizeHorseName(name);
  if (!normalized) return true;
  if (PLACEHOLDER_HORSE_NAMES.has(normalized)) return true;
  return normalized.startsWith("pending ") || normalized.endsWith(" pending");
}

/** Horse picker for Verify ownership / role: drop placeholders, dedupe by name, sort A–Z. */
export function verifyHorseOptions(
  ledgerHorses: Array<{ horseId: string; horseName: string }> | null | undefined,
  catalogHorses: Array<{ horseId: string; horseName: string }> | null | undefined,
): VerifyHorseOption[] {
  const byName = new Map<string, VerifyHorseOption>();
  const add = (horseId: string, horseName: string) => {
    if (!horseId || isPlaceholderHorseName(horseName)) return;
    const key = normalizeHorseName(horseName);
    if (byName.has(key)) return;
    byName.set(key, { horseId, horseName: horseName.trim().replace(/\s+/g, " ") });
  };
  for (const horse of ledgerHorses ?? []) add(horse.horseId, horse.horseName);
  for (const horse of catalogHorses ?? []) add(horse.horseId, horse.horseName);
  return [...byName.values()].sort((left, right) =>
    left.horseName.localeCompare(right.horseName, undefined, { sensitivity: "base" }),
  );
}
