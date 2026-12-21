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
};

export type HorseRaceStatus = "finished" | "entered" | "scratched" | "unplaced" | "";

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
  condition: string;
  raceClass: string;
  jockey: string;
  trainer: string;
  purse: string;
  claimingPrice: string;
  earnings: string;
  postPosition: number | null;
  program: string;
  video: HorseRaceVideo | null;
};

export type HorseHistory = {
  statsWindow: StatsWindow | null;
  careerStats: HorseCareerStats | null;
  photo: HorsePhoto | null;
  upcoming: HorseHistoryEntry | null;
  races: HorseHistoryRace[];
  videoCoverageNote: string;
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
  };
}

function raceStatus(row: Record<string, unknown>, finish: number | null): HorseRaceStatus {
  if (row.scratched === true || row.scratch === true) return "scratched";
  const status = text(pick(row, ["status", "raceStatus", "race_status"])).toLowerCase();
  if (status.includes("scratch")) return "scratched";
  if (status.includes("unplaced")) return "unplaced";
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
  return {
    id: text(pick(row, ["id", "raceId", "race_id"])) || `${date}-${track}-${raceNumber ?? index}`,
    date,
    track: displayTrackName(track),
    raceNumber,
    status: raceStatus(row, finish),
    finish,
    field: knownField(num(pick(row, ["field", "fieldSize", "field_size", "runners"]))),
    distance: text(pick(row, ["distance", "distanceLabel", "distance_label"])),
    surface: text(pick(row, ["surface"])),
    condition: text(pick(row, ["condition", "trackCondition", "track_condition"])),
    raceClass: text(pick(row, ["class", "raceClass", "race_class", "raceName", "race_name"])),
    jockey: text(pick(row, ["jockey", "jockeyName", "jockey_name"])),
    trainer: text(pick(row, ["trainer", "trainerName", "trainer_name"])),
    purse: moneyField(row, ["purse", "purseAmount", "purseUsd", "purse_usd"], ["purseCents", "purse_cents"]),
    claimingPrice: moneyField(row, ["claimingPrice", "claiming_price", "claim"], ["claimingPriceCents", "claiming_price_cents"]),
    earnings: moneyField(row, ["earnings", "earningsUsd", "earnings_usd"], ["earningsCents", "earnings_cents"]),
    postPosition: num(pick(row, ["postPosition", "post_position", "barrier"])),
    program: text(pick(row, ["program", "programNumber", "program_number"])),
    video: parseRaceVideo(row.video ?? row.replay, raceNumber),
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
  };
}

function raceTrackKey(track: string): string {
  return track
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(race course|racecourse|racing course|race track|racetrack)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** One public name per track. "Mahoning Valley Race Course" and "Mahoning Valley" are the same track. */
export function displayTrackName(track: string): string {
  const trimmed = track.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  const key = raceTrackKey(trimmed);
  if (key === "mahoning valley") return "Mahoning Valley";
  if (key === "los alamitos") return "Los Alamitos";
  return trimmed.replace(/\s+(Race Course|Racecourse|Racing Course|Race Track|Racetrack)$/i, "").trim() || trimmed;
}

function knownField(value: number | null): number | null {
  return value != null && value > 0 ? value : null;
}

function ordinal(value: number): string {
  const mod100 = value % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? "th" : value % 10 === 1 ? "st" : value % 10 === 2 ? "nd" : value % 10 === 3 ? "rd" : "th";
  return `${value}${suffix}`;
}

function raceIdentity(race: { date: string; track: string; raceNumber: number | null }): string {
  return `${race.date.slice(0, 10)}|${raceTrackKey(race.track)}|${race.raceNumber ?? ""}`;
}

function richerRace(keep: HorseHistoryRace, extra: HorseHistoryRace): HorseHistoryRace {
  return {
    ...keep,
    track: displayTrackName(keep.track || extra.track),
    finish: keep.finish ?? extra.finish,
    field: knownField(keep.field) ?? knownField(extra.field),
    distance: keep.distance || extra.distance,
    surface: keep.surface || extra.surface,
    condition: keep.condition || extra.condition,
    raceClass: keep.raceClass || extra.raceClass,
    jockey: keep.jockey || extra.jockey,
    trainer: keep.trainer || extra.trainer,
    purse: keep.purse || extra.purse,
    claimingPrice: keep.claimingPrice || extra.claimingPrice,
    earnings: keep.earnings || extra.earnings,
    postPosition: keep.postPosition ?? extra.postPosition,
    program: keep.program || extra.program,
    video: keep.video ?? extra.video,
    status: keep.status || extra.status,
  };
}

export function pastRaces(history: HorseHistory | null): HorseHistoryRace[] {
  const byKey = new Map<string, HorseHistoryRace>();
  const order: string[] = [];
  for (const race of history?.races ?? []) {
    if (race.status === "entered") continue;
    const key = raceIdentity(race);
    const current = byKey.get(key);
    if (!current) {
      byKey.set(key, race);
      order.push(key);
      continue;
    }
    byKey.set(key, richerRace(current, race));
  }
  return order.map((key) => {
    const race = byKey.get(key)!;
    return { ...race, track: displayTrackName(race.track), field: knownField(race.field) };
  });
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
): { starts: string; wins: string; places: string; earnings: string; logCount: number | null } {
  const career = history?.careerStats ?? horse.careerStats;
  const fromRaces = finishedStarts(history);
  const window = history?.statsWindow ?? horse.statsWindow;
  const claimTop3 = claim ? claim.wins + claim.places + claim.shows : null;
  const raceRecord = fromRaces && (career?.starts == null || career.starts === 0 || career.starts < fromRaces.starts) ? fromRaces : null;
  const starts =
    claim?.starts ??
    raceRecord?.starts ??
    career?.starts ??
    fromRaces?.starts ??
    (window === "career" || window === "30-day" ? horse.starts : null);
  const wins =
    claim?.wins ??
    raceRecord?.wins ??
    career?.wins ??
    fromRaces?.wins ??
    (window === "career" || window === "30-day" ? horse.wins : null);
  const places =
    (claim ? claimTop3 : null) ??
    raceRecord?.places ??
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
  const field = knownField(race.field);
  if (race.finish == null && field == null) return "";
  if (race.finish != null && field != null) return `${ordinal(race.finish)} of ${field}`;
  if (race.finish != null) return ordinal(race.finish);
  return `Field ${field}`;
}
