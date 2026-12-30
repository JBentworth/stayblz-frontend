import type { Pregnancy } from "./types";

export function isOpenPregnancy(pregnancy: Pick<Pregnancy, "status">) {
  return pregnancy.status === "in_foal" || pregnancy.status === "foal_watch";
}

export function openPregnancyForMare(pregnancies: Pregnancy[], horseId: string) {
  if (!horseId) return null;
  return pregnancies.find((item) => item.carryingHorseId === horseId && isOpenPregnancy(item)) ?? null;
}

export function pregnancyExistsId(error: unknown) {
  if (!error || typeof error !== "object") return "";
  const bag = error as { status?: number; code?: string; details?: Record<string, unknown> };
  const code = bag.code || (typeof bag.details?.code === "string" ? bag.details.code : "");
  if (bag.status !== 409 || code !== "pregnancy_exists") return "";
  const id = bag.details?.pregnancyId;
  return typeof id === "string" ? id : "";
}

export function pregnancyHasRecords(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const bag = error as { status?: number; code?: string; details?: Record<string, unknown> };
  const code = bag.code || (typeof bag.details?.code === "string" ? bag.details.code : "");
  return bag.status === 409 && code === "pregnancy_has_records";
}
