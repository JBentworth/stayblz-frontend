import { asRaceClass, pointBreakdown } from "./points";
import type {
  ChallengeBadge,
  ChallengeDivision,
  HorseChallengeProfile,
  JockeySilk,
  LastRace,
  LeaderboardHorse,
  LeaderboardResponse,
  MyBarnStanding,
  NominationStatus,
  PoolSummary,
  RaceLogEntry,
} from "./types";
import { CHALLENGE_BADGES, isChallengeDivision } from "./types";

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  if (value === "false" || value === 0 || value === "0") return false;
  return fallback;
}

function pick(row: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return row[key];
  }
  return undefined;
}

function parseSilk(value: unknown): JockeySilk {
  const row = rec(value);
  const pattern = str(pick(row, "pattern"), "solid");
  const allowed = pattern === "halves" || pattern === "stripes" || pattern === "sash" || pattern === "hoops" ? pattern : "solid";
  return {
    primary: str(pick(row, "primary"), "#38BDF8"),
    secondary: str(pick(row, "secondary"), "#F8FAFC"),
    pattern: allowed,
  };
}

function parseLastRace(value: unknown): LastRace | null {
  if (!value || typeof value !== "object") return null;
  const row = rec(value);
  const track_name = str(pick(row, "track_name", "trackName", "track"));
  if (!track_name && !str(pick(row, "track_code", "trackCode"))) return null;
  return {
    track_code: str(pick(row, "track_code", "trackCode")),
    track_name: track_name || str(pick(row, "track_code", "trackCode")),
    race_date: str(pick(row, "race_date", "raceDate", "date")),
    race_class: str(pick(row, "race_class", "raceClass", "class")),
    finish_position: num(pick(row, "finish_position", "finishPosition", "finish")),
  };
}

function parseBadges(value: unknown): ChallengeBadge[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item))
    .filter((item): item is ChallengeBadge => (CHALLENGE_BADGES as readonly string[]).includes(item));
}

function parseStatus(value: unknown): NominationStatus {
  const raw = str(value, "eligible");
  if (raw === "pending_reg" || raw === "eligible" || raw === "lapsed" || raw === "late_buy_in") return raw;
  return "eligible";
}

export function parsePoolSummary(body: unknown): PoolSummary {
  const row = rec(body);
  const nested = rec(pick(row, "summary", "data"));
  const src = Object.keys(nested).length ? nested : row;
  return {
    quarter: str(pick(src, "quarter", "quarter_id", "quarterId")),
    quarter_label: str(pick(src, "quarter_label", "quarterLabel")),
    quarter_closes_at: str(pick(src, "quarter_closes_at", "quarterClosesAt", "closes_at")),
    days_remaining: num(pick(src, "days_remaining", "daysRemaining")),
    gross_inflows: num(pick(src, "gross_inflows", "grossInflows")),
    bonus_pool: num(pick(src, "bonus_pool", "bonusPool")),
    admin_reserve: num(pick(src, "admin_reserve", "adminReserve")),
    purse_pool_split: num(pick(src, "purse_pool_split", "pursePoolSplit"), 70),
    admin_reserve_split: num(pick(src, "admin_reserve_split", "adminReserveSplit"), 30),
    active_stallion_slots: num(pick(src, "active_stallion_slots", "activeStallionSlots", "active_slots")),
    max_stallion_slots: num(pick(src, "max_stallion_slots", "maxStallionSlots"), 60),
  };
}

function parseHorse(value: unknown, index: number): LeaderboardHorse | null {
  const row = rec(value);
  const horse_id = str(pick(row, "horse_id", "horseId", "id"));
  const name = str(pick(row, "name", "horse_name", "horseName"));
  if (!horse_id || !name) return null;
  return {
    horse_id,
    name,
    sire: str(pick(row, "sire", "sire_name", "sireName")),
    dam: str(pick(row, "dam", "dam_name", "damName")),
    rank: num(pick(row, "rank"), index + 1),
    rank_delta: num(pick(row, "rank_delta", "rankDelta")),
    total_points: num(pick(row, "total_points", "totalPoints", "points")),
    starts: num(pick(row, "starts")),
    wins: num(pick(row, "wins")),
    last_race: parseLastRace(pick(row, "last_race", "lastRace")),
    last_win_track: str(pick(row, "last_win_track", "lastWinTrack")) || null,
    badges: parseBadges(pick(row, "badges")),
    projected_payout: num(pick(row, "projected_payout", "projectedPayout")),
    points_to_next_tier: num(pick(row, "points_to_next_tier", "pointsToNextTier")),
    silk: parseSilk(pick(row, "silk", "jockey_silk", "jockeySilk")),
    nomination_status: parseStatus(pick(row, "nomination_status", "nominationStatus", "status")),
    qtr_sustaining_paid: bool(pick(row, "qtr_sustaining_paid", "qtrSustainingPaid", "sustaining_paid"), true),
  };
}

function parseBarn(value: unknown): MyBarnStanding | null {
  if (!value || typeof value !== "object") return null;
  const row = rec(value);
  const horse_id = str(pick(row, "horse_id", "horseId", "id"));
  const name = str(pick(row, "name", "horse_name", "horseName"));
  const divisionRaw = str(pick(row, "division"));
  if (!horse_id || !name || !isChallengeDivision(divisionRaw)) return null;
  return {
    horse_id,
    name,
    rank: num(pick(row, "rank")),
    total_points: num(pick(row, "total_points", "totalPoints")),
    points_needed_for_top_10: num(pick(row, "points_needed_for_top_10", "pointsNeededForTop10")),
    division: divisionRaw,
  };
}

export function parseLeaderboard(body: unknown, fallbackDivision: ChallengeDivision, fallbackQuarter: string): LeaderboardResponse {
  const row = rec(body);
  const nested = rec(pick(row, "leaderboard", "data"));
  const src = Object.keys(nested).length ? nested : row;
  const divisionRaw = str(pick(src, "division"), fallbackDivision);
  const division = isChallengeDivision(divisionRaw) ? divisionRaw : fallbackDivision;
  const list = pick(src, "horses", "entries", "rows");
  const horses = Array.isArray(list) ? list.map(parseHorse).filter((horse): horse is LeaderboardHorse => !!horse) : [];
  return {
    quarter: str(pick(src, "quarter", "quarter_id", "quarterId"), fallbackQuarter),
    division,
    horses,
    my_barn: parseBarn(pick(src, "my_barn", "myBarn")),
  };
}

function parseRace(value: unknown, index: number): RaceLogEntry | null {
  const row = rec(value);
  const track_name = str(pick(row, "track_name", "trackName", "track"));
  const race_date = str(pick(row, "race_date", "raceDate", "date"));
  if (!track_name && !race_date) return null;
  const finish = num(pick(row, "finish_position", "finishPosition", "finish"));
  const field = num(pick(row, "field_size", "fieldSize"), 10);
  const raceClass = asRaceClass(str(pick(row, "race_class", "raceClass", "class"), "Maiden"));
  const awarded = num(pick(row, "points_awarded", "pointsAwarded", "points"));
  return {
    id: str(pick(row, "id"), `race-${index + 1}`),
    track_code: str(pick(row, "track_code", "trackCode")),
    track_name: track_name || str(pick(row, "track_code", "trackCode")),
    race_date,
    race_class: raceClass,
    finish_position: finish,
    field_size: field,
    official_earnings: num(pick(row, "official_earnings", "officialEarnings", "earnings")),
    speed_index: pick(row, "speed_index", "speedIndex") == null ? null : num(pick(row, "speed_index", "speedIndex")),
    points_awarded: awarded,
    base_points: num(pick(row, "base_points", "basePoints")),
    class_multiplier: num(pick(row, "class_multiplier", "classMultiplier"), 1),
    field_bonus: num(pick(row, "field_bonus", "fieldBonus")),
    breakdown: str(pick(row, "breakdown")) || pointBreakdown({ finish, raceClass, fieldSize: field, awarded }),
    chart_pdf_url: str(pick(row, "chart_pdf_url", "chartPdfUrl")) || null,
    replay_url: str(pick(row, "replay_url", "replayUrl", "hls_url", "hlsUrl")) || null,
    is_disqualified: bool(pick(row, "is_disqualified", "isDisqualified")),
    counted: bool(pick(row, "counted"), awarded > 0),
  };
}

export function parseHorseProfile(body: unknown, fallbackQuarter: string): HorseChallengeProfile | null {
  const row = rec(body);
  const nested = rec(pick(row, "horse", "profile", "data"));
  const src = Object.keys(nested).length ? nested : row;
  const horse_id = str(pick(src, "horse_id", "horseId", "id"));
  const name = str(pick(src, "name", "horse_name", "horseName"));
  const divisionRaw = str(pick(src, "division"));
  if (!horse_id || !name || !isChallengeDivision(divisionRaw)) return null;
  const racesRaw = pick(src, "races", "race_log", "raceLog");
  const races = Array.isArray(racesRaw) ? racesRaw.map(parseRace).filter((race): race is RaceLogEntry => !!race) : [];
  return {
    horse_id,
    name,
    sire: str(pick(src, "sire")),
    dam: str(pick(src, "dam")),
    quarter: str(pick(src, "quarter"), fallbackQuarter),
    division: divisionRaw,
    rank: pick(src, "rank") == null ? null : num(pick(src, "rank")),
    total_points: num(pick(src, "total_points", "totalPoints")),
    starts: num(pick(src, "starts"), races.length),
    wins: num(pick(src, "wins")),
    badges: parseBadges(pick(src, "badges")),
    projected_payout: num(pick(src, "projected_payout", "projectedPayout")),
    points_to_next_tier: num(pick(src, "points_to_next_tier", "pointsToNextTier")),
    silk: parseSilk(pick(src, "silk")),
    nomination_status: parseStatus(pick(src, "nomination_status", "nominationStatus", "status")),
    qtr_sustaining_paid: bool(pick(src, "qtr_sustaining_paid", "qtrSustainingPaid"), true),
    races,
  };
}
