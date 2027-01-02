/**
 * View model for the signed-in community-style horse profile.
 * Figures come only from stored career, claim, share, or race rows. Missing values stay unknown.
 */
import { fmtDay } from "../../appTime";
import { displayBreed } from "../../displayBreed";
import { breedLabels, money as racingMoney, ordinal, raceTypeLabels, surfaceLabels } from "../racing/format";
import type { HistoryStart, Horse, Start, Stats, Workout } from "../racing/types";
import { displayDistance, horseSexLabel, resolveBreed } from "../../share/horseDisplay";
import { racingAgeText, racingAgeYears } from "../../share/racingAge";
import { friendlySourceList } from "../../share/sourceLabel";
import type { HorseCardFacts } from "../../share/horseCardFacts";
import { formatPostTime } from "../../share/postTime";
import {
  currentTrainerName,
  displaySurfaceName,
  enteredRaces,
  openUpcoming,
  pastRaces,
  raceTypeLabel,
  resolveStoredCareerRecord,
  type ClaimCareerRecord,
  type HorseHistory,
  type HorseHistoryRace,
} from "../../share/horseHistory";
import type { HorseSharePreview } from "../../share/horseLinks";
import type { HorseWorkout } from "../../share/horseProfile";
import { displayTrackSlug } from "../../trackSlug";

export type CommunityHorseFact = { label: string; value: string };

export type CommunityHorseRaceRow = {
  id: string;
  date: string;
  dateLabel: string;
  raceName: string;
  raceMeta: string;
  track: string;
  distance: string;
  surface: string;
  finish: number | null;
  finishLabel: string;
  scratched: boolean;
  earnings: string;
  chartHref: string;
  videoHref: string;
  videoLabel: string;
};

export type CommunityHorseWorkoutRow = {
  id: string;
  dateLabel: string;
  track: string;
  distance: string;
  time: string;
  note: string;
};

export type CommunityHorseView = {
  name: string;
  badge: string;
  subtitle: string;
  sire: string;
  dam: string;
  damSire: string;
  photoUrl: string | null;
  photos: { url: string; label: string }[];
  starts: number | null;
  wins: number | null;
  places: number | null;
  shows: number | null;
  record: string;
  winRate: string;
  earnings: string;
  peakFigure: number | null;
  inTheMoney: number | null;
  facts: CommunityHorseFact[];
  about: string;
  upcoming: CommunityHorseFact[];
  raceContext: string;
  races: CommunityHorseRaceRow[];
  lastRaceLabel: string;
  workouts: CommunityHorseWorkoutRow[];
  sourceLabel: string;
  sourceName: string;
};

const moneyUsd = (value: string | null | undefined) => (value ?? "").trim();

function knownNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function surfaceLabel(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/\s+/g, "_") as keyof typeof surfaceLabels;
  return surfaceLabels[key] || displaySurfaceName(raw);
}

function dayLabel(value: string): string {
  const day = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? fmtDay(day, { month: "short", day: "numeric", year: "2-digit" }) : value;
}

function finishLabel(finish: number | null, scratched: boolean): string {
  if (scratched) return "SCR";
  if (finish == null) return "—";
  return ordinal(finish);
}

function recordLabel(wins: number | null, places: number | null, shows: number | null): string {
  if (wins == null || places == null || shows == null) return "—";
  return `${wins}-${places}-${shows}`;
}

/** Peak figure from the stored profile career, then the career year row. One field for About and Race data. */
export function peakFigureFromHistory(history: HorseHistory | null): number | null {
  const stored = history?.profile?.career?.bestFigure;
  if (stored != null) return stored;
  const careerYear = history?.profile?.yearStats.find((row) => row.year === "career")?.bestFigure;
  return careerYear ?? null;
}

function shareWindow(history: HorseHistory | null, horse: HorseSharePreview): HorseSharePreview["statsWindow"] {
  return history?.statsWindow ?? horse.statsWindow;
}

/** Career starts only when a stored record, counted finishes, or a positive share figure is on file. Window `none` zeros are unknown. */
function verifiedStarts(
  claim: ClaimCareerRecord | null,
  careerStarts: number | null,
  countedStarts: number | null,
  horse: HorseSharePreview,
  history: HorseHistory | null,
): number | null {
  const claimStarts = knownNumber(claim?.starts);
  if (claimStarts != null) return claimStarts;
  if (careerStarts != null) return careerStarts;
  if (countedStarts != null) return countedStarts;
  const shareStarts = knownNumber(horse.starts);
  if (shareStarts != null && shareStarts > 0) return shareStarts;
  if (shareStarts === 0 && shareWindow(history, horse) === "career") return 0;
  return null;
}

function verifiedWins(
  starts: number | null,
  claim: ClaimCareerRecord | null,
  careerWins: number | null,
  countedWins: number | null,
  horseWins: number | null,
): number | null {
  const claimWins = knownNumber(claim?.wins);
  if (claimWins != null) return claimWins;
  if (careerWins != null) return careerWins;
  if (countedWins != null) return countedWins;
  if (starts == null) return null;
  return knownNumber(horseWins);
}

function winRateLabel(starts: number | null, wins: number | null): string {
  if (starts == null || starts <= 0 || wins == null) return "—";
  return `${Math.round((wins / starts) * 100)}%`;
}

function inTheMoneyPct(starts: number | null, wins: number | null, places: number | null, shows: number | null): number | null {
  if (starts == null || starts <= 0 || wins == null || places == null || shows == null) return null;
  return Math.round(((wins + places + shows) / starts) * 100);
}

function factsFrom(pairs: Array<[string, string]>): CommunityHorseFact[] {
  return pairs.filter(([, value]) => value.trim()).map(([label, value]) => ({ label, value: value.trim() }));
}

function countFinishes(races: { finish: number | null; scratched?: boolean }[]) {
  const ran = races.filter((race) => !race.scratched && race.finish != null);
  if (!ran.length) return null;
  return {
    starts: ran.length,
    wins: ran.filter((race) => race.finish === 1).length,
    places: ran.filter((race) => race.finish === 2).length,
    shows: ran.filter((race) => race.finish === 3).length,
  };
}

function historyRaceRow(race: HorseHistoryRace): CommunityHorseRaceRow {
  const type = raceTypeLabel(race);
  const raceName = race.raceClass || type || "Class not on file";
  const meta = [race.raceNumber != null ? `Race ${race.raceNumber}` : "", type && type !== raceName ? type : ""].filter(Boolean).join(" · ");
  return {
    id: race.id,
    date: race.date,
    dateLabel: race.date ? dayLabel(race.date) : "—",
    raceName,
    raceMeta: meta || (race.raceNumber != null ? `Race ${race.raceNumber}` : "Race"),
    track: displayTrackSlug(race.track) || "—",
    distance: displayDistance(race.distance) || "—",
    surface: surfaceLabel(race.surface) || "—",
    finish: race.finish,
    finishLabel: finishLabel(race.finish, race.status === "scratched"),
    scratched: race.status === "scratched",
    earnings: race.earnings || "—",
    chartHref: race.chartUrl || "",
    videoHref: race.video?.embedUrl || race.replayUrl || "",
    videoLabel: race.video?.label || (race.video ? "Video" : race.replayUrl ? "Video" : ""),
  };
}

function upcomingFacts(input: {
  date?: string;
  track?: string;
  raceNumber?: number | null;
  raceClass?: string;
  distance?: string;
  surface?: string;
  purse?: string;
  claimingPrice?: string;
  fieldSize?: number | null;
  post?: string;
  timeZone?: string;
  jockey?: string;
  weight?: string;
  odds?: string;
  morningLine?: string;
}): CommunityHorseFact[] {
  return factsFrom([
    ["Date", input.date ? dayLabel(input.date) : ""],
    ["Track", input.track ?? ""],
    ["Race", input.raceNumber != null ? `Race ${input.raceNumber}` : ""],
    ["Class", input.raceClass ?? ""],
    ["Distance", displayDistance(input.distance) || ""],
    ["Surface", surfaceLabel(input.surface ?? "")],
    ["Purse", input.purse ?? ""],
    ["Claiming price", input.claimingPrice ?? ""],
    ["Field", input.fieldSize != null ? String(input.fieldSize) : ""],
    ["Post time", formatPostTime(input.post, { track: input.track, timeZone: input.timeZone })],
    ["Jockey", input.jockey ?? ""],
    ["Weight", input.weight ?? ""],
    ["Odds", input.odds ?? ""],
    ["Morning line", input.morningLine ?? ""],
  ]).filter((row, index, list) => list.findIndex((item) => item.label === row.label) === index);
}

export function viewFromPublicHorse(input: {
  horse: HorseSharePreview;
  history: HorseHistory | null;
  claim: ClaimCareerRecord | null;
  claimPedigree: { sire: string; dam: string; damSire: string };
  claimSex: string;
  card: HorseCardFacts | null;
  workouts: HorseWorkout[];
}): CommunityHorseView {
  const { horse, history, claim, claimPedigree, claimSex, card, workouts } = input;
  const past = pastRaces(history);
  const counted = countFinishes(past.map((race) => ({ finish: race.finish, scratched: race.status === "scratched" })));
  const stored = resolveStoredCareerRecord(horse, history, claim, { preferLoadedHistory: true });
  const career = history?.careerStats ?? horse.careerStats;
  const starts = stored.starts ?? verifiedStarts(claim, knownNumber(career?.starts), counted?.starts ?? null, horse, history);
  // Keep wins/places/shows on the same source as starts. A short log must not paint 0-0-0 beside a fuller start count.
  const logMatches = stored.starts != null && counted?.starts === stored.starts;
  const wins =
    stored.starts != null
      ? stored.wins ?? (logMatches ? counted?.wins ?? null : null)
      : stored.wins ?? verifiedWins(starts, claim, knownNumber(career?.wins), counted?.wins ?? null, horse.wins);
  const places =
    stored.starts != null
      ? stored.places ?? (logMatches ? counted?.places ?? null : null)
      : stored.places ?? knownNumber(claim?.places) ?? counted?.places ?? null;
  const shows =
    stored.starts != null
      ? stored.shows ?? (logMatches ? counted?.shows ?? null : null)
      : stored.shows ?? knownNumber(claim?.shows) ?? counted?.shows ?? null;
  const earnings = moneyUsd(stored.earnings) || moneyUsd(claim?.earnings) || moneyUsd(career?.earnings) || moneyUsd(horse.earnings);
  const peakFigure = peakFigureFromHistory(history);
  const sire = horse.sire || history?.sire || claimPedigree.sire || card?.sire || "";
  const dam = horse.dam || history?.dam || claimPedigree.dam || card?.dam || "";
  const damSire = history?.damSire || horse.damSire || claimPedigree.damSire || card?.damSire || "";
  const entered = enteredRaces(history)[0];
  const upcoming = openUpcoming(history);
  const race = entered ?? past[0];
  const breed = resolveBreed({
    code: horse.code,
    storedBreed: horse.breed,
    distance: card?.distance || race?.distance,
    raceClass: card?.raceClass || race?.raceClass,
    track: card?.track || race?.track,
    sire,
  }) || displayBreed(horse.breed);
  const sex = horseSexLabel(horse.sex) || horseSexLabel(history?.sex) || horseSexLabel(claimSex) || horseSexLabel(card?.sex);
  const age = racingAgeText(history?.profile?.foaled || history?.foaled, horse.age || card?.age || "");
  const photo = history?.photo ?? horse.photo ?? (horse.photoUrl ? { url: horse.photoUrl, credit: "", sourceUrl: "", verifiedMatch: true } : null);
  const photos = photo?.url ? [{ url: photo.url, label: horse.name }] : [];
  const last = past[0];
  const upcomingRows = upcomingFacts({
    date: upcoming?.date || entered?.date || card?.raceDate || "",
    track: upcoming?.track || entered?.track || card?.track || "",
    raceNumber: upcoming?.raceNumber ?? entered?.raceNumber ?? card?.raceNumber ?? null,
    raceClass: upcoming?.raceClass || entered?.raceClass || card?.raceClass || "",
    distance: upcoming?.distance || entered?.distance || card?.distance || "",
    surface: upcoming?.surface || entered?.surface || card?.surface || "",
    purse: upcoming?.purse || entered?.purse || card?.purse || "",
    claimingPrice: upcoming?.claimingPrice || entered?.claimingPrice || card?.claimingPrice || "",
    fieldSize: upcoming?.fieldSize ?? entered?.field ?? card?.fieldSize ?? null,
    post: upcoming?.post || card?.post || "",
    timeZone: card?.timezone || "",
    jockey: upcoming?.jockey || entered?.jockey || card?.jockey || "",
    weight: upcoming?.weight || "",
    odds: upcoming?.odds || entered?.odds || "",
    morningLine: upcoming?.morningLine || card?.morningLine || "",
  });
  const contextBits = [
    starts != null ? `${starts} start${starts === 1 ? "" : "s"} on the public racing record` : "",
    last?.date ? `Last raced ${fmtDay(last.date.slice(0, 10))}` : "",
    history?.sources?.length ? `Sources: ${friendlySourceList(history.sources)}` : horse.raceData ? "Public race data" : "",
  ].filter(Boolean);
  return {
    name: horse.name,
    badge: horse.raceData ? "Race data" : "Horse",
    subtitle: [breed, age, sex].filter(Boolean).join(" · "),
    sire,
    dam,
    damSire,
    photoUrl: photos[0]?.url ?? null,
    photos,
    starts,
    wins,
    places,
    shows,
    record: recordLabel(wins, places, shows),
    winRate: winRateLabel(starts, wins),
    earnings: earnings || "—",
    peakFigure,
    inTheMoney: inTheMoneyPct(starts, wins, places, shows),
    facts: factsFrom([
      ["Breed", breed],
      ["Sex", sex],
      ["Age / foaled", age],
      ["Color", horse.color],
      ["Sire", sire],
      ["Dam", dam],
      ["Dam Sire", damSire],
      ["Trainer", currentTrainerName(horse.trainer, history) || card?.trainer || upcoming?.trainer || ""],
    ]),
    about: horse.description.trim(),
    upcoming: upcomingRows,
    raceContext: contextBits.join(". "),
    races: past.map(historyRaceRow),
    lastRaceLabel: last?.date ? `Last raced ${fmtDay(last.date.slice(0, 10))}` : "",
    workouts: workouts.map((work, index) => ({
      id: `${work.date}-${work.track}-${index}`,
      dateLabel: work.date ? dayLabel(work.date) : "—",
      track: work.track || "—",
      distance: work.distance || "—",
      time: work.time || "—",
      note: work.note,
    })),
    sourceLabel: "Listed from",
    sourceName: horse.raceData ? "Public race data" : "Stayblz",
  };
}

function startRaceRow(start: Start): CommunityHorseRaceRow {
  const type = raceTypeLabels[start.type] || start.type;
  const raceName = start.raceName || type || `Race ${start.race}`;
  return {
    id: start.runnerId,
    date: start.date,
    dateLabel: start.date ? dayLabel(start.date) : "—",
    raceName,
    raceMeta: [`Race ${start.race}`, type && type !== raceName ? type : ""].filter(Boolean).join(" · "),
    track: displayTrackSlug(start.track || start.trackCode || "") || "—",
    distance: start.distance || "—",
    surface: surfaceLabels[start.surface] || "—",
    finish: start.finish,
    finishLabel: finishLabel(start.finish, start.scratched),
    scratched: start.scratched,
    earnings: start.earnings != null ? racingMoney(start.earnings, start.currency) : "—",
    chartHref: start.raceId ? `/racing/races/${start.raceId}` : "",
    videoHref: "",
    videoLabel: "",
  };
}

function historyStartRow(row: HistoryStart, index: number): CommunityHorseRaceRow {
  return {
    id: `${row.date}-${row.trackCode}-${index}`,
    date: row.date,
    dateLabel: row.date ? dayLabel(row.date) : "—",
    raceName: row.name || row.type || (row.race != null ? `Race ${row.race}` : "Race"),
    raceMeta: [row.race != null ? `Race ${row.race}` : "", row.type].filter(Boolean).join(" · ") || "Race",
    track: displayTrackSlug(row.track || row.trackCode || "") || "—",
    distance: row.distance || "—",
    surface: row.surface ? surfaceLabel(row.surface) : "—",
    finish: row.finish,
    finishLabel: finishLabel(row.finish, false),
    scratched: false,
    earnings: "—",
    chartHref: "",
    videoHref: "",
    videoLabel: "",
  };
}

export function viewFromRacingHorse(input: {
  horse: Horse;
  stats: Stats | null;
  starts: Start[];
  history: HistoryStart[];
  workouts: Workout[];
}): CommunityHorseView {
  const { horse, stats, starts, history, workouts } = input;
  const finished = starts.filter((start) => start.status === "official" && !start.scratched);
  const upcoming = starts.find((start) => start.status === "scheduled" && !start.scratched) ?? null;
  const counted = countFinishes(finished.map((start) => ({ finish: start.finish, scratched: start.scratched })));
  const startCount = knownNumber(stats?.starts) ?? counted?.starts ?? (history.length || null);
  const wins = knownNumber(stats?.wins) ?? counted?.wins ?? (history.length ? history.filter((row) => row.finish === 1).length : null);
  const places = knownNumber(stats?.places) ?? counted?.places ?? null;
  const shows = knownNumber(stats?.shows) ?? counted?.shows ?? null;
  const earnings =
    stats && stats.earnings != null && stats.currency !== undefined
      ? racingMoney(stats.earnings, stats.currency ?? "USD")
      : stats && stats.earnings != null
        ? racingMoney(stats.earnings, "USD")
        : "—";
  const breed = breedLabels[horse.breed] || displayBreed(horse.breed);
  const sex = horseSexLabel(horse.sex) || horse.sex;
  const ageYears = horse.foaled ? racingAgeYears(horse.foaled) : null;
  const age = horse.foaled && ageYears != null ? `${ageYears === 1 ? "1 yr" : `${ageYears} yrs`} (foaled ${horse.foaled})` : "";
  const name = horse.country ? `${horse.name} (${horse.country})` : horse.name;
  const pastRows = [
    ...finished.map(startRaceRow),
    ...history.map(historyStartRow),
  ];
  const last = pastRows[0];
  const trainer = finished[0]?.trainer?.name || starts[0]?.trainer?.name || "";
  return {
    name,
    badge: "Racing",
    subtitle: [breed, age, sex].filter(Boolean).join(" · "),
    sire: horse.sire || "",
    dam: horse.dam || "",
    damSire: horse.damSire || "",
    photoUrl: null,
    photos: [],
    starts: startCount,
    wins,
    places,
    shows,
    record: recordLabel(wins, places, shows),
    winRate: winRateLabel(startCount, wins),
    earnings: earnings || "—",
    peakFigure: null,
    inTheMoney: inTheMoneyPct(startCount, wins, places, shows),
    facts: factsFrom([
      ["Breed", breed],
      ["Sex", sex],
      ["Age / foaled", age],
      ["Color", horse.color],
      ["Sire", horse.sire],
      ["Dam", horse.dam],
      ["Dam Sire", horse.damSire],
      ["Trainer", trainer],
    ]),
    about: "",
    upcoming: upcoming
      ? upcomingFacts({
          date: upcoming.date,
          track: upcoming.track,
          raceNumber: upcoming.race,
          raceClass: upcoming.raceName || raceTypeLabels[upcoming.type] || upcoming.type,
          distance: upcoming.distance,
          surface: upcoming.surface,
          fieldSize: upcoming.field,
          post: upcoming.program,
          jockey: upcoming.jockey?.name ?? "",
          odds: upcoming.odds != null ? String(upcoming.odds) : "",
        })
      : [],
    raceContext: [
      startCount != null ? `${startCount} start${startCount === 1 ? "" : "s"} on the public racing record` : "",
      last?.date ? `Last raced ${fmtDay(last.date.slice(0, 10))}` : "",
    ]
      .filter(Boolean)
      .join(". "),
    races: pastRows,
    lastRaceLabel: last?.date ? `Last raced ${fmtDay(last.date.slice(0, 10))}` : "",
    workouts: workouts.map((work) => ({
      id: work.id,
      dateLabel: work.date ? dayLabel(work.date) : "—",
      track: work.track.name || work.track.code,
      distance: work.distance || "—",
      time: work.time || "—",
      note: work.note,
    })),
    sourceLabel: "Listed from",
    sourceName: "Published racing",
  };
}
