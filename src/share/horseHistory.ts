/**
 * Public race-data horse history and career figures.
 * GET /api/public/racing-horses/history?code=&name=
 * Missing routes and network failures stay empty so /h/ff_… still renders.
 */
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
  odds?: string;
  weight?: string;
};

export type EntryCardFacts = {
  distance?: string | null;
  surface?: string | null;
  raceClass?: string | null;
  purse?: string | null;
  claimingPrice?: string | null;
  fieldSize?: number | string | null;
  jockey?: string | null;
  trainer?: string | null;
  post?: string | null;
  morningLine?: string | null;
  odds?: string | null;
  weight?: string | null;
  track?: string | null;
  raceDate?: string | null;
  raceNumber?: number | null;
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
  damSire: string;
  age: string;
  foalYear: number | null;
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
  const earnings = earningsLabel({
    earningsCents: pick(row, ["earningsCents", "earnings_cents"]),
    earnings: pick(row, ["earnings", "earningsUsd", "earnings_usd"]),
    earningsUsd: pick(row, ["earningsUsd", "earnings_usd"]),
  });
  if (starts == null && wins == null && places == null && !earnings) return null;
  return { starts, wins, places, earnings };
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

function surfaceAndCondition(row: Record<string, unknown>): { surface: string; condition: string } {
  const surface = text(pick(row, ["surface", "trackSurface", "track_surface"]));
  const condition = text(pick(row, ["condition", "trackCondition", "track_condition", "going"]));
  if (!condition && surface && TRACK_CONDITIONS.test(surface)) return { surface, condition: surface };
  return { surface, condition };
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
  const track = text(pick(row, ["track", "trackName", "track_name"]));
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
    raceClass: text(pick(row, ["class", "raceClass", "race_class", "raceName", "race_name"])),
    purse: moneyField(row, ["purse", "purseAmount", "purseUsd", "purse_usd"], ["purseCents", "purse_cents"]),
    claimingPrice: moneyField(row, ["claimingPrice", "claiming_price"], ["claimingPriceCents", "claiming_price_cents"]),
    fieldSize: num(pick(row, ["field", "fieldSize", "field_size", "runners"])),
    odds: oddsField(pick(row, ["odds", "morningLine", "morning_line", "mlOdds", "ml_odds"])),
    weight: figureField(pick(row, ["weight", "weightLbs", "weight_lbs"])),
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
  const track = text(pick(row, ["track", "trackName", "track_name"]));
  const raceNumber = num(pick(row, ["raceNumber", "race_number", "race"]));
  if (!date && !track && raceNumber == null) return null;
  const finish = num(pick(row, ["finish", "position", "finishPosition", "finish_position", "place"]));
  const raceClass = text(pick(row, ["class", "raceClass", "race_class", "raceName", "race_name"]));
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
    claimingPrice: moneyField(row, ["claimingPrice", "claiming_price", "claim"], ["claimingPriceCents", "claiming_price_cents"]),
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
  };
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
          raceClass: openEntered.raceClass,
          purse: openEntered.purse,
          claimingPrice: openEntered.claimingPrice,
          fieldSize: openEntered.field,
          odds: openEntered.odds,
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
    damSire:
      text(pick(horse, ["damSire", "dam_sire", "broodmareSire"])) ||
      text(pick(root, ["damSire", "dam_sire", "broodmareSire"])),
    age: text(pick(horse, ["age"])) || text(pick(root, ["age"])),
    foalYear: num(pick(horse, ["foalYear", "foaledYear", "foaled_year"])) ?? num(pick(root, ["foalYear", "foaledYear", "foaled_year"])),
  };
}

function knownText(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim() : "";
}

function fillKnown(current: string | undefined, ...fallbacks: unknown[]): string {
  const kept = knownText(current);
  if (kept) return kept;
  for (const value of fallbacks) {
    const next = knownText(value);
    if (next) return next;
  }
  return "";
}

function fillCount(current: number | null | undefined, ...fallbacks: unknown[]): number | null {
  if (typeof current === "number" && Number.isFinite(current) && current > 0) return current;
  for (const value of fallbacks) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value)) && Number(value) > 0) return Number(value);
  }
  return current ?? null;
}

/** Keep history values when they are present, and fill blanks from the entered race or the loaded race card. */
export function mergeEnteredEntry(
  entry: HorseHistoryEntry,
  race?: HorseHistoryRace | null,
  card?: EntryCardFacts | null,
): HorseHistoryEntry {
  return {
    ...entry,
    date: fillKnown(entry.date, race?.date, card?.raceDate),
    track: fillKnown(entry.track, race?.track, card?.track),
    raceNumber: entry.raceNumber ?? race?.raceNumber ?? card?.raceNumber ?? null,
    distance: fillKnown(entry.distance, race?.distance, card?.distance),
    surface: fillKnown(entry.surface, race?.surface, card?.surface),
    post: fillKnown(entry.post, card?.post),
    jockey: fillKnown(entry.jockey, race?.jockey, card?.jockey),
    trainer: fillKnown(entry.trainer, race?.trainer, card?.trainer),
    raceClass: fillKnown(entry.raceClass, race?.raceClass, card?.raceClass),
    purse: fillKnown(entry.purse, race?.purse, card?.purse),
    claimingPrice: fillKnown(entry.claimingPrice, race?.claimingPrice, card?.claimingPrice),
    fieldSize: fillCount(entry.fieldSize, race?.field, card?.fieldSize),
    odds: fillKnown(entry.odds, race?.odds, card?.morningLine, card?.odds),
    weight: fillKnown(entry.weight, card?.weight),
  };
}

export function entryFromRace(race: HorseHistoryRace, card?: EntryCardFacts | null): HorseHistoryEntry {
  return mergeEnteredEntry(
    {
      status: race.status === "scratched" ? "Scratched" : "Entered",
      date: race.date,
      track: race.track,
      raceNumber: race.raceNumber,
      distance: race.distance,
      surface: race.surface,
      post: "",
      jockey: race.jockey,
      trainer: race.trainer,
      raceClass: race.raceClass,
      purse: race.purse,
      claimingPrice: race.claimingPrice,
      fieldSize: race.field,
      odds: race.odds,
    },
    race,
    card,
  );
}

function parseHistorySources(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const sources: string[] = [];
  for (const item of value) {
    const source = text(item);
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

export function enteredRaces(history: HorseHistory | null): HorseHistoryRace[] {
  const finished = new Set(pastRaces(history).map(raceIdentity));
  return (history?.races ?? []).filter((race) => race.status === "entered" && !finished.has(raceIdentity(race)));
}

export function openUpcoming(history: HorseHistory | null): HorseHistory["upcoming"] {
  const upcoming = history?.upcoming ?? null;
  if (!upcoming) return null;
  const finished = new Set(pastRaces(history).map(raceIdentity));
  if (finished.has(raceIdentity(upcoming))) return null;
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

export function careerRaceCount(history: HorseHistory | null): number {
  return pastRaces(history).length;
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

function shownCount(value: number | null): string {
  return value == null ? "Not on file" : value.toLocaleString("en-US");
}

function shownMoney(value: string | null): string {
  return !value || emptyEarnings(value) ? "Not on file" : value;
}

/**
 * Header Starts / Wins / Places / Earnings.
 * Prefer the fullest career record on file: Claim Game career, then stored history career,
 * then finished races in that same history, then the share window. Missing figures say Not on file.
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
): { starts: string; wins: string; places: string; earnings: string; logCount: number | null } {
  const career = history?.careerStats ?? horse.careerStats;
  const fromRaces = finishedStarts(history);
  const window = history?.statsWindow ?? horse.statsWindow;
  const claimTop3 = claim ? claim.wins + claim.places + claim.shows : null;
  const loadedStarts = options?.preferLoadedHistory && history ? pastRaces(history).length : 0;
  const starts =
    (loadedStarts > 0 ? loadedStarts : null) ??
    claim?.starts ??
    career?.starts ??
    fromRaces?.starts ??
    (window === "career" || window === "30-day" ? horse.starts : null);
  const wins =
    claim?.wins ??
    career?.wins ??
    fromRaces?.wins ??
    (window === "career" || window === "30-day" ? horse.wins : null);
  const places =
    (claim ? claimTop3 : null) ??
    career?.places ??
    fromRaces?.places ??
    (window === "career" || window === "30-day" ? horse.places ?? null : null);
  const earnings = claim?.earnings ?? career?.earnings ?? horse.earnings;
  const logCount = history ? pastRaces(history).length : null;
  const usableStarts = starts === 0 && !claim && !career && !fromRaces && window !== "career" && window !== "30-day" ? null : starts;
  const usableWins = wins === 0 && usableStarts == null ? null : wins;
  return {
    starts: shownCount(usableStarts),
    wins: shownCount(usableWins),
    places: shownCount(places === 0 && usableStarts == null ? null : places),
    earnings: shownMoney(earnings),
    logCount,
  };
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
  return race.raceType || race.raceClass;
}

export function tripLabel(race: HorseHistoryRace, distance = race.distance): string {
  const dist = distance.trim();
  const surface = race.surface.trim();
  const condition = race.condition.trim();
  const surfaceShown = surface && surface.toLowerCase() !== condition.toLowerCase() ? surface.charAt(0).toUpperCase() + surface.slice(1) : "";
  const head = [dist, surfaceShown].filter(Boolean).join(" ");
  return [head, condition ? condition.charAt(0).toUpperCase() + condition.slice(1) : ""].filter(Boolean).join(" · ");
}

export function timeFigLabel(race: HorseHistoryRace): string {
  const time = race.finalTime || race.winnerTime;
  const fig = race.rating;
  if (time && fig) return `${time} · ${fig}`;
  return time || fig;
}

