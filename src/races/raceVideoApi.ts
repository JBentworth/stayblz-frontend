/**
 * Official race replay reads from backend PR #638.
 * Playback stays on the YouTube nocookie embed. Stayblz stores only a video id
 * plus optional start and end seconds.
 */
import { api, ApiError } from "../api";
import { parseRaceHorseShareId } from "../share/horseShareId";

export type RaceCode = "gallops" | "harness";

export type RaceVideoSegment = {
  type: string;
  startSec: number | null;
  endSec: number | null;
};

export type RaceVideo = {
  videoId: string;
  startSec: number | null;
  endSec: number | null;
  paradeStartSec: number | null;
  paradeEndSec: number | null;
  segments: RaceVideoSegment[];
  sourceType: string;
  confidence: number | null;
  title: string;
};

export type PastRaceRow = {
  date: string;
  track: string;
  raceNumber: number | null;
  race: string;
  finish: number | null;
  fieldSize: number | null;
  jockey: string;
  trainer: string;
  purse: number | null;
  raceId: string;
  video: RaceVideo | null;
  /** Present only if the backend later says whether a watch-detail record exists. */
  hasDetail: boolean | null;
};

export type PastRacesPage = {
  horse: { code: RaceCode | ""; name: string; horseKey: string; profilePath: string };
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  races: PastRaceRow[];
};

export type RaceRunner = {
  postPosition: number | null;
  program: string;
  horseName: string;
  horseId: string;
  horseKey: string;
  profilePath: string;
  jockey: string;
  trainer: string;
  morningLine: string | null;
  scratched: boolean;
  finish: number | null;
};

export type RaceWatch = {
  raceId: string;
  code: RaceCode | "";
  track: string;
  date: string;
  raceNumber: number | null;
  postTime: string;
  raceType: string;
  raceName: string;
  distance: string;
  surface: string;
  purse: number | null;
  fieldSize: number | null;
  video: RaceVideo | null;
  runners: RaceRunner[];
  /** True when the watch page is built from a past-races row because detail was missing. */
  partial: boolean;
  horseFinish: number | null;
};

export type RaceWatchSeed = {
  raceId: string;
  track?: string;
  date?: string;
  raceNumber?: number | null;
  race?: string;
  finish?: number | null;
  fieldSize?: number | null;
  purse?: number | null;
  video?: RaceVideo | null;
  horseName?: string;
  code?: RaceCode | "";
  hasDetail?: boolean | null;
};

export type PastRaceSearchHorse = {
  name: string;
  code: RaceCode | "";
  horseKey: string;
  lastDate: string;
  starts: number | null;
  wins: number | null;
  profilePath: string;
};

export type PastRaceSearchResult = {
  date: string;
  track: string;
  raceNumber: number | null;
  race: string;
  code: RaceCode | "";
  horseName: string;
  horseKey: string;
  finish: number | null;
  fieldSize: number | null;
  purse: number | null;
  raceId: string;
  video: RaceVideo | null;
};

export type PastRaceSearchPage = {
  query: string;
  track: string;
  date: string;
  race: number | null;
  limit: number;
  offset: number;
  total: number;
  hasMore: boolean;
  horses: PastRaceSearchHorse[];
  results: PastRaceSearchResult[];
};

const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/;
const RACE_ID = /^(gallops|harness):\d{4}-\d{2}-\d{2}:[a-z0-9-]+:\d{1,2}$/;

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function int(value: unknown): number | null {
  const n = num(value);
  return n == null ? null : Math.trunc(n);
}

function codeOf(value: unknown): RaceCode | "" {
  const raw = text(value).toLowerCase();
  return raw === "harness" ? "harness" : raw === "gallops" ? "gallops" : "";
}

export function codeFromBreed(breed: string | null | undefined): RaceCode | "" {
  const raw = (breed ?? "").trim().toLowerCase();
  if (!raw) return "";
  if (/(standardbred|harness)/.test(raw)) return "harness";
  if (/(thoroughbred|tb|quarter|gallop)/.test(raw)) return "gallops";
  return "";
}

export function raceWatchPath(raceId: string): string {
  const id = raceId.trim();
  return id ? `/races/${encodeURIComponent(id)}` : "";
}

export function parseRaceIdParts(raw: string): { code: RaceCode; date: string; trackKey: string; raceNumber: number } | null {
  const id = decodeRaceId(raw);
  const match = /^(gallops|harness):(\d{4}-\d{2}-\d{2}):([a-z0-9-]+):(\d{1,2})$/.exec(id);
  if (!match) return null;
  return {
    code: match[1] === "harness" ? "harness" : "gallops",
    date: match[2],
    trackKey: match[3],
    raceNumber: Number(match[4]),
  };
}

export function trackNameFromKey(trackKey: string): string {
  return trackKey
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** A watch page can render from a detail record, a stored video, or a past-races row with track, date, and race number. */
export function canOpenRaceWatch(row: { raceId?: string | null; track?: string | null; date?: string | null; raceNumber?: number | null; video?: RaceVideo | null; hasDetail?: boolean | null }): boolean {
  if (!isRaceId(row.raceId ?? "")) return false;
  if (row.hasDetail === true) return true;
  if (row.video?.videoId) return true;
  return Boolean((row.track ?? "").trim() && (row.date ?? "").trim() && row.raceNumber != null);
}

export function raceWatchHref(raceId: string, seed?: RaceWatchSeed | null): string {
  const path = raceWatchPath(raceId);
  if (!path || !seed) return path;
  const params = new URLSearchParams();
  if (seed.track) params.set("track", seed.track);
  if (seed.date) params.set("date", seed.date);
  if (seed.raceNumber != null) params.set("race", String(seed.raceNumber));
  if (seed.race) params.set("type", seed.race);
  if (seed.finish != null) params.set("finish", String(seed.finish));
  if (seed.fieldSize != null) params.set("field", String(seed.fieldSize));
  if (seed.purse != null) params.set("purse", String(seed.purse));
  if (seed.video?.videoId) params.set("video", seed.video.videoId);
  if (seed.video?.startSec != null) params.set("start", String(seed.video.startSec));
  if (seed.video?.endSec != null) params.set("end", String(seed.video.endSec));
  if (seed.horseName) params.set("horse", seed.horseName);
  if (seed.code) params.set("code", seed.code);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function decodeRaceId(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function isRaceId(raw: string): boolean {
  return RACE_ID.test(decodeRaceId(raw));
}

export function profileHref(path: string, fallbackName = "", fallbackCode: RaceCode | "" = ""): string {
  const raw = path.trim();
  if (raw.startsWith("/h/") || raw.startsWith("/community/horses/") || raw.startsWith("/racing/horses/")) return raw;
  if (fallbackName && fallbackCode) return `/h/${encodeURIComponent(`${fallbackCode}|${fallbackName}`)}`;
  return "";
}

export function finishLabel(finish: number | null, fieldSize: number | null): string {
  if (finish == null || finish <= 0) return "—";
  const teen = finish % 100;
  const suffix = teen >= 11 && teen <= 13 ? "th" : finish % 10 === 1 ? "st" : finish % 10 === 2 ? "nd" : finish % 10 === 3 ? "rd" : "th";
  const place = `${finish}${suffix}`;
  return fieldSize && fieldSize > 0 ? `${place} of ${fieldSize}` : place;
}

export function purseLabel(purse: number | null): string {
  if (purse == null || !Number.isFinite(purse)) return "";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(purse);
}

/** Official nocookie embed. start/end are sent only when the index stored them. */
export function youtubeRaceEmbedUrl(video: Pick<RaceVideo, "videoId" | "startSec" | "endSec">): string {
  const params = new URLSearchParams({ playsinline: "1", rel: "0" });
  if (video.startSec != null && video.startSec >= 0) params.set("start", String(Math.floor(video.startSec)));
  if (video.endSec != null && video.endSec > 0) params.set("end", String(Math.floor(video.endSec)));
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.videoId)}?${params.toString()}`;
}

function parseSegment(value: unknown): RaceVideoSegment | null {
  const row = rec(value);
  if (!row) return null;
  const type = text(row.type);
  if (!type) return null;
  return { type, startSec: int(row.startSec ?? row.start_sec), endSec: int(row.endSec ?? row.end_sec) };
}

export function parseRaceVideo(value: unknown): RaceVideo | null {
  if (value == null) return null;
  const row = rec(value);
  if (!row) return null;
  const videoId = text(row.videoId ?? row.video_id ?? row.youtubeId);
  if (!VIDEO_ID.test(videoId)) return null;
  const segments = Array.isArray(row.segments) ? row.segments.map(parseSegment).filter((item): item is RaceVideoSegment => !!item) : [];
  return {
    videoId,
    startSec: int(row.startSec ?? row.start_sec),
    endSec: int(row.endSec ?? row.end_sec),
    paradeStartSec: int(row.paradeStartSec ?? row.parade_start_sec),
    paradeEndSec: int(row.paradeEndSec ?? row.parade_end_sec),
    segments,
    sourceType: text(row.sourceType ?? row.source_type),
    confidence: num(row.confidence),
    title: text(row.title),
  };
}

function parsePastRace(value: unknown): PastRaceRow | null {
  const row = rec(value);
  if (!row) return null;
  const raceId = text(row.raceId ?? row.race_id);
  const track = text(row.track);
  const date = text(row.date).slice(0, 10);
  if (!raceId || !track || !date) return null;
  return {
    date,
    track,
    raceNumber: int(row.raceNumber ?? row.race_number),
    race: text(row.race ?? row.raceType ?? row.race_type),
    finish: int(row.finish),
    fieldSize: int(row.fieldSize ?? row.field_size),
    jockey: text(row.jockey),
    trainer: text(row.trainer),
    purse: num(row.purse),
    raceId,
    video: parseRaceVideo(row.video),
    hasDetail: row.hasDetail === true || row.has_detail === true ? true : row.hasDetail === false || row.has_detail === false ? false : null,
  };
}

export function parsePastRacesPage(value: unknown): PastRacesPage | null {
  const row = rec(value);
  if (!row) return null;
  const horse = rec(row.horse) ?? {};
  const races = Array.isArray(row.races) ? row.races.map(parsePastRace).filter((item): item is PastRaceRow => !!item) : [];
  return {
    horse: {
      code: codeOf(horse.code),
      name: text(horse.name),
      horseKey: text(horse.horseKey ?? horse.horse_key),
      profilePath: text(horse.profilePath ?? horse.profile_path),
    },
    total: int(row.total) ?? races.length,
    limit: int(row.limit) ?? 20,
    offset: int(row.offset) ?? 0,
    hasMore: row.hasMore === true || row.has_more === true,
    races,
  };
}

function parseRunner(value: unknown): RaceRunner | null {
  const row = rec(value);
  if (!row) return null;
  const horseName = text(row.horseName ?? row.horse_name ?? row.name);
  if (!horseName) return null;
  const program = text(row.program ?? row.programNumber ?? row.postPosition);
  return {
    postPosition: int(row.postPosition ?? row.post_position),
    program: program || (int(row.postPosition) != null ? String(int(row.postPosition)) : ""),
    horseName,
    horseId: text(row.horseId ?? row.horse_id),
    horseKey: text(row.horseKey ?? row.horse_key),
    profilePath: text(row.profilePath ?? row.profile_path),
    jockey: text(row.jockey),
    trainer: text(row.trainer),
    morningLine: text(row.morningLine ?? row.morning_line) || null,
    scratched: row.scratched === true,
    finish: int(row.finish),
  };
}

export function parseRaceWatch(value: unknown): RaceWatch | null {
  const row = rec(value);
  if (!row) return null;
  const raceId = text(row.raceId ?? row.race_id);
  const track = text(row.track);
  const date = text(row.date).slice(0, 10);
  if (!raceId || !track || !date) return null;
  const runners = Array.isArray(row.runners) ? row.runners.map(parseRunner).filter((item): item is RaceRunner => !!item) : [];
  runners.sort((a, b) => {
    if (a.scratched !== b.scratched) return a.scratched ? 1 : -1;
    return (a.postPosition ?? 99) - (b.postPosition ?? 99);
  });
  return {
    raceId,
    code: codeOf(row.code),
    track,
    date,
    raceNumber: int(row.raceNumber ?? row.race_number),
    postTime: text(row.postTime ?? row.post_time),
    raceType: text(row.raceType ?? row.race_type),
    raceName: text(row.raceName ?? row.race_name),
    distance: text(row.distance),
    surface: text(row.surface),
    purse: num(row.purse),
    fieldSize: int(row.fieldSize ?? row.field_size) ?? runners.filter((runner) => !runner.scratched).length,
    video: parseRaceVideo(row.video),
    runners,
    partial: false,
    horseFinish: null,
  };
}

export function raceWatchFromSeed(raceId: string, seed: RaceWatchSeed | null): RaceWatch | null {
  const parts = parseRaceIdParts(raceId);
  const track = (seed?.track ?? "").trim() || (parts ? trackNameFromKey(parts.trackKey) : "");
  const date = (seed?.date ?? "").trim() || parts?.date || "";
  const raceNumber = seed?.raceNumber ?? parts?.raceNumber ?? null;
  if (!track || !date) return null;
  return {
    raceId: decodeRaceId(raceId),
    code: seed?.code || parts?.code || "",
    track,
    date,
    raceNumber,
    postTime: "",
    raceType: seed?.race ?? "",
    raceName: seed?.race ?? "",
    distance: "",
    surface: "",
    purse: seed?.purse ?? null,
    fieldSize: seed?.fieldSize ?? null,
    video: seed?.video ?? null,
    runners: [],
    partial: true,
    horseFinish: seed?.finish ?? null,
  };
}

export function seedFromSearch(raceId: string, search: string, state?: unknown): RaceWatchSeed | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const fromState = rec(state);
  const stateRace = rec(fromState?.pastRace) ?? fromState;
  const videoId = text(params.get("video")) || text(stateRace?.video && rec(stateRace.video)?.videoId);
  const seed: RaceWatchSeed = {
    raceId: decodeRaceId(raceId),
    track: text(params.get("track")) || text(stateRace?.track),
    date: text(params.get("date")) || text(stateRace?.date),
    raceNumber: int(params.get("race") ?? stateRace?.raceNumber),
    race: text(params.get("type")) || text(stateRace?.race) || text(stateRace?.raceType),
    finish: int(params.get("finish") ?? stateRace?.finish),
    fieldSize: int(params.get("field") ?? stateRace?.fieldSize),
    purse: num(params.get("purse") ?? stateRace?.purse),
    video: videoId ? parseRaceVideo({ videoId, startSec: params.get("start") ?? rec(stateRace?.video)?.startSec, endSec: params.get("end") ?? rec(stateRace?.video)?.endSec }) : parseRaceVideo(stateRace?.video),
    horseName: text(params.get("horse")) || text(stateRace?.horseName) || text(fromState?.horseName),
    code: codeOf(params.get("code") ?? stateRace?.code),
  };
  if (!seed.track && !seed.date && !seed.horseName && !seed.video && !parseRaceIdParts(raceId)) return null;
  return seed;
}

function parseSearchHorse(value: unknown): PastRaceSearchHorse | null {
  const row = rec(value);
  if (!row) return null;
  const name = text(row.name);
  if (!name) return null;
  return {
    name,
    code: codeOf(row.code),
    horseKey: text(row.horseKey ?? row.horse_key),
    lastDate: text(row.lastDate ?? row.last_date).slice(0, 10),
    starts: int(row.starts),
    wins: int(row.wins),
    profilePath: text(row.profilePath ?? row.profile_path),
  };
}

function parseSearchResult(value: unknown): PastRaceSearchResult | null {
  const row = rec(value);
  if (!row) return null;
  const raceId = text(row.raceId ?? row.race_id);
  const horseName = text(row.horseName ?? row.horse_name);
  if (!raceId || !horseName) return null;
  return {
    date: text(row.date).slice(0, 10),
    track: text(row.track),
    raceNumber: int(row.raceNumber ?? row.race_number),
    race: text(row.race),
    code: codeOf(row.code),
    horseName,
    horseKey: text(row.horseKey ?? row.horse_key),
    finish: int(row.finish),
    fieldSize: int(row.fieldSize ?? row.field_size),
    purse: num(row.purse),
    raceId,
    video: parseRaceVideo(row.video),
  };
}

export function parsePastRaceSearch(value: unknown): PastRaceSearchPage | null {
  const row = rec(value);
  if (!row) return null;
  const horses = Array.isArray(row.horses) ? row.horses.map(parseSearchHorse).filter((item): item is PastRaceSearchHorse => !!item) : [];
  const results = Array.isArray(row.results) ? row.results.map(parseSearchResult).filter((item): item is PastRaceSearchResult => !!item) : [];
  return {
    query: text(row.query),
    track: text(row.track),
    date: text(row.date).slice(0, 10),
    race: int(row.race),
    limit: int(row.limit) ?? 20,
    offset: int(row.offset) ?? 0,
    total: int(row.total) ?? results.length,
    hasMore: row.hasMore === true || row.has_more === true,
    horses,
    results,
  };
}

export function pastRacesQuery(input: { id?: string | null; code?: string | null; name?: string | null; breed?: string | null }): URLSearchParams | null {
  const params = new URLSearchParams();
  const id = (input.id ?? "").trim();
  const raceId = parseRaceHorseShareId(id);
  if (raceId) {
    params.set("code", raceId.code);
    params.set("name", raceId.name);
    return params;
  }
  if (id.startsWith("ff_")) {
    params.set("id", id);
    return params;
  }
  const name = (input.name ?? "").trim();
  const code = codeOf(input.code) || codeFromBreed(input.breed) || (name ? "gallops" : "");
  if (!name || !code) return null;
  params.set("code", code);
  params.set("name", name);
  return params;
}

function missingRoute(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 403);
}

export async function fetchPastRaces(
  input: { id?: string | null; code?: string | null; name?: string | null; breed?: string | null; limit?: number; offset?: number },
  signal?: AbortSignal,
): Promise<PastRacesPage | null> {
  const params = pastRacesQuery(input);
  if (!params) return null;
  params.set("limit", String(input.limit ?? 20));
  params.set("offset", String(input.offset ?? 0));
  try {
    const body = await api.get<unknown>(`/api/public/racing-horses/past-races?${params.toString()}`, { signal, timeoutMs: 15_000 });
    return parsePastRacesPage(body);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (missingRoute(error)) return { horse: { code: "", name: input.name ?? "", horseKey: "", profilePath: "" }, total: 0, limit: input.limit ?? 20, offset: input.offset ?? 0, hasMore: false, races: [] };
    throw error;
  }
}

export async function fetchRaceWatch(raceId: string, signal?: AbortSignal): Promise<RaceWatch | null> {
  const id = decodeRaceId(raceId);
  if (!id) return null;
  try {
    const body = await api.get<unknown>(`/api/public/racing-horses/races/${encodeURIComponent(id)}`, { signal, timeoutMs: 15_000 });
    return parseRaceWatch(body);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

async function lookupPastRaceSeed(raceId: string, seed: RaceWatchSeed | null, signal?: AbortSignal): Promise<RaceWatchSeed | null> {
  const id = decodeRaceId(raceId);
  const horse = (seed?.horseName ?? "").trim();
  const code = seed?.code || parseRaceIdParts(id)?.code || "";
  if (horse && code) {
    const page = await fetchPastRaces({ code, name: horse, limit: 50, offset: 0 }, signal);
    const row = page?.races.find((race) => race.raceId === id);
    if (row) {
      return {
        raceId: row.raceId,
        track: row.track,
        date: row.date,
        raceNumber: row.raceNumber,
        race: row.race,
        finish: row.finish,
        fieldSize: row.fieldSize,
        purse: row.purse,
        video: row.video,
        horseName: horse,
        code,
        hasDetail: row.hasDetail,
      };
    }
  }
  const parts = parseRaceIdParts(id);
  const query = horse || seed?.track || parts?.trackKey || "";
  if (!query) return seed;
  const params = new URLSearchParams({ limit: "20", offset: "0" });
  if (horse) params.set("horse", horse);
  else if (seed?.track) params.set("track", seed.track);
  else if (parts?.trackKey) params.set("track", trackNameFromKey(parts.trackKey));
  if (seed?.date || parts?.date) params.set("date", seed?.date || parts?.date || "");
  if (seed?.raceNumber != null || parts?.raceNumber != null) params.set("race", String(seed?.raceNumber ?? parts?.raceNumber));
  try {
    const body = await api.get<unknown>(`/api/search/past-races?${params.toString()}`, { signal, timeoutMs: 15_000, cache: "no-store" });
    const page = parsePastRaceSearch(body);
    const row = page?.results.find((race) => race.raceId === id);
    if (!row) return seed;
    return {
      raceId: row.raceId,
      track: row.track || seed?.track,
      date: row.date || seed?.date,
      raceNumber: row.raceNumber ?? seed?.raceNumber,
      race: row.race || seed?.race,
      finish: row.finish ?? seed?.finish,
      fieldSize: row.fieldSize ?? seed?.fieldSize,
      purse: row.purse ?? seed?.purse,
      video: row.video ?? seed?.video ?? null,
      horseName: row.horseName || horse,
      code: row.code || code,
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    return seed;
  }
}

/** Load the watch view, then fall back to the past-races row when detail is missing or 404. */
export async function loadRaceWatch(
  raceId: string,
  options?: { search?: string; state?: unknown; signal?: AbortSignal },
): Promise<RaceWatch | null> {
  const id = decodeRaceId(raceId);
  if (!id) return null;
  const detail = await fetchRaceWatch(id, options?.signal);
  if (detail) return detail;
  let seed = seedFromSearch(id, options?.search ?? "", options?.state);
  seed = (await lookupPastRaceSeed(id, seed, options?.signal)) ?? seed;
  return raceWatchFromSeed(id, seed);
}

export function pastRaceSearchReady(query: string): boolean {
  const text = query.trim();
  if (text.length >= 2) return true;
  return false;
}

export async function fetchPastRaceSearch(
  query: string,
  signal?: AbortSignal,
  page?: { limit?: number; offset?: number },
): Promise<PastRaceSearchPage | null> {
  const q = query.trim();
  if (!pastRaceSearchReady(q)) return null;
  const params = new URLSearchParams({ q, limit: String(page?.limit ?? 8), offset: String(page?.offset ?? 0) });
  try {
    const body = await api.get<unknown>(`/api/search/past-races?${params.toString()}`, { signal, timeoutMs: 15_000, cache: "no-store" });
    return parsePastRaceSearch(body);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (missingRoute(error) || (error instanceof ApiError && error.status === 400)) {
      return { query: q, track: "", date: "", race: null, limit: page?.limit ?? 8, offset: page?.offset ?? 0, total: 0, hasMore: false, horses: [], results: [] };
    }
    throw error;
  }
}
