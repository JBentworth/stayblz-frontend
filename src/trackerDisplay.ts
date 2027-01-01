/** Barn tracker cards: missing ages and empty facts should not read as 0 or a stray dot. */

export function trackerAgeLabel(age: number | null | undefined): string {
  return typeof age === "number" && Number.isFinite(age) && age > 0 ? `${age} yo` : "Age unknown";
}

export function trackerFactLine(horse: { breed?: string | null; age?: number | null; location?: string | null }): string {
  return [horse.breed?.trim() || null, trackerAgeLabel(horse.age), horse.location?.trim() || null].filter(Boolean).join(" · ");
}

export function horseNameKey(name: string | null | undefined): string {
  return (name ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
