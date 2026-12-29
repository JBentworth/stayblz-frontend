/**
 * Claim Game trainer cards, inline track stats, and claim-request copy.
 * Missing backend fields stay blank. Nothing here invents a trainer, a start, or a Stayblz match.
 */
import { fmtDayOrDate } from "../appTime";
import { SHARE_ORIGIN } from "../share/links";

export type TrainerStatBlock = {
  starts: number;
  wins: number;
  places: number;
  winPct: number | null;
  itmPct: number | null;
  claimingStarts: number;
  claimingWins: number;
  classDropStarts: number;
};

export type StayblzTrainerMatch = {
  matched: boolean;
  userId: string;
  profileId: string;
  displayName: string;
  handle: string;
  profilePath: string;
  messagePath: string;
  chatStartPath: string;
  canMessage: boolean;
};

export type TrainerPoolHorse = {
  id: string;
  horseKey: string;
  horseName: string;
  track: string;
  raceNumber: string;
  raceDate: string;
  claimingPrice: number | null;
  horseLink: string;
  profilePath: string;
};

export type TrainerCardPayload = {
  trainer: string;
  requestedTrainer: string;
  track: string;
  matchedTrack: string;
  trackStats: TrainerStatBlock | null;
  overallStats: TrainerStatBlock | null;
  poolHorses: TrainerPoolHorse[];
  stayblz: StayblzTrainerMatch | null;
  updatedAt: string;
};

export type TrackTrainerRow = {
  name: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  contactOnFile: boolean;
  trackStats: TrainerStatBlock | null;
  stayblzMatched: boolean;
  stayblzActive: boolean;
  messageable: boolean;
  stayblz: StayblzTrainerMatch | null;
};

export type TrackTrainersPayload = {
  track: string;
  matchedTrack: string;
  website: string | null;
  updatedAt: string;
  stayblzActiveCount: number;
  trainers: TrackTrainerRow[];
};

export type ClaimRequestHorse = {
  horseName: string;
  track: string;
  raceNumber: string;
  raceDate: string;
  postTime: string;
  postTimeLocal: string;
  postTimeZone: string;
  claimingPrice: number | null;
  claimingLabel: string;
  profilePath: string;
  horseLink: string;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true";
}

function httpsUrl(value: unknown): string | null {
  const raw = text(value);
  if (!/^https:\/\//i.test(raw)) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function sameOriginPath(value: unknown): string {
  const raw = text(value);
  if (!raw) return "";
  if (raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") && !raw.includes("://")) {
    return raw.replace(/([?&])promptFollow=[^&]*&?/g, "$1").replace(/[?&]$/, "").replace(/\?&/, "?");
  }
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "stayblz-app.com") return "";
    return sameOriginPath(`${url.pathname}${url.search}`);
  } catch {
    return "";
  }
}

function money(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits });
}

export function moneyLine(amount: number | null): string {
  return amount == null ? "" : money(amount);
}

const CHAT_START = /^\/api\/messages\/people\/[A-Za-z0-9_-]{1,80}\/chat$/;

export function emptyTrainerStats(): TrainerStatBlock {
  return {
    starts: 0,
    wins: 0,
    places: 0,
    winPct: null,
    itmPct: null,
    claimingStarts: 0,
    claimingWins: 0,
    classDropStarts: 0,
  };
}

export function parseTrainerStats(value: unknown): TrainerStatBlock | null {
  const obj = record(value);
  if (!obj) return null;
  const starts = num(obj.starts);
  const wins = num(obj.wins);
  const places = num(obj.places);
  const claimingStarts = num(obj.claimingStarts ?? obj.claiming_starts);
  const claimingWins = num(obj.claimingWins ?? obj.claiming_wins);
  const classDropStarts = num(obj.classDropStarts ?? obj.class_drop_starts);
  if (starts == null && wins == null && places == null && claimingStarts == null) return null;
  return {
    starts: starts ?? 0,
    wins: wins ?? 0,
    places: places ?? 0,
    winPct: num(obj.winPct ?? obj.win_pct),
    itmPct: num(obj.itmPct ?? obj.itm_pct),
    claimingStarts: claimingStarts ?? 0,
    claimingWins: claimingWins ?? 0,
    classDropStarts: classDropStarts ?? 0,
  };
}

export function parseStayblzMatch(value: unknown): StayblzTrainerMatch | null {
  const obj = record(value);
  if (!obj) return null;
  const userId = text(obj.userId ?? obj.user_id);
  const profileId = text(obj.profileId ?? obj.profile_id) || userId;
  const profilePath = sameOriginPath(obj.profilePath ?? obj.profile_path) || (profileId ? `/community/people/${encodeURIComponent(profileId)}` : "");
  const messagePath = sameOriginPath(obj.messagePath ?? obj.message_path) || profilePath;
  const chatStart = text(obj.chatStartPath ?? obj.chat_start_path);
  const chatStartPath = CHAT_START.test(chatStart) ? chatStart : profileId ? `/api/messages/people/${encodeURIComponent(profileId)}/chat` : "";
  const matched = flag(obj.matched) || Boolean(userId || profileId);
  return {
    matched,
    userId,
    profileId,
    displayName: text(obj.displayName ?? obj.display_name),
    handle: text(obj.handle),
    profilePath,
    messagePath,
    chatStartPath: matched ? chatStartPath : "",
    canMessage: flag(obj.canMessage ?? obj.can_message) && matched && Boolean(chatStartPath || profileId),
  };
}

export function parseInlineTrainerMeta(source: Record<string, unknown>): {
  trainerTrackStats: TrainerStatBlock | null;
  trainerStayblzMatched: boolean;
  trainerStayblz: StayblzTrainerMatch | null;
} {
  const stayblz = parseStayblzMatch(source.trainerStayblz ?? source.trainer_stayblz);
  const matchedFlag = source.trainerStayblzMatched ?? source.trainer_stayblz_matched;
  return {
    trainerTrackStats: parseTrainerStats(source.trainerTrackStats ?? source.trainer_track_stats),
    trainerStayblzMatched: matchedFlag === undefined ? Boolean(stayblz?.matched) : flag(matchedFlag),
    trainerStayblz: stayblz,
  };
}

function parsePoolHorse(value: unknown): TrainerPoolHorse | null {
  const obj = record(value);
  if (!obj) return null;
  const horseName = text(obj.horseName ?? obj.horse_name ?? obj.name);
  if (!horseName) return null;
  const horseKey = text(obj.horseKey ?? obj.horse_key ?? obj.id);
  const profilePath = sameOriginPath(obj.profilePath ?? obj.profile_path) || sameOriginPath(obj.horseLink ?? obj.horse_link);
  const horseLink = text(obj.horseLink ?? obj.horse_link) || (profilePath ? `${SHARE_ORIGIN}${profilePath}` : "");
  const raceNumber = text(obj.raceNumber ?? obj.race_number ?? obj.race);
  return {
    id: text(obj.id) || horseKey || horseName,
    horseKey,
    horseName,
    track: text(obj.track ?? obj.trackName ?? obj.track_name),
    raceNumber,
    raceDate: text(obj.raceDate ?? obj.race_date ?? obj.date),
    claimingPrice: num(obj.claimingPrice ?? obj.claiming_price ?? obj.claimPrice),
    horseLink,
    profilePath,
  };
}

export function parseTrainerCard(value: unknown): TrainerCardPayload | null {
  const obj = record(value);
  if (!obj) return null;
  const trainer = text(obj.trainer ?? obj.requestedTrainer ?? obj.requested_trainer);
  if (!trainer && !text(obj.track)) return null;
  const horses = Array.isArray(obj.poolHorses) ? obj.poolHorses : Array.isArray(obj.pool_horses) ? obj.pool_horses : [];
  return {
    trainer: trainer || text(obj.requestedTrainer),
    requestedTrainer: text(obj.requestedTrainer ?? obj.requested_trainer) || trainer,
    track: text(obj.track),
    matchedTrack: text(obj.matchedTrack ?? obj.matched_track) || text(obj.track),
    trackStats: parseTrainerStats(obj.trackStats ?? obj.track_stats),
    overallStats: parseTrainerStats(obj.overallStats ?? obj.overall_stats),
    poolHorses: horses.map(parsePoolHorse).filter((row): row is TrainerPoolHorse => row !== null),
    stayblz: parseStayblzMatch(obj.stayblz),
    updatedAt: text(obj.updatedAt ?? obj.updated_at),
  };
}

export function parseTrackTrainers(value: unknown, track: string): TrackTrainersPayload | null {
  const raw = record(value);
  if (!raw) return null;
  const trainers = Array.isArray(raw.trainers) ? raw.trainers : [];
  const rows = trainers.flatMap((row) => {
    const item = record(row);
    if (!item) return [];
    const name = text(item.name);
    if (!name) return [];
    const phone = text(item.phone) || null;
    const email = text(item.email) || null;
    const website = httpsUrl(item.website);
    const stayblz = parseStayblzMatch(item.stayblz);
    const stayblzMatched = item.stayblzMatched === undefined && item.stayblz_matched === undefined
      ? Boolean(stayblz?.matched)
      : flag(item.stayblzMatched ?? item.stayblz_matched);
    const stayblzActive = item.stayblzActive === undefined && item.stayblz_active === undefined
      ? stayblzMatched
      : flag(item.stayblzActive ?? item.stayblz_active);
    const messageable = item.messageable === undefined
      ? Boolean(stayblz?.canMessage)
      : flag(item.messageable);
    return [{
      name,
      phone,
      email,
      website,
      contactOnFile: Boolean(phone || email || website) || flag(item.contactOnFile ?? item.contact_on_file),
      trackStats: parseTrainerStats(item.trackStats ?? item.track_stats),
      stayblzMatched,
      stayblzActive,
      messageable: messageable && Boolean(stayblz?.canMessage || stayblz?.chatStartPath || stayblz?.profileId),
      stayblz,
    }];
  });
  const counted = rows.filter((row) => row.stayblzActive || row.stayblzMatched).length;
  const sentCount = num(raw.stayblzActiveCount ?? raw.stayblz_active_count);
  return {
    track: text(raw.track) || track,
    matchedTrack: text(raw.matchedTrack ?? raw.matched_track) || text(raw.track) || track,
    website: httpsUrl(raw.website),
    updatedAt: text(raw.updatedAt ?? raw.updated_at),
    stayblzActiveCount: sentCount ?? counted,
    trainers: rows,
  };
}

function pctLabel(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "";
  const rounded = Math.round(value);
  return `${rounded}%`;
}

/** Compact badge for a pick card. Empty when the trainer has no stored starts at the track. */
export function inlineTrackStat(stats: TrainerStatBlock | null | undefined): string {
  if (!stats || stats.starts <= 0) return "";
  const win = pctLabel(stats.winPct);
  const itm = pctLabel(stats.itmPct);
  if (win && itm) return `${win} W · ${itm} ITM`;
  if (stats.claimingStarts > 0) {
    const claimWin = stats.claimingStarts ? Math.round((stats.claimingWins / stats.claimingStarts) * 100) : null;
    return claimWin == null ? `${stats.claimingStarts} clm` : `${stats.claimingStarts} clm · ${claimWin}% W`;
  }
  return `${stats.starts} sts`;
}

export function trainerStatLine(stats: TrainerStatBlock | null | undefined): string {
  if (!stats) return "";
  if (stats.starts <= 0 && stats.claimingStarts <= 0) return "";
  const parts: string[] = [];
  if (stats.starts > 0) parts.push(`${stats.starts} ${stats.starts === 1 ? "start" : "starts"}`);
  if (stats.wins > 0 || stats.starts > 0) parts.push(`${stats.wins} ${stats.wins === 1 ? "win" : "wins"}`);
  const win = pctLabel(stats.winPct);
  const itm = pctLabel(stats.itmPct);
  if (win) parts.push(`${win} W`);
  if (itm) parts.push(`${itm} ITM`);
  if (stats.claimingStarts > 0) parts.push(`${stats.claimingStarts} claiming`);
  if (stats.classDropStarts > 0) parts.push(`${stats.classDropStarts} class drop`);
  return parts.join(" · ");
}

export function claimHorseFromEntry(entry: {
  horseName: string;
  track: string;
  raceNumber: string;
  raceDate: string;
  postTime: string;
  postTimeLocal: string;
  postTimeZone: string;
  claimingPrice: number | null;
  claimingLabel: string;
  profilePath?: string;
}): ClaimRequestHorse {
  const path = sameOriginPath(entry.profilePath ?? "");
  const tag = entry.claimingLabel.trim() || (entry.claimingPrice == null ? "" : money(entry.claimingPrice));
  return {
    horseName: entry.horseName,
    track: entry.track,
    raceNumber: entry.raceNumber,
    raceDate: entry.raceDate,
    postTime: entry.postTime,
    postTimeLocal: entry.postTimeLocal,
    postTimeZone: entry.postTimeZone,
    claimingPrice: entry.claimingPrice,
    claimingLabel: tag,
    profilePath: path,
    horseLink: path ? `${SHARE_ORIGIN}${path}` : "",
  };
}

function raceLabel(raceNumber: string): string {
  const raw = raceNumber.trim();
  if (!raw) return "";
  return /^race\b/i.test(raw) ? raw : `Race ${raw}`;
}

function postLabel(horse: ClaimRequestHorse): string {
  const local = [horse.postTimeLocal, horse.postTimeZone].filter(Boolean).join(" ");
  const mt = horse.postTime.includes("T") ? "" : horse.postTime.trim();
  if (mt && local && mt !== local) return `${mt} · ${local}`;
  return mt || local;
}

function tagLabel(horse: ClaimRequestHorse): string {
  if (horse.claimingLabel.trim()) return horse.claimingLabel.trim();
  if (horse.claimingPrice == null) return "";
  return money(horse.claimingPrice);
}

/** Clean claim-request text for Stayblz chat, SMS, or the clipboard. */
export function claimRequestText(horse: ClaimRequestHorse, trainerName = ""): string {
  const who = trainerName.trim();
  const day = horse.raceDate ? fmtDayOrDate(horse.raceDate) : "";
  const when = [day, postLabel(horse)].filter(Boolean).join(" ");
  const where = [horse.track, raceLabel(horse.raceNumber), when].filter(Boolean).join(", ");
  const tag = tagLabel(horse);
  const lines = [
    who ? `Hi ${who},` : "Hi,",
    "",
    `I'd like to drop a claim on ${horse.horseName}${where ? ` at ${where}` : ""}.`,
  ];
  if (tag) lines.push(`Claiming tag: ${tag}.`);
  if (horse.horseLink) lines.push(`Stayblz: ${horse.horseLink}`);
  else if (horse.profilePath) lines.push(`Stayblz: ${SHARE_ORIGIN}${horse.profilePath}`);
  return lines.join("\n").trim();
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const input = document.createElement("textarea");
      input.value = value;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.left = "-9999px";
      document.body.appendChild(input);
      input.select();
      const ok = document.execCommand("copy");
      input.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export async function shareOrCopyClaimRequest(textValue: string, title = "Claim request"): Promise<"shared" | "copied" | "failed"> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text: textValue });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "failed";
    }
  }
  return (await copyText(textValue)) ? "copied" : "failed";
}

export function trainerIsStayblz(row: Pick<TrackTrainerRow, "stayblzActive" | "stayblzMatched" | "messageable">): boolean {
  return row.stayblzActive || row.stayblzMatched || row.messageable;
}

export function filterTrainers(rows: TrackTrainerRow[], query: string): TrackTrainerRow[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) => row.name.toLowerCase().includes(needle));
}
