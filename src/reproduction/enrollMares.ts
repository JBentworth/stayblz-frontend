import { isMareSex } from "./format";

export type EnrollHorse = {
  id: string;
  horseName: string;
  sex: string;
  status?: string;
};

/** Barn or My horses status that marks a mare as a breeding animal. */
export function isBreedingHorseStatus(status: string | null | undefined): boolean {
  const key = (status ?? "").trim().toLowerCase().replace(/[_-]+/g, " ");
  return key === "breeding" || key === "broodmare";
}

function knownNonMareSex(sex: string): boolean {
  const key = sex.trim().toLowerCase();
  if (!key || key === "not recorded") return false;
  return !isMareSex(sex);
}

/**
 * Inventory mares that can still be enrolled.
 * Default list is Breeding mares. "Show all mares" includes racing, training, resting, retired, and untagged mares.
 */
export function enrollableMares<T extends EnrollHorse>(
  barn: T[],
  enrolledIds: Iterable<string>,
  showAllMares: boolean,
): T[] {
  const enrolled = enrolledIds instanceof Set ? enrolledIds : new Set(enrolledIds);
  return barn.filter((horse) => {
    if (enrolled.has(horse.id)) return false;
    if (knownNonMareSex(horse.sex)) return false;
    if (!showAllMares && !isBreedingHorseStatus(horse.status)) return false;
    return true;
  });
}
