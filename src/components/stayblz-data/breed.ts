/**
 * Breed labels for race data. FormFav has no breed: its "gallops" code holds Thoroughbreds and Quarter Horses, and our
 * server works out which (lib/formFavBreed.ts in the backend). Never write "Thoroughbred" from the code alone (boss,
 * 2026-12-03: Xs Nme, a Quarter Horse, was shown as a Thoroughbred).
 */
export type Breed = "thoroughbred" | "quarter_horse" | "standardbred";
/** On every horse from a newer server. `breedSure` false: only the distance it ran says so. */
export interface BreedInfo {
  breed?: Breed | null;
  breedSure?: boolean;
}

/** The whole "gallops" code (filters, and races with both breeds). */
export const FLAT_LABEL = "Thoroughbred & Quarter Horse";
const NAMES: Record<Breed, string> = { thoroughbred: "Thoroughbred", quarter_horse: "Quarter Horse", standardbred: "Harness" };

/** "Quarter Horse", "Likely Quarter Horse", "Harness", or "" when nothing is known (leave it out). */
export function breedLabel(horse: BreedInfo & { code?: string | null }): string {
  if (horse.code === "harness") return NAMES.standardbred;
  if (!horse.breed) return "";
  return `${horse.breedSure === false ? "Likely " : ""}${NAMES[horse.breed]}`;
}

/** A race's: one breed, both, or "" when nothing is known. */
export const raceBreedLabel = (breed: Breed | "mixed" | null | undefined) => (breed === "mixed" ? FLAT_LABEL : breed ? NAMES[breed] : "");
