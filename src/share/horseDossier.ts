/**
 * Comprehensive public horse dossier.
 * GET /api/public/horses/:id/profile when FEATURE_HORSE_PROFILE is on.
 * Missing routes stay empty so the page can still assemble stored public facts.
 */
import { earningsLabel, parseHorseHistory, parseHorsePhoto, pastRaces, type HorseHistory, type HorseHistoryRace, type HorsePhoto } from "./horseHistory";
import type { HorseSharePreview } from "./horseLinks";

export type HorseYearStats = {
  year: string;
  starts: number;
  wins: number;
  places: number;
  shows: number;
  earnings: string;
};

export type HorseWorkoutRow = { date: string; track: string; distance: string; time: string; note: string };
export type HorseSaleRow = { sale: string; date: string; hip: string; status: string; price: string; buyer: string; consignor: string };
export type HorseCatalogLink = { href: string; title: string; sale: string; hip: string };
export type HorseProduceRow = { name: string; year: string; href: string };
export type HorseRaceImage = { url: string; title: string; credit: string };

export type HorseDossier = {
  name: string;
  breed: string;
  sex: string;
  age: string;
  foalYear: string;
  color: string;
  sire: string;
  dam: string;
  damSire: string;
  trainer: string;
  jockey: string;
  owner: string;
  breeder: string;
  starts: string;
  wins: string;
  places: string;
  shows: string;
  earnings: string;
  earningsPerStart: string;
  bestClass: string;
  years: HorseYearStats[];
  upcoming: HorseHistoryRace[];
  races: HorseHistoryRace[];
  workouts: HorseWorkoutRow[];
  sales: HorseSaleRow[];
  photos: HorsePhoto[];
  raceImages: HorseRaceImage[];
  catalog: HorseCatalogLink | null;
  produce: HorseProduceRow[];
  videoCoverageNote: string;
  history: HorseHistory | null;
};

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function money(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  return text(value);
}

function count(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return value.toLocaleString("en-US");
  return text(value);
}

export function parseHorseDossier(body: unknown): HorseDossier | null {
  const root = rec(body);
  if (!root || !text(root.name)) return null;
  const career = rec(root.career) ?? {};
  const history = parseHorseHistory({
    races: [...(Array.isArray(root.upcoming) ? root.upcoming : []), ...(Array.isArray(root.races) ? root.races : [])],
    careerStats: career,
    photo: Array.isArray(root.photos) ? root.photos[0] : root.photo,
    videoCoverageNote: root.videoCoverageNote,
  });
  return {
    name: text(root.name),
    breed: text(root.breed),
    sex: text(root.sex),
    age: text(root.age),
    foalYear: text(root.foalYear),
    color: text(root.color),
    sire: text(root.sire),
    dam: text(root.dam),
    damSire: text(root.damSire),
    trainer: text(root.trainer),
    jockey: text(root.jockey),
    owner: text(root.owner),
    breeder: text(root.breeder),
    starts: count(career.starts),
    wins: count(career.wins),
    places: count(career.places),
    shows: count(career.shows),
    earnings: money(career.earnings),
    earningsPerStart: money(career.earningsPerStart),
    bestClass: text(career.bestClass),
    years: (Array.isArray(root.years) ? root.years : []).flatMap((row) => {
      const item = rec(row);
      if (!item || !text(item.year)) return [];
      return [{
        year: text(item.year),
        starts: Number(item.starts) || 0,
        wins: Number(item.wins) || 0,
        places: Number(item.places) || 0,
        shows: Number(item.shows) || 0,
        earnings: money(item.earnings),
      }];
    }),
    upcoming: history?.races.filter((race) => race.status === "entered" || race.status === "scratched") ?? [],
    races: history?.races.filter((race) => race.status !== "entered") ?? [],
    workouts: (Array.isArray(root.workouts) ? root.workouts : []).flatMap((row) => {
      const item = rec(row);
      if (!item) return [];
      const workout = { date: text(item.date), track: text(item.track), distance: text(item.distance), time: text(item.time), note: text(item.note) };
      return workout.date || workout.track ? [workout] : [];
    }),
    sales: (Array.isArray(root.sales) ? root.sales : []).flatMap((row) => {
      const item = rec(row);
      if (!item) return [];
      return [{
        sale: text(item.sale),
        date: text(item.date),
        hip: text(item.hip),
        status: text(item.status),
        price: money(item.price),
        buyer: text(item.buyer),
        consignor: text(item.consignor),
      }];
    }),
    photos: (Array.isArray(root.photos) ? root.photos : []).map(parseHorsePhoto).filter((photo): photo is HorsePhoto => !!photo),
    raceImages: (Array.isArray(root.raceImages) ? root.raceImages : []).flatMap((row) => {
      const item = rec(row);
      const url = text(item?.url);
      return url ? [{ url, title: text(item?.title), credit: text(item?.credit) }] : [];
    }),
    catalog: rec(root.catalog)?.href
      ? { href: text(rec(root.catalog)?.href), title: text(rec(root.catalog)?.title) || "Pedigree catalog page", sale: text(rec(root.catalog)?.sale), hip: text(rec(root.catalog)?.hip) }
      : null,
    produce: (Array.isArray(root.produce) ? root.produce : []).flatMap((row) => {
      const item = rec(row);
      const name = text(item?.name);
      const href = text(item?.href);
      return name && href.startsWith("/") ? [{ name, year: text(item?.year), href }] : [];
    }),
    videoCoverageNote: text(root.videoCoverageNote),
    history,
  };
}

function yearRows(races: HorseHistoryRace[]): HorseYearStats[] {
  const byYear = new Map<string, HorseYearStats>();
  for (const race of races) {
    if (race.finish == null) continue;
    const year = race.date.slice(0, 4);
    const row = byYear.get(year) ?? { year, starts: 0, wins: 0, places: 0, shows: 0, earnings: "" };
    row.starts += 1;
    if (race.finish === 1) row.wins += 1;
    else if (race.finish === 2) row.places += 1;
    else if (race.finish === 3) row.shows += 1;
    byYear.set(year, row);
  }
  return [...byYear.values()].sort((a, b) => b.year.localeCompare(a.year));
}

/** Build the wide page from the public routes that already exist when /profile is not live yet. */
export function dossierFromPublic(input: {
  horse: HorseSharePreview;
  history: HorseHistory | null;
  claim?: { sire?: string; dam?: string; damSire?: string; sex?: string; age?: string; earnings?: string | null } | null;
  workouts?: HorseWorkoutRow[];
}): HorseDossier {
  const races = pastRaces(input.history);
  const upcoming = (input.history?.races ?? []).filter((race) => race.status === "entered" || race.status === "scratched");
  const starts = races.filter((race) => race.finish != null);
  const earnings = input.history?.careerStats?.earnings || input.claim?.earnings || input.horse.earnings || "";
  const startCount = starts.length || input.history?.careerStats?.starts || input.horse.starts;
  const winCount = starts.length ? starts.filter((race) => race.finish === 1).length : input.history?.careerStats?.wins ?? input.horse.wins;
  const photos = [input.history?.photo, input.horse.photo].filter((photo): photo is HorsePhoto => !!photo);
  return {
    name: input.horse.name,
    breed: input.horse.breed,
    sex: input.claim?.sex || input.horse.sex,
    age: input.claim?.age || input.horse.age,
    foalYear: "",
    color: input.horse.color,
    sire: input.horse.sire || input.claim?.sire || "",
    dam: input.horse.dam || input.claim?.dam || "",
    damSire: input.claim?.damSire || "",
    trainer: input.horse.trainer || races[0]?.trainer || upcoming[0]?.trainer || "",
    jockey: upcoming[0]?.jockey || races[0]?.jockey || "",
    owner: "",
    breeder: "",
    starts: startCount == null ? "" : String(startCount),
    wins: winCount == null ? "" : String(winCount),
    places: starts.length ? String(starts.filter((race) => race.finish === 2).length) : "",
    shows: starts.length ? String(starts.filter((race) => race.finish === 3).length) : "",
    earnings: earningsLabel({ earnings }) || earnings,
    earningsPerStart: "",
    bestClass: starts.find((race) => race.finish === 1 && /stake|derby|futurity|oaks/i.test(race.raceClass))?.raceClass || "",
    years: yearRows(starts),
    upcoming,
    races,
    workouts: input.workouts ?? [],
    sales: [],
    photos,
    raceImages: starts.flatMap((race) => (race.video ? [{ url: race.video.thumbnailUrl, title: race.video.title, credit: "Stayblz TV" }] : [])),
    catalog: null,
    produce: [],
    videoCoverageNote: input.history?.videoCoverageNote ?? "",
    history: input.history,
  };
}
