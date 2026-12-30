/**
 * Public race-data horse profile facts already served by Stayblz.
 * Missing routes stay empty so the popup and /h/ff_… still render.
 */
import { api } from "../api";
import { formFav, type HorseDetail, type IndexCode, type RaceWhere } from "../components/stayblz-data/formfavApi";
import { factsFromFormfavHorse, factsFromRace, factsNeedRaceCard, mergeFacts, stripHorseCountrySuffix, type HorseCardFacts } from "./horseCardFacts";
import { formfavShareId } from "./horseLinks";
import { displaySex, formatSales } from "./horseDisplay";
import {
  enteredRaces,
  parseClaimCareerFromBody,
  parseHorseHistory,
  pastRaces,
  type ClaimCareerRecord,
  type HorseHistory,
} from "./horseHistory";

export type HorseProfileShare = {
  sire: string;
  dam: string;
  damSire: string;
  trainer: string;
  sex: string;
  age: string;
  color: string;
  breed: string;
};

export type HorseWorkout = {
  date: string;
  track: string;
  distance: string;
  time: string;
  note: string;
};

export type HorseClaimFacts = {
  career: ClaimCareerRecord | null;
  pedigree: string;
  sire: string;
  dam: string;
  damSire: string;
  sex: string;
  age: string;
  sales: string;
  claimingPrice: string;
  record: string;
};

export type HorsePublicProfile = {
  history: HorseHistory | null;
  /** True when the history request failed, including a 5xx. An empty history is not a failure. */
  historyFailed: boolean;
  share: HorseProfileShare | null;
  claim: HorseClaimFacts | null;
  workouts: HorseWorkout[];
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

async function quietGet(path: string, signal?: AbortSignal): Promise<unknown> {
  try {
    return await api.get<unknown>(path, { signal, background: true });
  } catch {
    return null;
  }
}

async function historyGet(path: string, signal?: AbortSignal): Promise<{ body: unknown; failed: boolean }> {
  try {
    return { body: await api.get<unknown>(path, { signal, background: true }), failed: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { body: null, failed: true };
  }
}

function parseShare(body: unknown): HorseProfileShare | null {
  const root = rec(body);
  if (!root) return null;
  const horse = rec(root.horse) ?? root;
  const name = text(horse.name);
  if (!name) return null;
  return {
    sire: text(horse.sire),
    dam: text(horse.dam),
    damSire: text(horse.damSire ?? horse.dam_sire),
    trainer: text(horse.trainer),
    sex: displaySex(text(horse.sexLabel ?? horse.sex)),
    age: text(horse.age),
    color: text(horse.color),
    breed: text(horse.breed),
  };
}

function salesLine(value: unknown): string {
  const row = rec(value);
  if (!row) return text(value);
  const note = [text(row.salesPq), text(row.catalogSales)].filter(Boolean).join(" · ");
  const price = money(row.maxSalePriceUsd);
  return formatSales([note, price].filter(Boolean).join(" · "));
}

function parseClaim(body: unknown): HorseClaimFacts | null {
  const root = rec(body);
  if (!root || root.stored !== true) return null;
  const entry = Array.isArray(root.entries) ? rec(root.entries[0]) : null;
  const career = parseClaimCareerFromBody(body);
  return {
    career,
    pedigree: text(root.pedigree),
    sire: text(root.sire),
    dam: text(root.dam),
    damSire: text(root.damSire ?? root.dam_sire),
    sex: displaySex(text(root.sexLine ?? root.sex)),
    age: typeof root.age === "number" ? `${root.age}yo` : text(root.age),
    sales: salesLine(entry?.salesHistory) || salesLine(root.salesHistory),
    claimingPrice: money(entry?.claimingPrice ?? root.claimingPrice),
    record: career?.record || text(entry?.record),
  };
}

function workoutFrom(row: unknown): HorseWorkout | null {
  const item = rec(row);
  if (!item) return null;
  const date = text(item.date ?? item.workDate ?? item.work_date ?? item.publishedAt);
  const track = text(item.track ?? item.trackName ?? item.track_name);
  const distance = text(item.distance ?? item.distanceLabel);
  const time = text(item.time ?? item.timeText ?? item.workTime);
  const note = text(item.detail ?? item.note ?? item.title);
  if (!date && !track && !distance && !time && !note) return null;
  return { date, track, distance, time, note };
}

function nameKey(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export async function loadPublicHorseWorkouts(name: string, signal?: AbortSignal): Promise<HorseWorkout[]> {
  return loadWorkouts(name, signal);
}

async function loadWorkouts(name: string, signal?: AbortSignal): Promise<HorseWorkout[]> {
  const found: HorseWorkout[] = [];
  const seen = new Set<string>();
  const add = (row: HorseWorkout | null) => {
    if (!row) return;
    const key = `${row.date}|${row.track}|${row.time}|${row.note}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push(row);
  };

  const [searchBody, tvBody] = await Promise.all([
    quietGet(`/api/public/racing/search?q=${encodeURIComponent(name)}`, signal),
    quietGet("/api/tv/workouts?limit=50", signal),
  ]);
  const search = rec(searchBody);
  const horses = Array.isArray(search?.horses) ? search.horses : [];
  const match = horses.map(rec).find((row) => row && nameKey(text(row.name)) === nameKey(name));
  const racingId = text(match?.id);
  if (racingId) {
    const horseBody = rec(await quietGet(`/api/racing/horses/${encodeURIComponent(racingId)}`, signal));
    const workouts = Array.isArray(horseBody?.workouts) ? horseBody.workouts : [];
    workouts.forEach((row) => add(workoutFrom(row)));
  }

  const tv = rec(tvBody);
  const clips = Array.isArray(tv?.workouts) ? tv.workouts : [];
  for (const clip of clips) {
    const row = rec(clip);
    if (!row) continue;
    const horseName = text(row.horseName ?? row.horse_name ?? row.name);
    if (horseName && nameKey(horseName) === nameKey(name)) add(workoutFrom(row));
  }
  return found;
}

export function horseSharePath(
  code: "gallops" | "harness",
  name: string,
  trainer?: string | null,
  extra?: { breed?: string | null; sire?: string | null; dam?: string | null; damSire?: string | null },
): string {
  return `/h/${formfavShareId({
    code,
    name,
    breed: extra?.breed || (code === "harness" ? "Harness" : ""),
    trainer: trainer ?? "",
    sire: extra?.sire ?? "",
    dam: extra?.dam ?? "",
    damSire: extra?.damSire ?? "",
  })}`;
}

function trackSlug(track: string | null | undefined, slug: string | null | undefined): string {
  const given = (slug ?? "").trim();
  if (given) return given;
  return (track ?? "").trim().toLowerCase().replace(/\s+/g, "-");
}

async function loadFormfavHorse(name: string, code: IndexCode, signal?: AbortSignal): Promise<HorseDetail | null> {
  const names = [name.trim()].filter(Boolean);
  const stripped = stripHorseCountrySuffix(name);
  if (stripped && stripped !== name.trim()) names.push(stripped);
  for (const candidate of names) {
    try {
      return await formFav.horse(candidate, code, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  return null;
}

function whereFromHorse(horse: HorseDetail | null, history: HorseHistory | null, code: IndexCode): RaceWhere | null {
  const next = horse?.nextEntry;
  const nextTrack = trackSlug(next?.track, next?.slug);
  if (next && nextTrack && next.raceNumber != null) {
    return { date: next.date, code, tz: next.timezone, track: nextTrack, race: next.raceNumber, country: next.country };
  }
  const start = horse?.history.find((row) => row.raceNumber != null && (row.status !== "final" || !row.position));
  const startTrack = trackSlug(start?.track, start?.slug);
  if (start && startTrack && start.raceNumber != null) {
    return { date: start.date, code, tz: start.timezone, track: startTrack, race: start.raceNumber, country: start.country };
  }
  const entered = enteredRaces(history)[0];
  if (entered?.track && entered.raceNumber != null && entered.date) {
    return {
      date: entered.date,
      code,
      tz: "America/Los_Angeles",
      track: entered.track.toLowerCase().replace(/\s+/g, "-"),
      race: entered.raceNumber,
      country: "us",
    };
  }
  const past = pastRaces(history)[0];
  if (past?.track && past.raceNumber != null && past.date) {
    return {
      date: past.date,
      code,
      tz: "America/Los_Angeles",
      track: past.track.toLowerCase().replace(/\s+/g, "-"),
      race: past.raceNumber,
      country: "us",
    };
  }
  const last = horse?.lastStart;
  if (last?.slug && last.raceNumber != null && last.date) {
    return {
      date: last.date,
      code,
      tz: last.timezone || "America/Los_Angeles",
      track: last.slug,
      race: last.raceNumber,
      country: last.country || "us",
    };
  }
  return null;
}

export async function loadRaceCardFacts(
  code: IndexCode,
  name: string,
  horse: HorseDetail | null,
  history: HorseHistory | null,
  card: HorseCardFacts | null | undefined,
  signal?: AbortSignal,
): Promise<HorseCardFacts | null> {
  if (!factsNeedRaceCard(card) && card?.post) return card ?? null;
  let detail = horse;
  let facts = card ?? null;
  let where =
    card?.slug && card.raceDate && card.raceNumber != null
      ? {
          date: card.raceDate,
          code,
          tz: card.timezone || "America/Los_Angeles",
          track: card.slug,
          race: card.raceNumber,
          country: card.country || "us",
        }
      : whereFromHorse(detail, history, code);
  // History can settle as HTTP 200 with no upcoming entry. Still ask FormFav for nextEntry.
  if (!where) {
    try {
      detail = detail ?? (await loadFormfavHorse(name, code, signal));
      facts = mergeFacts(facts, factsFromFormfavHorse(detail));
      where = whereFromHorse(detail, history, code);
      if (!where && facts.slug && facts.raceDate && facts.raceNumber != null) {
        where = {
          date: facts.raceDate,
          code,
          tz: facts.timezone || "America/Los_Angeles",
          track: facts.slug,
          race: facts.raceNumber,
          country: facts.country || "us",
        };
      }
    } catch (error) {
      if (signal?.aborted) throw error;
      where = null;
    }
  }
  if (!where) return facts;
  try {
    const race = await formFav.race(where, signal);
    return mergeFacts(facts, factsFromRace(race, name, where));
  } catch (error) {
    if (signal?.aborted) throw error;
    return facts;
  }
}

export async function loadHorsePublicProfile(
  code: "gallops" | "harness",
  name: string,
  trainer: string | null | undefined,
  signal?: AbortSignal,
): Promise<HorsePublicProfile> {
  const params = new URLSearchParams({ code, name });
  const shareId = formfavShareId({
    code,
    name,
    breed: code === "harness" ? "Harness" : "",
    trainer: trainer ?? "",
  });
  const [historyResult, shareBody, claimBody, workouts] = await Promise.all([
    historyGet(`/api/public/racing-horses/history?${params.toString()}`, signal),
    quietGet(`/api/public/racing-horses/share?${params.toString()}`, signal),
    quietGet(`/api/public/horses/${encodeURIComponent(shareId)}/claim-value`, signal),
    loadWorkouts(name, signal),
  ]);
  return {
    history: parseHorseHistory(historyResult.body),
    historyFailed: historyResult.failed,
    share: parseShare(shareBody),
    claim: parseClaim(claimBody),
    workouts,
  };
}
