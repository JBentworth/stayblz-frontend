export type BreedId = "thoroughbred" | "quarter_horse" | "paint" | "appaloosa" | "arabian";

export type BreedBadge = { id: string; label: string; small: boolean };

const ALLOWED = new Set<string>(["thoroughbred", "quarter_horse", "paint", "appaloosa", "arabian", "both"]);

export function breedBadges(breeds: string[]): BreedBadge[] {
  const set = new Set(breeds);
  const badges: BreedBadge[] = [];
  const thoroughbred = set.has("thoroughbred");
  const quarter = set.has("quarter_horse");
  if (thoroughbred && quarter) badges.push({ id: "both", label: "TB + QH", small: false });
  else if (thoroughbred) badges.push({ id: "thoroughbred", label: "TB", small: false });
  else if (quarter) badges.push({ id: "quarter_horse", label: "QH", small: false });
  if (set.has("paint")) badges.push({ id: "paint", label: "Paint", small: true });
  if (set.has("appaloosa")) badges.push({ id: "appaloosa", label: "Appaloosa", small: true });
  if (set.has("arabian")) badges.push({ id: "arabian", label: "Arabian", small: true });
  return badges;
}

/** TB and QH each include mixed tracks. TB + QH is only tracks that run both. */
export function matchesBreed(breeds: string[], filter: string) {
  if (!filter) return true;
  const set = new Set(breeds);
  if (filter === "both") return set.has("thoroughbred") && set.has("quarter_horse");
  return set.has(filter);
}

export function sortForHorse<T extends { breeds: string[] }>(tracks: T[], breed: string) {
  if (!ALLOWED.has(breed) || breed === "both") return tracks;
  return [...tracks].sort((a, b) => Number(b.breeds.includes(breed)) - Number(a.breeds.includes(breed)));
}
