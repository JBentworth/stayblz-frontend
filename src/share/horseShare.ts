/**
 * Clean horse-page share links. Shared URLs are the canonical /h/:id address:
 * promptFollow and other transient query values stay off the copied or sent link.
 */
import { SHARE_ORIGIN } from "./links";
import {
  resolveHeaderStats,
  type ClaimCareerRecord,
  type HorseCareerStats,
  type HorseHistory,
  type StatsWindow,
} from "./horseHistory";

const HORSE_SHARE_ID = /^[A-Za-z0-9_-]{1,480}$/;

export type HorseShareFacts = {
  id: string;
  name: string;
  breed?: string;
  trainer?: string;
  starts?: number | null;
  wins?: number | null;
  sex?: string;
  age?: string;
};

const TRANSIENT = new Set(["promptFollow"]);

/** https://stayblz-app.com/h/<id> with no query string. */
export function canonicalHorseShareUrl(id: string): string {
  const clean = id.trim();
  if (!HORSE_SHARE_ID.test(clean)) return `${SHARE_ORIGIN}/`;
  return `${SHARE_ORIGIN}/h/${encodeURIComponent(clean)}`;
}

/** Drop promptFollow and any other query or hash from a horse page address. */
export function cleanHorseShareUrl(href: string, fallbackId = ""): string {
  try {
    const url = new URL(href, SHARE_ORIGIN);
    const id = decodeURIComponent(url.pathname.replace(/\/+$/, "").split("/")[2] ?? "");
    if (url.pathname.startsWith("/h/") && HORSE_SHARE_ID.test(id)) return canonicalHorseShareUrl(id);
  } catch {
    /* Use the fallback id. */
  }
  return canonicalHorseShareUrl(fallbackId);
}

function shownStat(value: string): number | null {
  if (!value || value === "Not on file") return null;
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export type HorseShareRecordSource = {
  starts: number | null;
  wins: number | null;
  places?: number | null;
  earnings: string | null;
  statsWindow: StatsWindow | null;
  careerStats: HorseCareerStats | null;
  logCount: number | null;
};

/**
 * Career starts/wins (and places/shows when those figures exist) for the share
 * summary. Uses the same header totals as the horse page, then falls back to
 * log counts only when career totals are absent.
 */
export function horseShareRecord(
  horse: HorseShareRecordSource,
  history: HorseHistory | null = null,
  claim: ClaimCareerRecord | null = null,
): { starts: number | null; wins: number | null; places: number | null; shows: number | null } {
  const stats = resolveHeaderStats(horse, history, claim);
  let starts = shownStat(stats.starts);
  let wins = shownStat(stats.wins);
  const places = shownStat(stats.places);
  const shows = claim?.shows ?? null;
  if (starts == null) {
    const log = stats.logCount ?? horse.logCount;
    if (typeof log === "number") starts = log;
    else if (horse.starts != null) starts = horse.starts;
  }
  if (wins == null && horse.wins != null && (starts == null || horse.starts == null || horse.starts === starts)) {
    wins = horse.wins;
  }
  return { starts, wins, places, shows };
}

/** Horse preview with share-summary starts/wins taken from the page career record. */
export function horseForShareSummary<T extends HorseShareRecordSource>(
  horse: T,
  history: HorseHistory | null = null,
  claim: ClaimCareerRecord | null = null,
): T {
  const record = horseShareRecord(horse, history, claim);
  return { ...horse, starts: record.starts, wins: record.wins, places: record.places };
}

export function horseShareFacts(horse: HorseShareFacts): string {
  const stats = [
    horse.starts != null ? `${horse.starts} start${horse.starts === 1 ? "" : "s"}` : "",
    horse.wins != null ? `${horse.wins} win${horse.wins === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return [horse.breed, horse.sex, horse.age, horse.trainer && `Trainer ${horse.trainer}`, stats.join(", ")].filter(Boolean).join(" · ");
}

export function horseShareSmsBody(horse: Pick<HorseShareFacts, "id" | "name">): string {
  return `${horse.name} on Stayblz ${canonicalHorseShareUrl(horse.id)}`;
}

export function horseShareSmsHref(horse: Pick<HorseShareFacts, "id" | "name">): string {
  return `sms:?&body=${encodeURIComponent(horseShareSmsBody(horse))}`;
}

export function horseShareEmailSubject(name: string): string {
  return `Check out ${name.trim() || "this horse"} on Stayblz`;
}

export function horseShareEmailBody(horse: HorseShareFacts): string {
  const facts = horseShareFacts(horse);
  return [horse.name, facts, canonicalHorseShareUrl(horse.id)].filter(Boolean).join("\n\n");
}

export function horseShareEmailHref(horse: HorseShareFacts): string {
  return `mailto:?subject=${encodeURIComponent(horseShareEmailSubject(horse.name))}&body=${encodeURIComponent(horseShareEmailBody(horse))}`;
}

export function horseShareFacebookHref(id: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonicalHorseShareUrl(id))}`;
}

export function horseShareChatBody(horse: Pick<HorseShareFacts, "id" | "name">, note = ""): string {
  const line = `${horse.name} on Stayblz\n${canonicalHorseShareUrl(horse.id)}`;
  const extra = note.trim().slice(0, 280);
  return extra ? `${extra}\n\n${line}` : line;
}

export function horseShareLoginPath(id: string): string {
  const next = HORSE_SHARE_ID.test(id) ? `/h/${id}` : "/";
  return `/login?returnTo=${encodeURIComponent(next)}`;
}

/** True when a query key should stay off a shared horse URL. */
export function isTransientHorseShareParam(key: string): boolean {
  return TRANSIENT.has(key);
}
