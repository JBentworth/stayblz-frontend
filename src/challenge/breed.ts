import type { ChallengeBreed, ChallengeBreedFilter } from "./types";
import { BREED_SHORT_LABELS, isChallengeBreed } from "./types";

export const CHALLENGE_BREED_STORAGE_KEY = "stayblz.challenge.breed";

export const PROGRAM_BREED_LABELS: Record<ChallengeBreed, string> = {
  QH: "Quarter Horses",
  TB: "Thoroughbreds",
};

export const PROGRAM_BREED_NAMES: Record<ChallengeBreed, string> = {
  QH: "Quarter Horse",
  TB: "Thoroughbred",
};

/** Program pages always send QH or TB. Missing, ALL, or unknown values are QH. */
export function parseProgramBreed(value: string | null | undefined): ChallengeBreed {
  const raw = String(value ?? "").trim().toUpperCase();
  return raw === "TB" ? "TB" : "QH";
}

/** Older Challenge responses omit `breed`. Treat those as the Quarter Horse program. */
export function responseBreed(value: unknown, fallback: ChallengeBreed = "QH"): ChallengeBreed {
  const raw = String(value ?? "").trim().toUpperCase();
  if (raw === "TB") return "TB";
  if (raw === "QH") return "QH";
  return fallback;
}

export function breedQueryValue(breed: ChallengeBreedFilter | ChallengeBreed | null | undefined): ChallengeBreed {
  return breed === "TB" ? "TB" : "QH";
}

export function breedBadgeLabel(breed: ChallengeBreed | "" | null | undefined): string {
  return breed && isChallengeBreed(breed) ? BREED_SHORT_LABELS[breed] : "";
}

export function readStoredChallengeBreed(): ChallengeBreed {
  try {
    return parseProgramBreed(localStorage.getItem(CHALLENGE_BREED_STORAGE_KEY));
  } catch {
    return "QH";
  }
}

export function writeStoredChallengeBreed(breed: ChallengeBreed): void {
  try {
    localStorage.setItem(CHALLENGE_BREED_STORAGE_KEY, breed);
  } catch {
    /* ignore quota / private mode */
  }
}

export function resolveChallengeBreed(urlValue: string | null | undefined): ChallengeBreed {
  if (urlValue != null && String(urlValue).trim()) return parseProgramBreed(urlValue);
  return readStoredChallengeBreed();
}

export function withBreedQuery(path: string, breed: ChallengeBreed | ChallengeBreedFilter | null | undefined): string {
  const selected = breedQueryValue(breed);
  return path.includes("?") ? `${path}&breed=${selected}` : `${path}?breed=${selected}`;
}

export function challengePagePath(path: string, breed: ChallengeBreed, extra?: Record<string, string | undefined>): string {
  const query = new URLSearchParams();
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value) query.set(key, value);
    }
  }
  query.set("breed", breed);
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
