/**
 * Clean horse-page share links. Shared URLs are the canonical /h/:id address:
 * promptFollow and other transient query values stay off the copied or sent link.
 */
import { SHARE_ORIGIN } from "./links";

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
