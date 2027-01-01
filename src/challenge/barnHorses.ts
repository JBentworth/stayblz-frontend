import { foalingYearFromRacingAge, racingAgeYears } from "../share/racingAge";
import { matchCatalogHorse } from "./nominateQuery";
import type { AgeCategory, ChallengeBreed, NominationCatalog, NominationCatalogHorse } from "./types";
import { breedFromLabel } from "./types";

export type BarnPickHorse = {
  horseId: string;
  horseName: string;
  sex: string;
  breed: ChallengeBreed | "";
  sireName: string;
  damName: string;
  damSire?: string;
  foalYear: number | null;
  ageCategory: AgeCategory | null;
  alreadyNominated: boolean;
  eligibleToNominate: boolean;
  source: "barn" | "catalog";
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function yearOf(value: unknown): number | null {
  const year = typeof value === "number" ? value : Number(value);
  return Number.isInteger(year) && year > 1900 ? year : null;
}

export function ageCategoryFromFoalYear(foalYear: number | null, nowYear?: number): AgeCategory {
  if (!foalYear) return "2yo";
  const age = racingAgeYears(foalYear, nowYear) ?? -1;
  if (age <= 0) return "weanling";
  if (age === 1) return "yearling";
  if (age === 2) return "2yo";
  if (age === 3) return "3yo";
  return "4yo_plus";
}

export function divisionLabelFromSex(sex: string, ageCategory: AgeCategory | null): string {
  const key = sex.trim().toLowerCase();
  const fillySide = key === "filly" || key === "mare";
  if (ageCategory === "weanling") return fillySide ? "Weanling filly" : "Weanling";
  if (ageCategory === "yearling") return fillySide ? "Yearling filly" : "Yearling";
  if (ageCategory === "2yo") return fillySide ? "2YO Fillies" : "2YO Colts & Geldings";
  if (ageCategory === "3yo") return "3YO Open";
  if (ageCategory === "4yo_plus") return "Older 3+";
  return fillySide ? "Filly / mare" : sex.trim() || "Open";
}

export function barnHorseFromCommunity(row: unknown): Omit<BarnPickHorse, "alreadyNominated" | "eligibleToNominate" | "source" | "ageCategory"> | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const horseId = text(item.id);
  const horseName = text(item.name);
  if (!horseId || !horseName) return null;
  return {
    horseId,
    horseName,
    sex: text(item.sex),
    breed: breedFromLabel(text(item.breed)),
    sireName: text(item.sire),
    damName: text(item.dam),
    damSire: text(item.damSire) || text(item.dam_sire) || text(item.broodmareSire),
    foalYear: yearOf(item.foaledYear),
  };
}

export function barnHorseFromInventory(row: unknown): Omit<BarnPickHorse, "alreadyNominated" | "eligibleToNominate" | "source" | "ageCategory"> | null {
  if (!row || typeof row !== "object") return null;
  const item = row as Record<string, unknown>;
  const horseId = text(item.ownerHorseId) || text(item.id);
  const horseName = text(item.horseName) || text(item.name);
  if (!horseId || !horseName) return null;
  const age = typeof item.age === "number" ? item.age : Number(item.age);
  const foalYear = yearOf(item.foaledYear) ?? foalingYearFromRacingAge(Number.isInteger(age) && age >= 0 ? age : null);
  return {
    horseId,
    horseName,
    sex: text(item.sex),
    breed: breedFromLabel(text(item.breed)),
    sireName: text(item.sire),
    damName: text(item.dam),
    damSire: text(item.damSire) || text(item.dam_sire) || text(item.broodmareSire),
    foalYear,
  };
}

function fromCatalog(horse: NominationCatalogHorse): BarnPickHorse {
  return {
    horseId: horse.horseId,
    horseName: horse.horseName,
    sex: horse.sex ?? "",
    breed: horse.breed || "",
    sireName: horse.sireName ?? "",
    damName: horse.damName ?? "",
    damSire: horse.damSire ?? "",
    foalYear: horse.foalYear,
    ageCategory: horse.ageCategory,
    alreadyNominated: horse.alreadyNominated,
    eligibleToNominate: horse.eligibleToNominate,
    source: "catalog",
  };
}

export function mergeBarnPicks(
  barn: Array<Omit<BarnPickHorse, "alreadyNominated" | "eligibleToNominate" | "source" | "ageCategory">>,
  catalog: NominationCatalog | null,
): BarnPickHorse[] {
  const seen = new Set<string>();
  const picks: BarnPickHorse[] = [];
  for (const horse of barn) {
    const matched = matchCatalogHorse(catalog, horse.horseId, horse.horseName);
    const ageCategory = matched?.ageCategory ?? ageCategoryFromFoalYear(horse.foalYear ?? matched?.foalYear ?? null);
    const pick: BarnPickHorse = {
      horseId: matched?.horseId ?? horse.horseId,
      horseName: matched?.horseName ?? horse.horseName,
      sex: horse.sex || matched?.sex || "",
      breed: horse.breed || matched?.breed || "",
      sireName: horse.sireName || matched?.sireName || "",
      damName: horse.damName || matched?.damName || "",
      damSire: horse.damSire || matched?.damSire || "",
      foalYear: horse.foalYear ?? matched?.foalYear ?? null,
      ageCategory,
      alreadyNominated: matched?.alreadyNominated ?? false,
      eligibleToNominate: matched ? matched.eligibleToNominate : true,
      source: "barn",
    };
    if (seen.has(pick.horseId)) continue;
    seen.add(pick.horseId);
    picks.push(pick);
  }
  for (const horse of catalog?.horses ?? []) {
    if (seen.has(horse.horseId)) continue;
    seen.add(horse.horseId);
    picks.push(fromCatalog(horse));
  }
  return picks;
}

/** Show the picker search box only when the list is long enough to need it. */
export const PICKER_SEARCH_THRESHOLD = 8;

function foldSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Match a picker search against the horse name and the real details shown on its card. */
export function filterBarnPicks<T extends Pick<BarnPickHorse, "horseName" | "sex" | "breed" | "sireName" | "damName" | "foalYear" | "ageCategory">>(picks: T[], query: string): T[] {
  const words = foldSearch(query).split(/\s+/).filter(Boolean);
  if (!words.length) return picks;
  return picks.filter((horse) => {
    const haystack = foldSearch(
      [
        horse.horseName,
        horse.sex,
        horse.breed,
        horse.sireName,
        horse.damName,
        horse.foalYear ? String(horse.foalYear) : "",
        divisionLabelFromSex(horse.sex, horse.ageCategory),
      ].join(" "),
    );
    return words.every((word) => haystack.includes(word));
  });
}

/** Short, real-data line under a picker horse name, e.g. "Foaled 2024". Empty when unknown. */
export function pickerFoaledLabel(foalYear: number | null): string {
  return foalYear ? `Foaled ${foalYear}` : "";
}

async function readJson(path: string, signal?: AbortSignal, headers?: Record<string, string>): Promise<unknown> {
  const { api } = await import("../api");
  return api.get<unknown>(path, { signal, cache: "no-store", ...(headers ? { headers } : {}) });
}

/**
 * `/api/inventory` is scoped to one stable through `X-Stayblz-Stable`. Without that header the
 * backend answers 403 `stable_required`, so the nomination picker only asks for barn inventory
 * once it knows a stable the member belongs to. Returns "" when there is none.
 */
export function pickInventoryStableId(stables: unknown, savedId = ""): string {
  if (!Array.isArray(stables)) return "";
  const ids = stables
    .map((row) => (row && typeof row === "object" ? text((row as Record<string, unknown>).id) : ""))
    .filter(Boolean);
  if (savedId && ids.includes(savedId)) return savedId;
  return ids[0] ?? "";
}

function savedStableId(userId: string): string {
  if (!userId) return "";
  try {
    return localStorage.getItem(`stayblz.stable.${userId}`) ?? "";
  } catch {
    return "";
  }
}

async function inventoryStableId(signal?: AbortSignal): Promise<string> {
  try {
    const body = (await readJson("/api/workspaces", signal)) as { stables?: unknown };
    let userId = "";
    try {
      const { cachedUserSnapshot } = await import("../sessionHint");
      userId = cachedUserSnapshot()?.id ?? "";
    } catch {
      userId = "";
    }
    return pickInventoryStableId(body?.stables, savedStableId(userId));
  } catch {
    return "";
  }
}

/** Load the signed-in member's horses from My horses and barn inventory. Empty on failure. */
export async function fetchBarnHorses(signal?: AbortSignal): Promise<Array<Omit<BarnPickHorse, "alreadyNominated" | "eligibleToNominate" | "source" | "ageCategory">>> {
  const found: Array<Omit<BarnPickHorse, "alreadyNominated" | "eligibleToNominate" | "source" | "ageCategory">> = [];
  const seen = new Set<string>();
  const add = (horse: Omit<BarnPickHorse, "alreadyNominated" | "eligibleToNominate" | "source" | "ageCategory"> | null) => {
    if (!horse || seen.has(horse.horseId)) return;
    seen.add(horse.horseId);
    found.push(horse);
  };

  try {
    const me = (await readJson("/api/community/me", signal)) as { person?: { id?: string } | null };
    const personId = text(me?.person?.id);
    if (personId) {
      const mine = (await readJson(`/api/community/people/${encodeURIComponent(personId)}/horses`, signal)) as { horses?: unknown[] };
      for (const row of mine?.horses ?? []) add(barnHorseFromCommunity(row));
    }
  } catch {
    /* My horses is optional; inventory or the nomination catalog can still fill the picker. */
  }

  const stableId = await inventoryStableId(signal);
  if (stableId && !signal?.aborted) {
    try {
      const inventory = (await readJson("/api/inventory", signal, { "X-Stayblz-Stable": stableId })) as { items?: unknown[] };
      for (const row of inventory?.items ?? []) add(barnHorseFromInventory(row));
    } catch {
      /* Barn inventory is optional for owners who only keep horses on My horses. */
    }
  }
  /* No stable: skip barn inventory entirely instead of sending an un-scoped request that 403s. */

  return found;
}
