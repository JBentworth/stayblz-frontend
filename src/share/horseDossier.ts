/**
 * Comprehensive public horse dossier.
 * GET /api/public/horses/:id/profile when FEATURE_HORSE_PROFILE is on.
 * Missing routes stay empty so the page can still assemble stored public facts.
 */
import { displayDistance } from "./horseDisplay";
import { verifiedRoseBowl } from "./verifiedPedigree";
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
export type HorseSplitRow = { label: string; starts: number; wins: number; places: number; shows: number };
export type HorseSplitGroup = { title: string; rows: HorseSplitRow[] };
export type HorsePlacingRow = { date: string; track: string; raceClass: string; finish: string };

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
  sireSire: string;
  sireDam: string;
  damDam: string;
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
  splits: HorseSplitGroup[];
  placings: HorsePlacingRow[];
  statsNote: string;
  upcoming: HorseHistoryRace[];
  races: HorseHistoryRace[];
  workouts: HorseWorkoutRow[];
  sales: HorseSaleRow[];
  photos: HorsePhoto[];
  raceImages: HorseRaceImage[];
  catalog: HorseCatalogLink | null;
  produce: HorseProduceRow[];
  videoCoverageNote: string;
  speedFigure: string;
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
  const past = pastRaces(history);
  const finished = finishedStarts(past);
  const earnings = money(career.earnings);
  const dossier: HorseDossier = {
    name: text(root.name),
    breed: text(root.breed),
    sex: text(root.sex),
    age: text(root.age),
    foalYear: text(root.foalYear),
    color: text(root.color),
    sire: text(root.sire),
    dam: text(root.dam),
    damSire: text(root.damSire),
    sireSire: text(root.sireSire),
    sireDam: text(root.sireDam),
    damDam: text(root.damDam),
    trainer: text(root.trainer),
    jockey: text(root.jockey),
    owner: text(root.owner),
    breeder: text(root.breeder),
    starts: finished.length ? String(finished.length) : career.starts ? count(career.starts) : "",
    wins: finished.length ? String(finished.filter((race) => race.finish === 1).length) : career.starts ? count(career.wins) : "",
    places: finished.length ? String(finished.filter((race) => race.finish === 2).length) : career.starts ? count(career.places) : "",
    shows: finished.length ? String(finished.filter((race) => race.finish === 3).length) : career.starts ? count(career.shows) : "",
    earnings,
    earningsPerStart: money(career.earningsPerStart),
    bestClass: text(career.bestClass),
    splits: splitGroups(finished),
    placings: placingRows(finished),
    statsNote: "",
    years: finished.length ? withStoredYearEarnings(yearRows(finished), root.years) : (Array.isArray(root.years) ? root.years : []).flatMap((row) => {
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
    upcoming: (history?.races.filter((race) => race.status === "entered") ?? []).map((race) => ({ ...race, video: null })),
    races: past,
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
    speedFigure: text(root.speedFigure),
    history,
  };
  return applyVerifiedPedigree(dossier);
}

function applyVerifiedPedigree(dossier: HorseDossier): HorseDossier {
  const race = dossier.upcoming[0] ?? dossier.races[0];
  const verified = verifiedRoseBowl({
    name: dossier.name,
    trainer: dossier.trainer || race?.trainer,
    track: race?.track,
    sex: dossier.sex,
  });
  if (!verified) return dossier;
  return {
    ...dossier,
    sire: verified.sire,
    dam: verified.dam,
    damSire: verified.damSire,
    breed: verified.breed,
    owner: dossier.owner || verified.owner,
    breeder: dossier.breeder || verified.breeder,
  };
}

function withStoredYearEarnings(rows: HorseYearStats[], stored: unknown): HorseYearStats[] {
  if (rows.some((row) => row.earnings) || !Array.isArray(stored)) return rows;
  const byYear = new Map(stored.flatMap((row) => {
    const item = rec(row);
    const year = text(item?.year);
    const earnings = money(item?.earnings);
    return year && earnings ? [[year, earnings] as const] : [];
  }));
  if (!byYear.size || rows.some((row) => !byYear.get(row.year))) return rows;
  return rows.map((row) => ({ ...row, earnings: byYear.get(row.year) || "" }));
}

function finishedStarts(races: HorseHistoryRace[]): HorseHistoryRace[] {
  return races.filter((race) => race.status !== "scratched" && race.finish != null);
}

const CONDITIONS = /^(fast|good|slow|muddy|sloppy|firm|yielding|soft|heavy|wet fast|sealed|frozen|good to firm|good to soft|yielding to soft)$/i;
const SURFACES = /^(dirt|turf|synthetic|all weather|tapeta|inner turf|awt)$/i;

function titleCase(value: string): string {
  return value.trim().toLowerCase().replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}

export function tripParts(race: Pick<HorseHistoryRace, "distance" | "surface" | "condition">) {
  let distance = race.distance.trim();
  let surface = race.surface.trim();
  let condition = race.condition.trim();
  const take = (value: string) => {
    if (!value) return;
    if (CONDITIONS.test(value)) condition = condition || value;
    else if (SURFACES.test(value)) surface = SURFACES.test(surface) ? surface : value;
  };
  if (distance.includes(",")) {
    const [head, ...rest] = distance.split(",").map((part) => part.trim()).filter(Boolean);
    distance = head || "";
    rest.forEach(take);
  }
  if (CONDITIONS.test(surface)) {
    condition = condition || surface;
    surface = "";
  } else if (surface && !SURFACES.test(surface) && !distance) {
    distance = surface;
    surface = "";
  }
  if (surface && CONDITIONS.test(surface)) surface = "";
  return {
    distance: displayDistance(distance) || distance,
    surface: surface ? titleCase(surface) : "",
    condition: condition ? titleCase(condition) : "",
  };
}

function splitGroups(races: HorseHistoryRace[]): HorseSplitGroup[] {
  const groups = {
    Surface: new Map<string, HorseSplitRow>(),
    "Track condition": new Map<string, HorseSplitRow>(),
    Distance: new Map<string, HorseSplitRow>(),
  };
  const add = (group: Map<string, HorseSplitRow>, label: string, race: HorseHistoryRace) => {
    const row = group.get(label) ?? { label, starts: 0, wins: 0, places: 0, shows: 0 };
    row.starts += 1;
    if (race.finish === 1) row.wins += 1;
    else if (race.finish === 2) row.places += 1;
    else if (race.finish === 3) row.shows += 1;
    group.set(label, row);
  };
  for (const race of races) {
    const trip = tripParts(race);
    if (trip.surface) add(groups.Surface, trip.surface, race);
    if (trip.condition) add(groups["Track condition"], trip.condition, race);
    if (trip.distance) add(groups.Distance, trip.distance, race);
  }
  return (Object.entries(groups) as [string, Map<string, HorseSplitRow>][])
    .map(([title, rows]) => ({ title, rows: [...rows.values()] }))
    .filter((group) => group.rows.length);
}

function placingRows(races: HorseHistoryRace[]): HorsePlacingRow[] {
  return races
    .filter((race) => race.finish != null && race.finish <= 3 && /stake|derby|futurity|oaks|handicap|black type/i.test(race.raceClass))
    .map((race) => ({
      date: race.date,
      track: race.track,
      raceClass: race.raceClass,
      finish: race.finish === 1 ? "Won" : race.finish === 2 ? "2nd" : "3rd",
    }));
}

function yearRows(races: HorseHistoryRace[]): HorseYearStats[] {
  const byYear = new Map<string, HorseYearStats>();
  for (const race of races) {
    if (race.finish == null || race.status === "scratched") continue;
    const year = race.date.slice(0, 4);
    const row = byYear.get(year) ?? { year, starts: 0, wins: 0, places: 0, shows: 0, earnings: "" };
    row.starts += 1;
    if (race.finish === 1) row.wins += 1;
    else if (race.finish === 2) row.places += 1;
    else if (race.finish === 3) row.shows += 1;
    byYear.set(year, row);
  }
  const earned = new Map<string, { total: number; complete: boolean }>();
  for (const race of races) {
    const year = race.date.slice(0, 4);
    const current = earned.get(year) ?? { total: 0, complete: true };
    const amount = Number(String(race.earnings).replace(/[^0-9.]/g, ""));
    if (race.earnings && Number.isFinite(amount) && amount > 0) current.total += amount;
    else current.complete = false;
    earned.set(year, current);
  }
  return [...byYear.values()]
    .map((row) => {
      const year = earned.get(row.year);
      const earnings = year?.complete && year.total > 0
        ? year.total.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
        : "";
      return { ...row, earnings };
    })
    .sort((a, b) => b.year.localeCompare(a.year));
}

/** Build the wide page from the public routes that already exist when /profile is not live yet. */
export function dossierFromPublic(input: {
  horse: HorseSharePreview;
  history: HorseHistory | null;
  claim?: { sire?: string; dam?: string; damSire?: string; sex?: string; age?: string; earnings?: string | null; starts?: number | null; savedLabel?: string } | null;
  workouts?: HorseWorkoutRow[];
}): HorseDossier {
  const races = pastRaces(input.history);
  const upcoming = (input.history?.races ?? [])
    .filter((race) => race.status === "entered")
    .map((race) => ({ ...race, video: null }));
  const starts = finishedStarts(races);
  const earnings = input.history?.careerStats?.earnings || input.claim?.earnings || input.horse.earnings || "";
  const startCount = starts.length || input.history?.careerStats?.starts || null;
  const winCount = starts.length ? starts.filter((race) => race.finish === 1).length : input.history?.careerStats?.wins ?? null;
  const claimStarts = input.claim?.starts ?? null;
  const earningsNumber = Number(String(earnings).replace(/[^0-9.]/g, ""));
  const earningsPerStart = starts.length && claimStarts == null && Number.isFinite(earningsNumber) && earningsNumber > 0
    ? earningsNumber / starts.length
    : null;
  const photos = [input.history?.photo, input.horse.photo]
    .filter((photo): photo is HorsePhoto => !!photo)
    .filter((photo, index, all) => all.findIndex((item) => item.url === photo.url) === index);
  const dossier: HorseDossier = {
    name: input.horse.name,
    breed: input.horse.breed,
    sex: input.claim?.sex || input.horse.sex,
    age: input.claim?.age || input.horse.age,
    foalYear: "",
    color: input.horse.color,
    sire: input.horse.sire || input.claim?.sire || "",
    dam: input.horse.dam || input.claim?.dam || "",
    damSire: input.claim?.damSire || "",
    sireSire: "",
    sireDam: "",
    damDam: "",
    trainer: input.horse.trainer || races[0]?.trainer || upcoming[0]?.trainer || "",
    jockey: upcoming[0]?.jockey || races[0]?.jockey || "",
    owner: "",
    breeder: "",
    starts: startCount == null ? "" : String(startCount),
    wins: winCount == null ? "" : String(winCount),
    places: starts.length ? String(starts.filter((race) => race.finish === 2).length) : "",
    shows: starts.length ? String(starts.filter((race) => race.finish === 3).length) : "",
    earnings: earningsLabel({ earnings }) || earnings,
    earningsPerStart: earningsPerStart == null ? "" : earningsPerStart.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }),
    bestClass: starts.find((race) => race.finish === 1 && /stake|derby|futurity|oaks/i.test(race.raceClass))?.raceClass || "",
    years: yearRows(starts),
    splits: splitGroups(starts),
    placings: placingRows(starts),
    statsNote: "",
    upcoming,
    races,
    workouts: input.workouts ?? [],
    sales: [],
    photos,
    raceImages: starts.flatMap((race) => (race.video ? [{ url: race.video.thumbnailUrl, title: race.video.title, credit: "Stayblz TV" }] : [])),
    catalog: null,
    produce: [],
    videoCoverageNote: input.history?.videoCoverageNote ?? "",
    speedFigure: "",
    history: input.history,
  };
  return applyVerifiedPedigree(dossier);
}
