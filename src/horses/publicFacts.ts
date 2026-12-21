import { api, ApiError } from "../api";
import { community, type HorseDetail, type HorseInput, type HorseSex } from "../components/community/api";
import {
  parsePublicFacts,
  sexFromPublic,
  type PublicFactField,
  type PublicFactsAnswer,
} from "./publicFactsParse";

export {
  PUBLIC_FACT_FIELDS,
  defaultPublicFactPicks,
  parsePublicFacts,
  sexFromPublic,
  type PublicFactField,
  type PublicFactSuggestion,
  type PublicFactsAnswer,
  type PublicRaceSuggestion,
} from "./publicFactsParse";

function horseInputFrom(horse: HorseDetail): HorseInput {
  return {
    name: horse.name,
    breed: horse.breed,
    sex: horse.sex,
    foaledYear: horse.foaledYear,
    color: horse.color,
    sire: horse.sire,
    dam: horse.dam,
    damSire: horse.damSire ?? "",
    status: horse.status,
    trainer: horse.trainer,
    location: horse.location,
    stateBred: horse.stateBred || horse.foalingState || "",
    inFoalTo: horse.inFoalTo || "",
    coverDate: horse.coverDate || "",
    description: horse.description,
    visibility: horse.visibility ?? "inherit",
  };
}

function lockedField(horse: HorseDetail, field: PublicFactField): boolean {
  const raceLocked = Boolean(horse.raceData) && ["breed", "foaledYear", "sex", "sire", "dam", "trainer"].includes(field);
  const papersLocked = (Boolean(horse.breedConfirmed) || Boolean(horse.registryDocumented)) && field === "breed";
  return raceLocked || papersLocked;
}

export async function loadPublicFacts(horse: HorseDetail, signal?: AbortSignal): Promise<PublicFactsAnswer> {
  const body = await api.post<unknown>(`/api/horses/${encodeURIComponent(horse.id)}/public-facts`, {}, { signal });
  return parsePublicFacts(body, horse);
}

export function publicFactsError(error: unknown): string {
  if (error instanceof ApiError && (error.status === 501 || error.code === "route_not_found")) {
    return "Public info lookup isn't on this server yet. Nothing was changed.";
  }
  return error instanceof Error && error.message ? error.message : "Public info couldn't be loaded.";
}

export async function savePublicFacts(
  horse: HorseDetail,
  answer: PublicFactsAnswer,
  picks: Record<string, boolean>,
): Promise<{ horse: HorseDetail; pending: boolean; saved: number }> {
  const next = horseInputFrom(horse);
  let saved = 0;
  for (const field of answer.fields) {
    if (!picks[field.id] || lockedField(horse, field.field)) continue;
    if (field.field === "foaledYear") {
      const year = Number(field.value);
      if (Number.isInteger(year)) next.foaledYear = year;
    } else if (field.field === "sex") {
      const sex = sexFromPublic(field.value);
      if (sex) next.sex = sex as HorseSex;
    } else if (field.field === "damSire") {
      next.damSire = field.value;
    } else {
      next[field.field] = field.value;
    }
    saved += 1;
  }
  let pending = false;
  let updated = horse;
  if (saved) {
    const result = await community.updateHorse(horse.id, next);
    pending = Boolean(result.pending);
    updated = { ...horse, ...result.horse };
  }
  for (const race of answer.records) {
    if (!picks[race.id]) continue;
    const already = horse.records.some(
      (row) => row.raceDate === race.record.raceDate && row.track === race.record.track && (row.raceName || "") === (race.record.raceName || ""),
    );
    if (already) continue;
    const result = await community.addRecord(horse.id, { ...race.record, share: false });
    if ("pending" in result) pending = true;
    else {
      updated = {
        ...updated,
        records: [result.record, ...updated.records],
        stats: result.stats ?? updated.stats,
      };
    }
    saved += 1;
  }
  return { horse: updated, pending, saved };
}
