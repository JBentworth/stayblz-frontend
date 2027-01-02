/**
 * Public race-data horse history and career figures.
 * GET /api/public/racing-horses/history?code=&name=
 * Missing routes and network failures stay empty so /h/ff_… still renders.
 */
import { parsePedigreeLinks, type PedigreeLinks } from "./pedigreeLinks";
import { displayDistance } from "./horseDisplay";
import { displayTrackSlug } from "../trackSlug";
import { zoneDateInput } from "../appTime";
import { friendlySourceName } from "./sourceLabel";
const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(cents / 100);

export type StatsWindow = "30-day" | "career" | "none";

export type HorsePhoto = {
  url: string;
  credit: string;
  sourceUrl: string;
  verifiedMatch: boolean;
};

export type HorseCareerStats = {
  starts: number | null;
  wins: number | null;
  places: number | null;
  shows: number | null;
  earnings: string | null;
};

export type HorseRaceVideo = {
  youtubeId: string;
  embedUrl: string;
  thumbnailUrl: string;
  title: string;
  videoKind: "race_replay" | "race_clip";
  label: string;
  badge: string;
  startSeconds: number | null;
  endSeconds: number | null;
};

export type HorseHistoryEntry = {
  status: "Entered" | "Scratched";
  date: string;
  track: string;
  raceNumber: number | null;
  distance: string;
  surface: string;
  post: string;
  jockey: string;
  trainer: string;
  raceClass?: string;
  purse?: string;
  claimingPrice?: string;
  fieldSize?: number | null;
  weight?: string;
  odds?: string;
  morningLine?: string;
};

export type HorseRaceStatus = "finished" | "entered" | "scratched" | "";

export type HorseHistoryRace = {
  id: string;
  date: string;
  track: string;
  raceNumber: number | null;
  status: HorseRaceStatus;
  finish: number | null;
  field: number | null;
  distance: string;
  surface: string;
  raceClass: string;
  raceType: string;
  breed: string;
  condition: string;
  jockey: string;
  trainer: string;
  purse: string;
  claimingPrice: string;
  odds: string;
  rating: string;
  winnerTime: string;
  finalTime: string;
  chartUrl: string;
  replayUrl: string;
  source: string;
  video: HorseRaceVideo | null;
  chart: unknown;
  chartPath: string;
  /** This horse's earnings for the race. Never filled from the race purse. */
  earnings?: string;
};

export type HorseHistory = {
  statsWindow: StatsWindow | null;
  careerStats: HorseCareerStats | null;
  photo: HorsePhoto | null;
  upcoming: HorseHistoryEntry | null;
  races: HorseHistoryRace[];
  videoCoverageNote: string;
  historyRefreshing: boolean;
  sources: string[];
  canBackfillWithWeb: boolean;
  webBackfillPriceCents: number;
  sex: string;
  sire: string;
  dam: string;
  damSire: string;
  /** Stored-first pedigree links from BE #458, when the response sent them. */
  pedigreeLinks?: PedigreeLinks | null;
  trainer: string;
  color: string;
  foaled: string;
  profile: HorsePublicProfile | null;
  profileRefreshing: boolean;
};

export type HorsePublicProfile = {
  sex: string;
  color: string;
  foaled: string;
  age: number | null;
  stateBred: string;
  country: string;
  breeder: string;
  owner: string;
  trainer: string;
  jockey: string;
  sire: string;
  dam: string;
  damSire: string;
  career: { starts: number | null; wins: number | null; places: number | null; shows: number | null; earnings: number | null; bestFigure: number | null } | null;
  yearStats: Array<{ year: number | "career"; starts: number | null; wins: number | null; places: number | null; shows: number | null; earnings: number | null; bestFigure: number | null }>;
  surfaceSplits: Array<{ label: string; starts: number | null; wins: number | null; places: number | null; shows: number | null }>;
  distanceSplits: Array<{ label: string; starts: number | null; wins: number | null; places: number | null; shows: number | null }>;
  jockeys: string[];
  workouts: Array<{ date: string; track: string; distance: string; surface: string; time: string; note: string; rank: string }>;
  sales: string;
  pedigree: Array<{ name: string; country: string; year: number | null }>;
  family: {
    sire: { name: string; record: string; earnings: number | null; blackType: string[]; studNote: string } | null;
    dam: { name: string; record: string; earnings: number | null; blackType: string[]; studNote: string } | null;
    damsire: { name: string; record: string; earnings: number | null; blackType: string[]; studNote: string } | null;
    siblings: string[];
    inbreeding: string;
    dosage: string;
    aptitude: string;
    summary: string;
  };
  sources: string[];
  refreshing: boolean;
};

export type ClaimCareerRecord = {
  starts: number;
  wins: number;
  places: number;
  shows: number;
  earnings: string | null;
  record: string;
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] != null && row[key] !== "") return row[key];
  }
  return undefined;
}

function httpsUrl(value: unknown): string {
  const raw = text(value);
  if (!raw) return "";
  if (raw.startsWith("/api/")) return raw;
  try {
    const url = new URL(raw, "https://stayblz-app.com");
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    /* Ignore a bad photo or source link. */
  }
  return "";
}

export function parseStatsWindow(value: unknown): StatsWindow | null {
  const raw = text(value).toLowerCase();
  if (raw === "30-day" || raw === "30_day" || raw === "window") return "30-day";
  if (raw === "career") return "career";
  if (raw === "none") return "none";
  return null;
}

export function parseHorsePhoto(value: unknown): HorsePhoto | null {
  if (typeof value === "string") {
    const url = httpsUrl(value);
    return url ? { url, credit: "", sourceUrl: "", verifiedMatch: true } : null;
  }
  const row = rec(value);
  if (!row) return null;
  const url = httpsUrl(pick(row, ["url", "photoUrl", "src", "href"]));
  if (!url) return null;
  const verified = row.verifiedMatch ?? row.verified_match;
  if (verified === false) return null;
  return {
    url,
    credit: text(pick(row, ["credit", "attribution", "photographer"])),
    sourceUrl: httpsUrl(pick(row, ["sourceUrl", "source_url", "creditUrl", "credit_url"])),
    verifiedMatch: verified !== false,
  };
}

export function earningsLabel(input: { earningsCents?: unknown; earnings?: unknown; earningsUsd?: unknown }): string | null {
  const cents = num(input.earningsCents);
  if (cents != null) return money(cents);
  const dollars = num(input.earningsUsd ?? input.earnings);
  if (dollars != null) return money(Math.round(dollars * 100));
  const label = text(input.earnings);
  return label || null;
}

export function parseCareerStats(value: unknown): HorseCareerStats | null {
  const row = rec(value);
  if (!row) return null;
  const starts = num(pick(row, ["starts", "careerStarts", "career_starts"]));
  const wins = num(pick(row, ["wins", "careerWins", "career_wins"]));
  const places = num(pick(row, ["places", "top3", "careerPlaces"]));
  const shows = num(pick(row, ["shows", "careerShows", "career_shows"]));
  const earnings = earningsLabel({
    earningsCents: pick(row, ["earningsCents", "earnings_cents"]),
    earnings: pick(row, ["earnings", "earningsUsd", "earnings_usd"]),
    earningsUsd: pick(row, ["earningsUsd", "earnings_usd"]),
  });
  if (starts == null && wins == null && places == null && shows == null && !earnings) return null;
  return { starts, wins, places, shows, earnings };
}

function youtubeIdFrom(value: unknown): string {
  const raw = text(value);
  if (VIDEO_ID.test(raw)) return raw;
  const match = raw.match(/(?:embed\/|v=|youtu\.be\/|vi\/)([A-Za-z0-9_-]{11})/);
  return match?.[1] ?? "";
}

function clipDuration(start: number | null, end: number | null): string {
  if (start == null || end == null || end <= start) return "";
  const sec = Math.round(end - start);
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function videoKindOf(kind: string, label: string): "race_replay" | "race_clip" {
  const raw = kind.toLowerCase();
  if (raw === "race_clip" || raw.includes("clip")) return "race_clip";
  if (raw === "race_replay" || raw.includes("replay")) return "race_replay";
  return label.toLowerCase().includes("clip") ? "race_clip" : "race_replay";
}

function videoBadge(kind: "race_replay" | "race_clip", raceNumber: number | null, start: number | null, end: number | null): string {
  if (kind !== "race_clip") return "Race replay";
  const duration = clipDuration(start, end);
  if (duration) return `Race clip · ${duration}`;
  if (raceNumber != null) return `Race ${raceNumber} clip`;
  return "Race clip";
}

/** Keep clip start/end already baked into embedUrl, and always play through youtube-nocookie. */
function nocookieEmbed(youtubeId: string, embedUrl: string): string {
  const fallback = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1&rel=0`;
  if (!embedUrl) return fallback;
  try {
    const url = new URL(embedUrl, "https://www.youtube-nocookie.com");
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(url.hostname) && url.hostname !== "youtu.be") return fallback;
    url.protocol = "https:";
    url.hostname = "www.youtube-nocookie.com";
    if (!url.pathname.includes("/embed/")) url.pathname = `/embed/${youtubeId}`;
    url.searchParams.set("autoplay", "1");
    url.searchParams.set("playsinline", "1");
    url.searchParams.set("rel", "0");
    return url.toString();
  } catch {
    return fallback;
  }
}

function secondsFromEmbed(embedUrl: string, key: "start" | "end"): number | null {
  try {
    const url = new URL(embedUrl, "https://www.youtube-nocookie.com");
    return num(url.searchParams.get(key));
  } catch {
    return null;
  }
}

export function parseRaceVideo(value: unknown, raceNumber: number | null = null): HorseRaceVideo | null {
  const row = rec(value);
  if (!row) return null;
  const rawEmbed = text(pick(row, ["embedUrl", "embed_url", "url"]));
  const youtubeId = youtubeIdFrom(pick(row, ["youtubeId", "youtube_id", "videoId", "id"])) || youtubeIdFrom(rawEmbed);
  if (!youtubeId) return null;
  const thumbnail = httpsUrl(pick(row, ["thumbnailUrl", "thumbnail_url", "posterUrl", "poster"])) || `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
  const kind = videoKindOf(text(pick(row, ["videoKind", "video_kind", "kind"])), text(pick(row, ["label"])));
  const startSeconds = num(pick(row, ["startSeconds", "start_seconds", "start"])) ?? secondsFromEmbed(rawEmbed, "start");
  const endSeconds = num(pick(row, ["endSeconds", "end_seconds", "end"])) ?? secondsFromEmbed(rawEmbed, "end");
  const label = text(pick(row, ["label", "title"]));
  return {
    youtubeId,
    embedUrl: nocookieEmbed(youtubeId, rawEmbed),
    thumbnailUrl: thumbnail,
    title: text(pick(row, ["title"])) || label || (kind === "race_clip" ? "Race clip" : "Race replay"),
    videoKind: kind,
    label,
    badge: videoBadge(kind, raceNumber, startSeconds, endSeconds),
    startSeconds,
    endSeconds,
  };
}

function moneyField(row: Record<string, unknown>, keys: string[], centKeys: string[] = []): string {
  const cents = num(pick(row, centKeys));
  if (cents != null && cents > 0) return money(cents);
  const amount = num(pick(row, keys));
  if (amount != null && amount > 0) return money(Math.round(amount * 100));
  const label = text(pick(row, keys));
  return label && label !== "0" ? label : "";
}

function figureField(value: unknown): string {
  const label = text(value);
  if (label) return label;
  const n = num(value);
  return n == null ? "" : String(n);
}

function oddsField(value: unknown): string {
  const label = text(value);
  if (label) return label;
  const n = num(value);
  return n == null ? "" : String(n);
}

const TRACK_CONDITIONS = /^(fast|good|firm|yielding|soft|heavy|muddy|sloppy|frozen|slow|wet(?:\s+fast)?|sealed)$/i;

/** True when a surface field holds a going/condition word instead of Dirt, Turf, or Synthetic. */
export function isTrackCondition(value: string): boolean {
  return TRACK_CONDITIONS.test(value.trim());
}

function surfaceAndCondition(row: Record<string, unknown>): { surface: string; condition: string } {
  const chart = rec(row.chart) ?? rec(row.raceChart) ?? rec(row.race_chart);
  const surface =
    text(pick(row, ["surface", "trackSurface", "track_surface", "course"])) ||
    text(pick(chart ?? {}, ["surface", "trackSurface", "track_surface", "course"]));
  const condition =
    text(pick(row, ["condition", "trackCondition", "track_condition", "going"])) ||
    text(pick(chart ?? {}, ["condition", "trackCondition", "track_condition", "going"]));
  if (surface && isTrackCondition(surface)) return { surface: "", condition: condition || surface };
  return { surface, condition };
}

const SURFACE_ALIASES: Record<string, string> = {
  d: "Dirt",
  dirt: "Dirt",
  dt: "Dirt",
  t: "Turf",
  turf: "Turf",
  tf: "Turf",
  syn: "Synthetic",
  synthetic: "Synthetic",
  tapeta: "Synthetic",
  "all weather": "Synthetic",
  allweather: "Synthetic",
  aw: "Synthetic",
};

/** Display casing for a surface name. Case and common aliases collapse to one label. */
export function displaySurfaceName(value: string): string {
  const raw = value.trim();
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (SURFACE_ALIASES[key]) return SURFACE_ALIASES[key];
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function surfaceSplitKey(label: string): string {
  return displaySurfaceName(label).toLowerCase();
}

type SurfaceSplitRow = { label: string; starts: number | null; wins: number | null; places: number | null; shows: number | null };

/** Merge surface splits that differ only by case or a common alias, and keep one display label. */
export function mergeSurfaceSplits(rows: SurfaceSplitRow[]): SurfaceSplitRow[] {
  const merged = new Map<string, SurfaceSplitRow>();
  for (const row of rows) {
    const label = displaySurfaceName(row.label);
    if (!label) continue;
    const key = surfaceSplitKey(row.label);
    const current = merged.get(key);
    if (!current) {
      merged.set(key, { label, starts: row.starts, wins: row.wins, places: row.places, shows: row.shows });
      continue;
    }
    const add = (left: number | null, right: number | null) => (left == null && right == null ? null : (left ?? 0) + (right ?? 0));
    merged.set(key, {
      label,
      starts: add(current.starts, row.starts),
      wins: add(current.wins, row.wins),
      places: add(current.places, row.places),
      shows: add(current.shows, row.shows),
    });
  }
  return [...merged.values()];
}

function raceClassFromRow(row: Record<string, unknown>, claimingPrice: string): string {
  const named = text(pick(row, ["class", "raceClass", "race_class", "raceName", "race_name"]));
  if (named) return named;
  const race = pick(row, ["race"]);
  if (typeof race === "string" && race.trim() && !/^\d+$/.test(race.trim()) && !/^race\s+\d+$/i.test(race.trim())) {
    return race.trim();
  }
  const chart = rec(row.chart) ?? rec(row.raceChart) ?? rec(row.race_chart);
  const fromChart = text(pick(chart ?? {}, ["raceClass", "race_class", "class", "raceName", "race_name", "race"]));
  if (fromChart && !/^\d+$/.test(fromChart) && !/^race\s+\d+$/i.test(fromChart)) return fromChart;
  if (claimingPrice) return "Claiming";
  return "";
}

function postLabel(row: Record<string, unknown>): string {
  const raw = text(pick(row, ["post", "postTime", "post_time", "startTime", "start_time", "postTimeUtc", "post_time_utc"]));
  return raw;
}

function entryStatus(row: Record<string, unknown>): "Entered" | "Scratched" {
  if (row.scratched === true || row.scratch === true) return "Scratched";
  const status = text(pick(row, ["status", "entryStatus", "entry_status"])).toLowerCase();
  if (status.includes("scratch")) return "Scratched";
  return "Entered";
}

export function parseHistoryEntry(value: unknown): HorseHistoryEntry | null {
  const row = rec(value);
  if (!row) return null;
  const track = displayTrackSlug(text(pick(row, ["track", "trackName", "track_name", "slug", "trackSlug", "track_slug"])));
  const raceNumber = num(pick(row, ["raceNumber", "race_number", "race"]));
  const date = text(pick(row, ["date", "raceDate", "race_date"]));
  if (!track && raceNumber == null && !date) return null;
  return {
    status: entryStatus(row),
    date,
    track,
    raceNumber,
    distance: text(pick(row, ["distance", "distanceLabel", "distance_label"])),
    surface: text(pick(row, ["surface"])),
    post: postLabel(row),
    jockey: text(pick(row, ["jockey", "jockeyName", "jockey_name"])),
    trainer: text(pick(row, ["trainer", "trainerName", "trainer_name"])),
    raceClass: text(pick(row, ["class", "raceClass", "race_class", "raceName", "race_name", "raceType", "race_type"])),
    purse: moneyField(row, ["purse", "purseAmount", "purseUsd", "purse_usd"], ["purseCents", "purse_cents"]),
    claimingPrice: moneyField(row, ["claimingPrice", "claiming_price", "claim"], ["claimingPriceCents", "claiming_price_cents"]),
    fieldSize: num(pick(row, ["field", "fieldSize", "field_size", "runners"])),
    weight: figureField(pick(row, ["weight", "weightLbs", "weight_lbs", "carriedWeight"])),
    odds: oddsField(pick(row, ["odds", "finalOdds", "final_odds"])),
    morningLine: oddsField(pick(row, ["morningLine", "morning_line", "mlOdds", "ml_odds", "ml"])),
  };
}

function raceStatus(row: Record<string, unknown>, finish: number | null): HorseRaceStatus {
  if (row.scratched === true || row.scratch === true) return "scratched";
  const status = text(pick(row, ["status", "raceStatus", "race_status"])).toLowerCase();
  if (status.includes("scratch")) return "scratched";
  if (finish != null) return "finished";
  if (status.includes("enter") || status === "pending") return "entered";
  if (status.includes("finish") || status === "final" || status === "result") return "finished";
  return "";
}

export function parseHistoryRace(value: unknown, index: number): HorseHistoryRace | null {
  const row = rec(value);
  if (!row) return null;
  const date = text(pick(row, ["date", "raceDate", "race_date"]));
  const track = displayTrackSlug(text(pick(row, ["track", "trackName", "track_name", "slug", "trackSlug", "track_slug"])));
  const raceNumber = num(pick(row, ["raceNumber", "race_number", "race"]));
  if (!date && !track && raceNumber == null) return null;
  const finish = num(pick(row, ["finish", "position", "finishPosition", "finish_position", "place"]));
  const claimingPrice = moneyField(row, ["claimingPrice", "claiming_price", "claim"], ["claimingPriceCents", "claiming_price_cents"]);
  const raceClass = raceClassFromRow(row, claimingPrice);
  const raceType = text(pick(row, ["raceType", "race_type"])) || raceClass;
  const trip = surfaceAndCondition(row);
  const replayUrl = httpsUrl(pick(row, ["replayUrl", "replay_url"]));
  const video = parseRaceVideo(row.video ?? row.replay, raceNumber) || (replayUrl ? parseRaceVideo({ url: replayUrl }, raceNumber) : null);
  return {
    id: text(pick(row, ["id", "raceId", "race_id"])) || `${date}-${track}-${raceNumber ?? index}`,
    date,
    track,
    raceNumber,
    status: raceStatus(row, finish),
    finish,
    field: num(pick(row, ["field", "fieldSize", "field_size", "runners"])),
    distance: text(pick(row, ["distance", "distanceLabel", "distance_label"])),
    surface: trip.surface,
    raceClass,
    raceType,
    breed: text(pick(row, ["breed"])),
    condition: trip.condition,
    jockey: text(pick(row, ["jockey", "jockeyName", "jockey_name"])),
    trainer: text(pick(row, ["trainer", "trainerName", "trainer_name"])),
    purse: moneyField(row, ["purse", "purseAmount", "purseUsd", "purse_usd"], ["purseCents", "purse_cents"]),
    claimingPrice,
    odds: oddsField(pick(row, ["odds", "finalOdds", "final_odds", "oddsDecimal", "odds_decimal"])),
    rating: figureField(pick(row, ["rating", "speed", "speedFigure", "speed_figure", "officialRating", "official_rating", "fig"])),
    winnerTime: figureField(pick(row, ["winnerTime", "winner_time", "winningTime", "winning_time"])),
    finalTime: figureField(pick(row, ["finalTime", "final_time", "time"])),
    chartUrl: httpsUrl(pick(row, ["chartUrl", "chart_url"])) || (typeof row.chart === "string" ? httpsUrl(row.chart) : ""),
    replayUrl,
    source: text(pick(row, ["source"])),
    video,
    chart: row.chart && typeof row.chart === "object" ? row.chart : pick(row, ["raceChart", "race_chart", "finishOrder", "finish_order", "finishingOrder", "finishing_order", "runners", "results"]) ?? null,
    chartPath: text(pick(row, ["chartPath", "chart_path"])),
    earnings: horseRaceEarnings(row),
  };
}

/** Horse earnings only. Purse and claiming price stay on their own fields. */
function horseRaceEarnings(row: Record<string, unknown>): string {
  return moneyField(row, ["earnings", "earningsUsd", "earnings_usd", "horseEarnings", "horse_earnings"], ["earningsCents", "earnings_cents"]);
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function parseHorseHistory(body: unknown): HorseHistory | null {
  const root = rec(body);
  if (!root) return null;
  const horse = rec(root.horse) ?? root;
  const races = list(root.races ?? root.pastRaces ?? root.past_races ?? root.history ?? root.starts ?? horse.races)
    .map((row, index) => parseHistoryRace(row, index))
    .filter((row): row is HorseHistoryRace => !!row);
  const upcomingFromField =
    parseHistoryEntry(root.upcoming ?? root.nextEntry ?? root.next_entry ?? root.today ?? root.entry ?? horse.upcoming ?? horse.nextEntry) ||
    list(root.entries ?? horse.entries).map(parseHistoryEntry).find((row) => !!row) ||
    null;
  const entered = races.find((race) => race.status === "entered") ?? null;
  const finished = new Set(races.filter((race) => race.status !== "entered").map(raceIdentity));
  const openEntered = entered && !finished.has(raceIdentity(entered)) ? entered : null;
  const upcomingCandidate =
    upcomingFromField ||
    (openEntered
      ? {
          status: "Entered" as const,
          date: openEntered.date,
          track: openEntered.track,
          raceNumber: openEntered.raceNumber,
          distance: openEntered.distance,
          surface: openEntered.surface,
          post: "",
          jockey: openEntered.jockey,
          trainer: openEntered.trainer,
          raceClass: openEntered.raceClass || openEntered.raceType,
          purse: openEntered.purse,
          claimingPrice: openEntered.claimingPrice,
          fieldSize: openEntered.field,
          weight: "",
          odds: openEntered.odds,
          morningLine: "",
        }
      : null);
  const upcoming = upcomingCandidate && !finished.has(raceIdentity(upcomingCandidate)) ? upcomingCandidate : null;
  return {
    statsWindow: parseStatsWindow(root.statsWindow ?? horse.statsWindow),
    careerStats: parseCareerStats(root.careerStats ?? root.career_stats ?? horse.careerStats),
    photo: parseHorsePhoto(root.photo ?? horse.photo),
    upcoming,
    races,
    videoCoverageNote: text(root.videoCoverageNote ?? root.video_coverage_note ?? horse.videoCoverageNote),
    historyRefreshing: root.historyRefreshing === true || root.history_refreshing === true || horse.historyRefreshing === true,
    sources: parseHistorySources(root.sources ?? horse.sources),
    canBackfillWithWeb: root.canBackfillWithWeb === true || root.can_backfill_with_web === true || horse.canBackfillWithWeb === true,
    webBackfillPriceCents: parseWebBackfillPriceCents(root.webBackfillPriceCents ?? root.web_backfill_price_cents ?? horse.webBackfillPriceCents),
    sex:
      text(pick(horse, ["sexLabel", "sex_label", "sex"])) ||
      text(pick(root, ["sexLabel", "sex_label", "sex"])) ||
      text(pick(rec(root.formfavCareer) ?? rec(root.formfav_career) ?? {}, ["sex"])),
    sire: text(pick(horse, ["sire"])) || text(pick(root, ["sire"])),
    dam: text(pick(horse, ["dam"])) || text(pick(root, ["dam"])),
    damSire: text(pick(horse, ["damSire", "dam_sire"])) || text(pick(root, ["damSire", "dam_sire"])),
    pedigreeLinks: parsePedigreeLinks(root),
    trainer: text(pick(horse, ["trainer"])) || text(pick(root, ["trainer"])),
    color: text(pick(horse, ["color"])) || text(pick(root, ["color"])) || text(pick(rec(root.profile) ?? {}, ["color"])),
    foaled: text(pick(rec(root.profile) ?? {}, ["foaled"])),
    profile: parsePublicProfile(root.profile ?? horse.profile),
    profileRefreshing: root.profileRefreshing === true || root.profile_refreshing === true,
  };
}

function numOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parsePublicProfile(value: unknown): HorsePublicProfile | null {
  const row = rec(value);
  if (!row) return null;
  const family = rec(row.family) ?? {};
  const person = (input: unknown) => {
    const item = rec(input);
    if (!item || !text(item.name)) return null;
    return {
      name: text(item.name),
      record: text(item.record),
      earnings: numOrNull(item.earnings),
      blackType: list(item.blackType).map(text).filter(Boolean),
      studNote: text(item.studNote),
    };
  };
  const split = (input: unknown) =>
    list(input)
      .map(rec)
      .filter((item): item is Record<string, unknown> => !!item && !!text(item.label))
      .map((item) => ({
        label: text(item.label),
        starts: numOrNull(item.starts),
        wins: numOrNull(item.wins),
        places: numOrNull(item.places),
        shows: numOrNull(item.shows),
      }));
  const career = rec(row.career);
  return {
    sex: text(row.sex),
    color: text(row.color),
    foaled: text(row.foaled),
    age: numOrNull(row.age),
    stateBred: text(row.stateBred ?? row.state_bred),
    country: text(row.country),
    breeder: text(row.breeder),
    owner: text(row.owner),
    trainer: text(row.trainer),
    jockey: text(row.jockey),
    sire: text(row.sire),
    dam: text(row.dam),
    damSire: text(row.damSire ?? row.dam_sire),
    career: career
      ? {
          starts: numOrNull(career.starts),
          wins: numOrNull(career.wins),
          places: numOrNull(career.places),
          shows: numOrNull(career.shows),
          earnings: numOrNull(career.earnings),
          bestFigure: numOrNull(career.bestFigure ?? career.best_figure),
        }
      : null,
    yearStats: list(row.yearStats ?? row.year_stats)
      .map(rec)
      .filter((item): item is Record<string, unknown> => !!item)
      .map((item) => ({
        year: item.year === "career" ? "career" : numOrNull(item.year) ?? 0,
        starts: numOrNull(item.starts),
        wins: numOrNull(item.wins),
        places: numOrNull(item.places),
        shows: numOrNull(item.shows),
        earnings: numOrNull(item.earnings),
        bestFigure: numOrNull(item.bestFigure ?? item.best_figure),
      })),
    surfaceSplits: mergeSurfaceSplits(split(row.surfaceSplits ?? row.surface_splits)),
    distanceSplits: split(row.distanceSplits ?? row.distance_splits),
    jockeys: list(row.jockeys).map(text).filter(Boolean),
    workouts: list(row.workouts)
      .map(rec)
      .filter((item): item is Record<string, unknown> => !!item)
      .map((item) => ({
        date: text(item.date),
        track: text(item.track),
        distance: text(item.distance),
        surface: text(item.surface),
        time: text(item.time),
        note: text(item.note),
        rank: text(item.rank),
      })),
    sales: text(row.sales),
    pedigree: list(row.pedigree)
      .map(rec)
      .filter((item): item is Record<string, unknown> => !!item && !!text(item.name))
      .map((item) => ({ name: text(item.name), country: text(item.country), year: numOrNull(item.year) })),
    family: {
      sire: person(family.sire),
      dam: person(family.dam),
      damsire: person(family.damsire),
      siblings: list(family.siblings).map(text).filter(Boolean),
      inbreeding: text(family.inbreeding),
      dosage: text(family.dosage),
      aptitude: text(family.aptitude),
      summary: text(family.summary),
    },
    sources: list(row.sources).map(text).filter(Boolean),
    refreshing: row.refreshing === true,
  };
}

function parseHistorySources(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const sources: string[] = [];
  for (const item of value) {
    const source = friendlySourceName(text(item));
    if (!source || seen.has(source)) continue;
    seen.add(source);
    sources.push(source);
  }
  return sources;
}

function parseWebBackfillPriceCents(value: unknown): number {
  const cents = num(value);
  if (cents == null || cents < 0) return 10;
  return Math.round(cents);
}

/** Stayblz price for the signed-in career lookup, such as `$0.10`. */
export function webBackfillPriceLabel(cents: number): string {
  const value = Number.isFinite(cents) && cents >= 0 ? Math.round(cents) : 10;
  return `$${(value / 100).toFixed(2)}`;
}

function raceIdentity(race: { date: string; track: string; raceNumber: number | null }): string {
  return `${race.date.slice(0, 10)}|${race.track.trim().replace(/\s+/g, " ").toLowerCase()}|${race.raceNumber ?? ""}`;
}

export type HistorySplitRow = {
  label: string;
  starts: number;
  wins: number;
  places: number;
  winRate: number;
  placeRate: number;
};

function settledStarts(races: HorseHistoryRace[]): HorseHistoryRace[] {
  return races.filter((race) => race.status !== "scratched" && race.status !== "entered" && (race.finish != null || race.status === "finished"));
}

function addSplit(map: Map<string, HistorySplitRow>, label: string, race: HorseHistoryRace) {
  const shown = label.trim();
  if (!shown) return;
  const key = shown.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const current = map.get(key) ?? { label: shown, starts: 0, wins: 0, places: 0, winRate: 0, placeRate: 0 };
  current.starts += 1;
  if (race.finish === 1) current.wins += 1;
  if (race.finish != null && race.finish <= 3) current.places += 1;
  if (shown.length > current.label.length) current.label = shown;
  map.set(key, current);
}

function finishSplits(map: Map<string, HistorySplitRow>): HistorySplitRow[] {
  return [...map.values()].map((row) => ({
    ...row,
    winRate: row.starts ? row.wins / row.starts : 0,
    placeRate: row.starts ? row.places / row.starts : 0,
  }));
}

function nameTokens(name: string): string[] {
  return name.trim().split(/\s+/).filter(Boolean);
}

function sameFirstLast(left: string[], right: string[]): boolean {
  if (left.length < 2 || right.length < 2) return false;
  return left[0].toLowerCase() === right[0].toLowerCase() && left[left.length - 1].toLowerCase() === right[right.length - 1].toLowerCase();
}

function tokenSubset(inner: string[], outer: string[]): boolean {
  const have = new Set(outer.map((token) => token.toLowerCase()));
  return inner.every((token) => have.has(token.toLowerCase()));
}

/** When one jockey name is the other plus a middle name, keep the fuller name. */
export function fullerPersonName(name: string, names: readonly string[]): string {
  const raw = name.trim();
  if (!raw) return "";
  const mine = nameTokens(raw);
  let best = raw;
  for (const candidate of names) {
    const other = candidate.trim();
    if (!other) continue;
    const theirs = nameTokens(other);
    if (!sameFirstLast(mine, theirs)) continue;
    if (!tokenSubset(mine, theirs) && !tokenSubset(theirs, mine)) continue;
    if (theirs.length > nameTokens(best).length || (theirs.length === nameTokens(best).length && other.length > best.length)) best = other;
  }
  return best;
}

/** Career splits from a settled list of past races. Place rate counts a top-three finish. */
export function splitsFromRaces(races: HorseHistoryRace[], knownNames: readonly string[] = []): {
  distances: HistorySplitRow[];
  tracks: HistorySplitRow[];
  conditions: HistorySplitRow[];
  jockeys: HistorySplitRow[];
} {
  const starts = settledStarts(races);
  const names = [...starts.map((race) => race.jockey), ...knownNames].filter(Boolean);
  const distances = new Map<string, HistorySplitRow>();
  const tracks = new Map<string, HistorySplitRow>();
  const conditions = new Map<string, HistorySplitRow>();
  const jockeys = new Map<string, HistorySplitRow>();
  for (const race of starts) {
    addSplit(distances, displayDistance(race.distance) || race.distance, race);
    addSplit(tracks, race.track, race);
    addSplit(conditions, race.condition ? displaySurfaceName(race.condition) : "", race);
    addSplit(jockeys, fullerPersonName(race.jockey, names), race);
  }
  return {
    distances: finishSplits(distances),
    tracks: finishSplits(tracks),
    conditions: finishSplits(conditions),
    jockeys: finishSplits(jockeys),
  };
}

export function pastRaces(history: HorseHistory | null): HorseHistoryRace[] {
  const seen = new Set<string>();
  const rows: HorseHistoryRace[] = [];
  for (const race of history?.races ?? []) {
    if (race.status === "entered") continue;
    const key = raceIdentity(race);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(race);
  }
  return rows;
}

function stillOpen(date: string | null | undefined, today = zoneDateInput()): boolean {
  const day = (date ?? "").slice(0, 10);
  return !day || day >= today;
}

export function enteredRaces(history: HorseHistory | null): HorseHistoryRace[] {
  const finished = new Set(pastRaces(history).map(raceIdentity));
  return (history?.races ?? []).filter((race) => race.status === "entered" && !finished.has(raceIdentity(race)) && stillOpen(race.date));
}

export function openUpcoming(history: HorseHistory | null): HorseHistory["upcoming"] {
  const upcoming = history?.upcoming ?? null;
  if (!upcoming) return null;
  const finished = new Set(pastRaces(history).map(raceIdentity));
  if (finished.has(raceIdentity(upcoming))) return null;
  if (!stillOpen(upcoming.date)) return null;
  return upcoming;
}

export function raceHasResult(
  history: HorseHistory | null,
  date: string | null | undefined,
  track: string | null | undefined,
  raceNumber: number | null | undefined,
): boolean {
  const key = `${(date ?? "").slice(0, 10)}|${(track ?? "").trim().replace(/\s+/g, " ").toLowerCase()}|${raceNumber ?? ""}`;
  return pastRaces(history).some((race) => raceIdentity(race) === key);
}

export function logLabel(count: number | null): string {
  if (count == null || count === 0) return "";
  return `${count} ${count === 1 ? "race" : "races"} in the log`;
}

/** When the career start count and the listed finished races disagree, say so in one line. */
export function startsLogNote(starts: string | number | null | undefined, listedStarts: number): string {
  const career = typeof starts === "number" ? starts : Number(String(starts ?? "").replace(/,/g, ""));
  if (!Number.isFinite(career) || career <= 0 || listedStarts === career) return "";
  if (listedStarts === 0) return `Career record: ${career} ${career === 1 ? "start" : "starts"}. No finished races are listed in the log yet.`;
  return `Career record: ${career} ${career === 1 ? "start" : "starts"}. The race log lists ${listedStarts} finished ${listedStarts === 1 ? "race" : "races"}.`;
}

export function careerRaceCount(history: HorseHistory | null): number {
  return pastRaces(history).length;
}

/** Finished, non-scratched races. Scratches stay in the log and do not count as starts. */
export function isCareerStart(race: HorseHistoryRace): boolean {
  if (race.status === "scratched" || race.status === "entered") return false;
  return race.status === "finished" || race.finish != null;
}

export function careerStartCount(history: HorseHistory | null): number {
  return pastRaces(history).filter(isCareerStart).length;
}

/** Claim Game stores career as `17 sts: 3-1-2`. */
export function parseClaimCareerRecord(value: unknown, earningsUsd?: unknown): ClaimCareerRecord | null {
  const record = text(value);
  const match = record.match(/(\d+)\s*(?:sts?|starts?)\s*:?\s*(\d+)\s*-\s*(\d+)\s*-\s*(\d+)/i);
  if (!match) return null;
  const earnings = earningsLabel({ earningsUsd, earnings: earningsUsd });
  return {
    starts: Number(match[1]),
    wins: Number(match[2]),
    places: Number(match[3]),
    shows: Number(match[4]),
    earnings,
    record,
  };
}

export function parseClaimCareerFromBody(body: unknown): ClaimCareerRecord | null {
  const root = rec(body);
  if (!root || root.stored !== true) return null;
  const entries = list(root.entries);
  for (const entry of entries) {
    const row = rec(entry);
    if (!row) continue;
    const parsed = parseClaimCareerRecord(row.record, row.earningsUsd ?? row.earnings_usd);
    if (parsed) return parsed;
  }
  return parseClaimCareerRecord(root.record, root.earningsUsd ?? root.earnings_usd);
}

function emptyEarnings(value: string | null): boolean {
  if (!value) return true;
  return /^\$?0(?:\.0+)?$/.test(value.replace(/,/g, ""));
}

function finishedStarts(history: HorseHistory | null): { starts: number; wins: number; places: number } | null {
  const ran = pastRaces(history).filter((race) => race.status !== "scratched" && race.finish != null);
  if (!ran.length) return null;
  return {
    starts: ran.length,
    wins: ran.filter((race) => race.finish === 1).length,
    places: ran.filter((race) => race.finish != null && race.finish <= 3).length,
  };
}

function finishedRecord(history: HorseHistory | null): { starts: number; wins: number; places: number; shows: number } | null {
  const ran = pastRaces(history).filter((race) => race.status !== "scratched" && race.finish != null);
  if (!ran.length) return null;
  return {
    starts: ran.length,
    wins: ran.filter((race) => race.finish === 1).length,
    places: ran.filter((race) => race.finish === 2).length,
    shows: ran.filter((race) => race.finish === 3).length,
  };
}

function profileCareerStats(history: HorseHistory | null): HorseCareerStats | null {
  const career = history?.profile?.career;
  if (!career) return null;
  if (career.starts == null && career.wins == null && career.places == null && career.shows == null && career.earnings == null) return null;
  return {
    starts: career.starts,
    wins: career.wins,
    places: career.places,
    shows: career.shows,
    earnings: career.earnings != null ? money(Math.round(career.earnings * 100)) : null,
  };
}

function fullerCareer(left: HorseCareerStats | null, right: HorseCareerStats | null): HorseCareerStats | null {
  if (!left) return right;
  if (!right) return left;
  return (right.starts ?? -1) > (left.starts ?? -1) ? right : left;
}

/** Fullest stored career among history, share, and the stored profile summary. */
export function resolvedCareerStats(
  horse: { careerStats: HorseCareerStats | null },
  history: HorseHistory | null,
): HorseCareerStats | null {
  return fullerCareer(fullerCareer(history?.careerStats ?? null, horse.careerStats), profileCareerStats(history));
}

export type StoredCareerRecord = {
  starts: number | null;
  wins: number | null;
  places: number | null;
  shows: number | null;
  earnings: string | null;
  source: "claim" | "career" | "log" | "window" | null;
};

/**
 * One career record for the header and the stored-profile summary.
 * A short log must not replace a fuller career. A newer public log can replace a shorter stored career.
 */
export function resolveStoredCareerRecord(
  horse: {
    starts: number | null;
    wins: number | null;
    places?: number | null;
    earnings: string | null;
    statsWindow: StatsWindow | null;
    careerStats: HorseCareerStats | null;
  },
  history: HorseHistory | null,
  claim: ClaimCareerRecord | null = null,
  options?: { preferLoadedHistory?: boolean },
): StoredCareerRecord {
  const career = resolvedCareerStats(horse, history);
  const fromRaces = finishedStarts(history);
  const logRecord = finishedRecord(history);
  const window = history?.statsWindow ?? horse.statsWindow;
  const loadedStarts = options?.preferLoadedHistory && history ? careerStartCount(history) : 0;
  const careerStarts = career?.starts ?? null;
  const claimStarts = claim?.starts ?? null;
  const logBeatsCareer = loadedStarts > 0 && loadedStarts >= (careerStarts ?? 0) && loadedStarts >= (claimStarts ?? 0);
  const source: StoredCareerRecord["source"] = logBeatsCareer
    ? "log"
    : claim
      ? "claim"
      : careerStarts != null
        ? "career"
        : fromRaces
          ? "log"
          : window === "career" || window === "30-day"
            ? "window"
            : null;
  if (source === "claim" && claim) {
    return { starts: claim.starts, wins: claim.wins, places: claim.places, shows: claim.shows, earnings: claim.earnings, source };
  }
  if (source === "career") {
    return {
      starts: careerStarts,
      wins: career?.wins ?? null,
      places: career?.places ?? null,
      shows: career?.shows ?? null,
      earnings: career?.earnings ?? horse.earnings,
      source,
    };
  }
  if (source === "log") {
    return {
      starts: loadedStarts > 0 ? loadedStarts : fromRaces?.starts ?? null,
      wins: logRecord?.wins ?? fromRaces?.wins ?? null,
      places: logRecord?.places ?? null,
      shows: logRecord?.shows ?? null,
      earnings: career?.earnings ?? horse.earnings,
      source,
    };
  }
  if (source === "window") {
    return {
      starts: horse.starts,
      wins: horse.wins,
      places: horse.places ?? null,
      shows: null,
      earnings: horse.earnings,
      source,
    };
  }
  return { starts: null, wins: null, places: null, shows: null, earnings: career?.earnings ?? horse.earnings, source: null };
}

/** Rewrite a stale "Stored career: N starts" clause so the family summary matches the displayed record. */
export function reconcileFamilySummary(summary: string, career: Pick<StoredCareerRecord, "starts" | "wins" | "places" | "shows" | "earnings">): string {
  const textSummary = summary.trim();
  if (!textSummary || career.starts == null) return textSummary;
  const record = `${career.wins ?? 0}-${career.places ?? 0}-${career.shows ?? 0}`;
  const earnings = career.earnings ? `, ${career.earnings}` : "";
  const replacement = `Career: ${career.starts} start${career.starts === 1 ? "" : "s"}, ${record}${earnings}.`;
  if (/Stored career:\s*\d+\s*starts?/i.test(textSummary)) {
    return textSummary.replace(/Stored career:\s*\d+\s*starts?(?:,\s*\d+\s*-\s*\d+\s*-\s*\d+)?(?:,\s*\$[\d,]+)?\.?/i, replacement);
  }
  return textSummary;
}

/** Current trainer from the latest race, then history or share, then the stored profile. */
export function currentTrainerName(horseTrainer: string, history: HorseHistory | null): string {
  const upcoming = enteredRaces(history)[0];
  const last = pastRaces(history).find((race) => race.trainer.trim());
  return (
    upcoming?.trainer.trim() ||
    last?.trainer.trim() ||
    history?.trainer.trim() ||
    horseTrainer.trim() ||
    history?.profile?.trainer.trim() ||
    ""
  );
}

function shownCount(value: number | null): string {
  return value == null ? "Not on file" : value.toLocaleString("en-US");
}

function shownMoney(value: string | null): string {
  return !value || emptyEarnings(value) ? "Not on file" : value;
}

/**
 * Header Starts / Wins / Places / Earnings.
 * One source for the whole record: Claim Game career, then a stored career that is at least
 * as complete as the race log, then the loaded race log, then the share window.
 * A short stored log must not replace a fuller career, or Starts and Wins disagree.
 * Missing figures say Not on file.
 */
export function resolveHeaderStats(
  horse: {
    starts: number | null;
    wins: number | null;
    places?: number | null;
    earnings: string | null;
    statsWindow: StatsWindow | null;
    careerStats: HorseCareerStats | null;
  },
  history: HorseHistory | null,
  claim: ClaimCareerRecord | null = null,
  options?: { preferLoadedHistory?: boolean },
): { starts: string; wins: string; places: string; earnings: string; logCount: number | null; source: "claim" | "career" | "log" | "window" | null } {
  const career = resolvedCareerStats(horse, history);
  const fromRaces = finishedStarts(history);
  const window = history?.statsWindow ?? horse.statsWindow;
  const claimTop3 = claim ? claim.wins + claim.places + claim.shows : null;
  const record = resolveStoredCareerRecord(horse, history, claim, options);
  const source = record.source;
  const starts = record.starts;
  const wins = record.wins;
  const places =
    source === "claim"
      ? claimTop3
      : source === "career"
        ? careerTop3(career)
        : source === "log"
          ? fromRaces?.places ?? null
          : source === "window"
            ? horse.places ?? null
            : null;
  const earnings = record.earnings;
  const logCount = history ? pastRaces(history).length : null;
  const usableStarts = starts === 0 && !claim && !career && !fromRaces && window !== "career" && window !== "30-day" ? null : starts;
  const usableWins = wins === 0 && usableStarts == null ? null : wins;
  return {
    starts: shownCount(usableStarts),
    wins: shownCount(usableWins),
    places: shownCount(places === 0 && usableStarts == null ? null : places),
    earnings: shownMoney(earnings),
    logCount,
    source: usableStarts == null && usableWins == null ? null : source,
  };
}

/** Career `places` is second-place finishes when `shows` is also stored. Top 3 is wins plus those finishes. */
function careerTop3(career: HorseCareerStats | null): number | null {
  if (!career) return null;
  if (career.wins != null && career.places != null && career.shows != null) return career.wins + career.places + career.shows;
  return career.places;
}

/** Short label for the record shown in the header. */
export function careerSourceLabel(source: "claim" | "career" | "log" | "window" | null, _logCount?: number | null, _starts?: string) {
  if (source === "claim") return "Career from the claiming record";
  if (source === "career") {
    return "Career from Stayblz Racing Data";
  }
  if (source === "log") return "Counted from the stored race log";
  if (source === "window") return "From the recent racing window";
  return "";
}

export function finishField(race: HorseHistoryRace): string {
  if (race.finish == null && race.field == null) return "";
  if (race.finish != null && race.field != null) return `${race.finish} / ${race.field}`;
  if (race.finish != null) return String(race.finish);
  return `Field ${race.field}`;
}

/** Compact Equibase-style finish, such as `3/12`. Missing pieces stay blank so the table can show —. */
export function finishCompact(race: HorseHistoryRace): string {
  if (race.status === "scratched") return "SCR";
  if (race.finish != null && race.field != null) return `${race.finish}/${race.field}`;
  if (race.finish != null) return String(race.finish);
  if (race.field != null) return `—/${race.field}`;
  return "";
}

function ordinalPlace(n: number): string {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** Spoken finish for a race card, such as `Finished 5th of 7`. */
export function finishSpoken(race: HorseHistoryRace): string {
  if (race.status === "scratched") return "Scratched";
  if (race.finish != null && race.field != null) return `Finished ${ordinalPlace(race.finish)} of ${race.field}`;
  if (race.finish != null) return `Finished ${ordinalPlace(race.finish)}`;
  if (race.field != null) return `Field of ${race.field}`;
  return "";
}

export function raceTypeLabel(race: HorseHistoryRace): string {
  const label = race.raceType || race.raceClass;
  if (!label) return "";
  if (race.raceNumber != null && new RegExp(`^race\\s+${race.raceNumber}$`, "i").test(label.trim())) return "";
  return label;
}

export function tripLabel(race: HorseHistoryRace, distance = race.distance): string {
  const dist = distance.trim();
  const surface = race.surface.trim();
  const condition = race.condition.trim();
  const surfaceShown = surface && surface.toLowerCase() !== condition.toLowerCase() ? displaySurfaceName(surface) : "";
  const head = [dist, surfaceShown].filter(Boolean).join(" ");
  return [head, condition ? condition.charAt(0).toUpperCase() + condition.slice(1) : ""].filter(Boolean).join(" · ");
}

export function timeFigLabel(race: HorseHistoryRace): string {
  const time = race.finalTime || race.winnerTime;
  const fig = race.rating;
  if (time && fig) return `${time} · ${fig}`;
  return time || fig;
}

