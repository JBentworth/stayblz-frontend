import { api, ApiError } from "../../api";
import { community, horseImageUrl, horseMediaPicture, type Horse, type HorseDetail } from "../community/api";
import { matchChoice } from "../../horses/publicProfile";
import { racingAgeYears } from "../../share/racingAge";
import { BREEDS, COLORS, GENDERS, TYPES } from "./options";
import {
  catalogFromListing,
  catalogText,
  emptyCatalogFacts,
  type CatalogFacts,
  type CatalogMedia,
} from "./catalogParse";

export type PrefillHorse = {
  id: string;
  name: string;
  breed: string;
  sex: string;
  color: string;
  location: string;
  sire?: string;
  dam?: string;
  damSire?: string;
};

export type ListingPrefill = {
  horseId: string;
  name: string;
  breed: string;
  gender: string;
  color: string;
  age: string;
  location: string;
  type: string;
  discipline: string;
  description: string;
  facts: CatalogFacts;
  photos: CatalogMedia[];
  source: "prefill" | "horse";
};

type Loose = Record<string, unknown>;

const asRecord = (value: unknown): Loose | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null;

async function readJson(path: string, signal?: AbortSignal): Promise<unknown | null> {
  try {
    return await api.get<unknown>(path, { signal });
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 401 || error.status === 403 || error.status === 501)) {
      return null;
    }
    throw error;
  }
}

function ageFromYear(year: number | null): string {
  if (!year) return "";
  const age = racingAgeYears(year);
  return age != null && age <= 40 ? String(age) : "";
}

function typeFromHorse(horse: Pick<Horse, "status" | "sex">): string {
  if (horse.status === "breeding" && (horse.sex === "mare" || horse.sex === "filly")) return "broodmare";
  if (horse.sex === "stallion") return "stallion";
  if (horse.status === "racing") return "racehorse";
  if (horse.status === "retired") return "retired-racehorse";
  return matchChoice(horse.status, TYPES);
}

function photosFromHorse(horse: HorseDetail): CatalogMedia[] {
  const media: CatalogMedia[] = [];
  for (const image of horse.images ?? []) {
    const picture = horseMediaPicture(image);
    if (image.kind === "video") {
      media.push({
        id: image.id,
        kind: "video",
        url: picture ?? "",
        posterUrl: picture ?? undefined,
        videoUrl: horseImageUrl(image.id),
        label: image.caption || undefined,
      });
      continue;
    }
    if (picture) media.push({ id: image.id, kind: "photo", url: picture, label: image.caption || undefined });
  }
  return media;
}

function factsFromHorse(horse: HorseDetail): CatalogFacts {
  const facts = emptyCatalogFacts();
  facts.horseId = horse.id;
  facts.foaledYear = horse.foaledYear;
  facts.stateBred = catalogText(horse.stateBred || horse.foalingState, 40);
  facts.registration = catalogText(horse.registrationNumber, 80);
  facts.consignor = catalogText(horse.owner?.name, 80);
  facts.barn = catalogText(horse.trainer, 80);
  facts.pedigree = {
    ...facts.pedigree,
    sire: catalogText(horse.sire),
    dam: catalogText(horse.dam),
    damSire: catalogText(horse.damSire),
  };
  facts.race = {
    ...facts.race,
    starts: horse.stats?.starts ?? null,
    wins: horse.stats?.wins ?? null,
    places: horse.stats?.places ?? null,
    shows: horse.stats?.shows ?? null,
    earnings:
      typeof horse.stats?.earningsCents === "number" && horse.stats.earningsCents > 0
        ? `$${Math.round(horse.stats.earningsCents / 100).toLocaleString("en-US")}`
        : "",
    lines: (horse.records ?? [])
      .filter((record) => !record.earningsSummary)
      .slice(0, 8)
      .map((record) => ({
        date: record.raceDate,
        track: record.track,
        race: record.raceName,
        finish: record.finish ? String(record.finish) : "",
        note: record.notes || "",
      })),
    training: catalogText(horse.status, 80),
  };
  facts.repository = {
    ...facts.repository,
    papersOnFile: !!(horse.registryDocumented || horse.owned),
    breeding: horse.inFoalTo ? "in-foal" : "",
    coveringSire: catalogText(horse.inFoalTo),
    lastService: catalogText(horse.coverDate, 40),
  };
  return facts;
}

function prefillFromPayload(horseId: string, body: unknown): ListingPrefill | null {
  const root = asRecord(body);
  if (!root) return null;
  const listing = asRecord(root.prefill) ?? asRecord(root.listing) ?? asRecord(root.horse) ?? root;
  const name = catalogText(listing.name, 80);
  if (!name) return null;
  const catalog = catalogFromListing({
    ...listing,
    description: catalogText(listing.description, 2000),
    photos: listing.photos ?? listing.media,
    documents: listing.documents,
  });
  return {
    horseId,
    name,
    breed: matchChoice(catalogText(listing.breed, 40), BREEDS),
    gender: matchChoice(catalogText(listing.gender ?? listing.sex, 40), GENDERS),
    color: matchChoice(catalogText(listing.color, 40), COLORS),
    age: catalogText(listing.age, 4) || ageFromYear(catalog.foaledYear),
    location: catalogText(listing.location, 80),
    type: matchChoice(catalogText(listing.type ?? listing.horseType, 40), TYPES),
    discipline: catalogText(listing.discipline, 40),
    description: catalog.description,
    facts: catalog,
    photos: catalog.media,
    source: "prefill",
  };
}

async function workoutsFor(horseId: string, signal?: AbortSignal) {
  const body = await readJson(`/api/horses/${encodeURIComponent(horseId)}/workouts`, signal);
  const root = asRecord(body);
  const rows = Array.isArray(root?.workouts) ? root.workouts : [];
  return rows.flatMap((item) => {
    const row = asRecord(item);
    if (!row) return [];
    const date = catalogText(row.date ?? row.workoutDate, 40);
    const track = catalogText(row.track, 80);
    const distance = catalogText(row.distance ?? row.distanceLabel, 40);
    const time = catalogText(row.time ?? row.workoutTime, 40);
    const note = catalogText(row.title ?? row.note, 180);
    if (!date && !track && !time && !note) return [];
    return [{ date, track, distance, time, note }];
  });
}

export async function listMyHorses(signal?: AbortSignal): Promise<PrefillHorse[]> {
  try {
    const me = await community.me();
    if (!me.person) return [];
    const body = await api.get<{ horses: Horse[] }>(`/api/community/people/${encodeURIComponent(me.person.id)}/horses`, { signal });
    return (body.horses ?? [])
      .filter((horse) => horse.mine !== false)
      .map((horse) => ({
        id: horse.id,
        name: horse.name,
        breed: horse.breed,
        sex: horse.sex,
        color: horse.color,
        location: horse.location,
        sire: horse.sire,
        dam: horse.dam,
        damSire: horse.damSire ?? "",
      }));
  } catch {
    return [];
  }
}

/** Prefill a listing from a barn horse. Uses the catalog prefill route when it exists. */
export async function prefillListingFromHorse(horseId: string, signal?: AbortSignal): Promise<ListingPrefill> {
  const attempts = [
    `/api/marketplace/prefill/${encodeURIComponent(horseId)}`,
    `/api/marketplace/listings/prefill/${encodeURIComponent(horseId)}`,
    `/api/marketplace/horses/${encodeURIComponent(horseId)}/prefill`,
  ];
  for (const path of attempts) {
    const body = await readJson(path, signal);
    const parsed = body ? prefillFromPayload(horseId, body) : null;
    if (parsed) return parsed;
  }
  try {
    const posted = await api.post<unknown>("/api/marketplace/prefill", { horseId }, { signal });
    const parsed = prefillFromPayload(horseId, posted);
    if (parsed) return parsed;
  } catch (error) {
    if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 405 && error.status !== 501)) {
      if (!(error instanceof ApiError)) throw error;
    }
  }

  const detail = await community.horse(horseId);
  const horse = detail.horse;
  const facts = factsFromHorse(horse);
  const workouts = await workoutsFor(horseId, signal).catch(() => []);
  if (workouts.length) facts.race.workouts = workouts;
  return {
    horseId,
    name: horse.name,
    breed: matchChoice(horse.breed, BREEDS),
    gender: matchChoice(horse.sex, GENDERS),
    color: matchChoice(horse.color, COLORS),
    age: ageFromYear(horse.foaledYear),
    location: horse.location,
    type: typeFromHorse(horse),
    discipline: horse.status === "racing" ? "flat-racing" : horse.status === "breeding" ? "breeding" : "",
    description: horse.description || "",
    facts,
    photos: photosFromHorse(horse),
    source: "horse",
  };
}

export async function importPrefillPhoto(url: string, name: string): Promise<File | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { credentials: "include" });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;
    return new File([blob], `${name || "horse"}.jpg`, { type: blob.type || "image/jpeg" });
  } catch {
    return null;
  }
}
