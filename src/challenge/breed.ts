import type { ChallengeBreed, ChallengeBreedFilter } from "./types";
import { BREED_SHORT_LABELS, isChallengeBreed } from "./types";

export function breedQueryValue(breed: ChallengeBreedFilter | null | undefined): ChallengeBreed | null {
  return breed === "QH" || breed === "TB" ? breed : null;
}

export function breedBadgeLabel(breed: ChallengeBreed | "" | null | undefined): string {
  return breed && isChallengeBreed(breed) ? BREED_SHORT_LABELS[breed] : "";
}
