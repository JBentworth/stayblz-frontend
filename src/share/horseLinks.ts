/**
 * Public horse links.
 *
 * /h/:id  — same shape as /p/:id in links.ts.
 *   • A member or racing-record id is the horse's own id.
 *     GET /api/public/horses/:id/share
 *   • A search or share race-data key is gallops|<name> or harness|<name>.
 *     The same GET reads it. The path segment is URL-encoded.
 *   • A Virtual Stayblz race-data horse is ff_<base64url json>.
 *     JSON: { code: "gallops"|"harness", name, breed, trainer, starts, wins, places, log }
 *     The same GET reads it. A second lookup, used when that route is not up yet:
 *     GET /api/public/racing-horses/share?code=&name=
 *   • A horse typed into Virtual Stayblz, with no public record, is mn_<base64url json>
 *     { name, breed, trainer, sire, dam }. The preview renders that card. It is not a 404.
 *
 * Share URLs:
 *   https://stayblz-app.com/h/<id>?ref=<userId>&utm_source=<channel>&utm_medium=referral&utm_campaign=horse_share
 * Dashboard rows use utm_campaign=dashboard_horse.
 */
import { horseImageUrl, money, racingSexLabel } from "../components/community/api";
import { racingAgeYears } from "./racingAge";
import { SHARE_ORIGIN, type ShareNetwork } from "./links";
import { earningsLabel, parseCareerStats, parseHorsePhoto, parseStatsWindow, type HorseCareerStats, type HorsePhoto, type StatsWindow } from "./horseHistory";
import { decodeHorseShareId, horseSharePagePath, isHorseShareId, parseRaceHorseShareId } from "./horseShareId";
import { parsePedigreeLinks, type PedigreeLinks } from "./pedigreeLinks";

const SAFE_TOKEN = /^[A-Za-z0-9._~-]{1,120}$/;
export { canonicalRaceHorseShareId, decodeHorseShareId, horseSharePagePath, isHorseShareId, isLowercaseRaceHorseShareId, isRaceDataHorseShareId, parseRaceHorseShareId } from "./horseShareId";
/** @deprecated Use isHorseShareId. Kept so older call sites can still ask whether an id is safe. */
export const HORSE_SHARE_ID = { test: isHorseShareId };

export type HorseSharePreview = {
  id: string;
  name: string;
  breed: string;
  sex: string;
  age: string;
  color: string;
  sire: string;
  dam: string;
  damSire?: string;
  /** Stored-first pedigree links from BE #458, when the response sent them. */
  pedigreeLinks?: PedigreeLinks | null;
  trainer: string;
  photoUrl: string | null;
  photo: HorsePhoto | null;
  initials: string;
  raceData: boolean;
  starts: number | null;
  wins: number | null;
  places: number | null;
  earnings: string | null;
  logCount: number | null;
  statsWindow: StatsWindow | null;
  careerStats: HorseCareerStats | null;
  /** Where a signed-in member should land. /h/… stays on this preview. */
  profilePath: string;
  /** formfav code, when this is a race-data horse. */
  code: "gallops" | "harness" | null;
  /** Public summary when the share payload actually sent one. */
  description: string;
};

export type HorseShareInput = {
  name: string;
  breed?: string | null;
  sex?: string | null;
  foaledYear?: number | null;
  color?: string | null;
  sire?: string | null;
  dam?: string | null;
  damSire?: string | null;
  trainer?: string | null;
  coverImageId?: string | null;
  photoUrl?: string | null;
  communityHorseId?: string | null;
  racingHorseId?: string | null;
  source?: string | null;
  formfav?: { name?: string | null; code?: string | null } | null;
  starts?: number | null;
  wins?: number | null;
  places?: number | null;
  earningsCents?: number | null;
  logCount?: number | null;
};

type RacePayload = {
  code?: string;
  name?: string;
  breed?: string;
  trainer?: string;
  sire?: string;
  dam?: string;
  damSire?: string;
  starts?: number | null;
  wins?: number | null;
  places?: number | null;
  log?: number | null;
};

type ManualPayload = {
  name?: string;
  breed?: string;
  trainer?: string;
  sire?: string;
  dam?: string;
};

function toB64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromB64Url(value: string): string | null {
  try {
    const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
    const bin = atob(value.replace(/-/g, "+").replace(/_/g, "/") + pad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function readJson<T>(value: string): T | null {
  const text = fromB64Url(value);
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as T;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function horseInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join("")
      .toUpperCase() || "?"
  );
}

function ageLabel(year: number | null | undefined): string {
  if (!year || year < 1900) return "";
  const years = racingAgeYears(year);
  if (years == null) return "";
  return years === 1 ? "1 yr" : `${years} yrs`;
}

function breedFromCode(code: "gallops" | "harness", breed: string): string {
  const named = breed.trim();
  if (named && named.toLowerCase() !== "thoroughbred") return named;
  if (code === "harness") return "Harness";
  return named;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function formfavShareId(input: {
  code: "gallops" | "harness";
  name: string;
  breed?: string;
  trainer?: string;
  sire?: string;
  dam?: string;
  damSire?: string;
  starts?: number | null;
  wins?: number | null;
  places?: number | null;
  log?: number | null;
}): string {
  const payload: RacePayload = {
    code: input.code,
    name: input.name.trim().slice(0, 80),
    breed: (input.breed ?? "").trim().slice(0, 40),
    trainer: (input.trainer ?? "").trim().slice(0, 80),
    sire: (input.sire ?? "").trim().slice(0, 80),
    dam: (input.dam ?? "").trim().slice(0, 80),
    damSire: (input.damSire ?? "").trim().slice(0, 80),
    starts: input.starts ?? null,
    wins: input.wins ?? null,
    places: input.places ?? null,
    log: input.log ?? null,
  };
  return `ff_${toB64Url(JSON.stringify(payload))}`;
}

/**
 * Saved horse-follow notifications still open /formfav/horse?name=&code=.
 * Send that address to /h/<ff_id>, keeping promptFollow and the other /h query params.
 * A missing name or code goes to horse search when signed in, otherwise home.
 */
export function formfavHorseRedirectTo(search: string, signedIn: boolean): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const name = (params.get("name") ?? "").trim();
  const raw = (params.get("code") ?? "").trim().toLowerCase();
  const code = raw === "harness" || raw === "gallops" ? raw : null;
  if (!name || !code) return signedIn ? "/stayblz-data?tab=horses" : "/";
  params.delete("name");
  params.delete("code");
  const query = params.toString();
  return `/h/${formfavShareId({ code, name })}${query ? `?${query}` : ""}`;
}

function manualShareId(input: { name: string; breed?: string; trainer?: string; sire?: string; dam?: string }): string {
  const payload: ManualPayload = {
    name: input.name.trim().slice(0, 80),
    breed: (input.breed ?? "").trim().slice(0, 40),
    trainer: (input.trainer ?? "").trim().slice(0, 80),
    sire: (input.sire ?? "").trim().slice(0, 80),
    dam: (input.dam ?? "").trim().slice(0, 80),
  };
  return `mn_${toB64Url(JSON.stringify(payload))}`;
}

function blank(partial: Partial<HorseSharePreview> & { id: string; name: string }): HorseSharePreview {
  return {
    breed: "",
    sex: "",
    age: "",
    color: "",
    sire: "",
    dam: "",
    trainer: "",
    photoUrl: null,
    photo: null,
    initials: horseInitials(partial.name),
    raceData: false,
    starts: null,
    wins: null,
    places: null,
    earnings: null,
    logCount: null,
    statsWindow: null,
    careerStats: null,
    profilePath: `${horseSharePagePath(partial.id)}?promptFollow=1`,
    code: null,
    description: "",
    ...partial,
  };
}

/** What the id itself can show, before the API answers. Null when the id is not a horse id. */
export function previewFromShareId(raw: string): HorseSharePreview | null {
  const id = decodeHorseShareId(raw);
  if (!isHorseShareId(id)) return null;
  if (id.startsWith("ff_")) {
    const body = readJson<RacePayload>(id.slice(3));
    const name = text(body?.name);
    if (!name) return null;
    const code = body?.code === "harness" ? "harness" : "gallops";
    return blank({
      id,
      name,
      breed: breedFromCode(code, text(body?.breed)),
      trainer: text(body?.trainer),
      sire: text(body?.sire),
      dam: text(body?.dam),
      damSire: text(body?.damSire),
      raceData: true,
      code,
      starts: num(body?.starts),
      wins: num(body?.wins),
      places: num(body?.places),
      logCount: num(body?.log),
      profilePath: `${horseSharePagePath(id)}?promptFollow=1`,
    });
  }
  if (id.startsWith("mn_")) {
    const body = readJson<ManualPayload>(id.slice(3));
    const name = text(body?.name);
    if (!name) return null;
    return blank({
      id,
      name,
      breed: text(body?.breed),
      trainer: text(body?.trainer),
      sire: text(body?.sire),
      dam: text(body?.dam),
      profilePath: `${horseSharePagePath(id)}?promptFollow=1`,
    });
  }
  const race = parseRaceHorseShareId(id);
  if (race) {
    return blank({
      id,
      name: race.name,
      raceData: true,
      code: race.code,
      profilePath: `${horseSharePagePath(id)}?promptFollow=1`,
    });
  }
  return blank({
    id,
    name: "",
    profilePath: `/community/horses/${id}?promptFollow=1`,
  });
}

export function previewFromHorse(input: HorseShareInput): HorseSharePreview {
  const name = (input.formfav?.name || input.name || "Horse").trim() || "Horse";
  const code = input.formfav?.code === "harness" ? "harness" : input.formfav?.code === "gallops" ? "gallops" : null;
  const raceData = input.source === "formfav" || !!input.formfav;
  const years = input.foaledYear ?? null;
  const sex = input.sex ? racingSexLabel(input.sex, years ? racingAgeYears(years) : null) : "";
  const earnings = input.earningsCents == null ? null : money(input.earningsCents, true);
  const photo = input.photoUrl || (input.coverImageId ? horseImageUrl(input.coverImageId) : null);
  const shared = {
    name,
    breed: input.breed?.trim() || (code === "harness" ? "Harness" : ""),
    sex: sex === "—" ? "" : sex,
    age: ageLabel(years),
    color: input.color?.trim() || "",
    sire: input.sire?.trim() || "",
    dam: input.dam?.trim() || "",
    damSire: input.damSire?.trim() || "",
    trainer: input.trainer?.trim() || "",
    photoUrl: photo,
    photo: photo ? { url: photo, credit: "", sourceUrl: "", verifiedMatch: true } : null,
    initials: horseInitials(name),
    starts: input.starts ?? null,
    wins: input.wins ?? null,
    places: input.places ?? null,
    earnings: earnings === "Hidden" ? null : earnings,
    logCount: input.logCount ?? null,
    statsWindow: null,
    careerStats: null,
    description: "",
  };

  if (input.communityHorseId) {
    return {
      ...shared,
      id: input.communityHorseId,
      raceData: false,
      code: null,
      profilePath: `/community/horses/${input.communityHorseId}?promptFollow=1`,
    };
  }
  if (raceData) {
    const raceCode = code ?? "gallops";
    const id = formfavShareId({
      code: raceCode,
      name,
      breed: shared.breed,
      trainer: shared.trainer,
      sire: shared.sire,
      dam: shared.dam,
      starts: shared.starts,
      wins: shared.wins,
      places: shared.places,
      log: shared.logCount,
    });
    return { ...shared, id, raceData: true, code: raceCode, breed: breedFromCode(raceCode, shared.breed), profilePath: `${horseSharePagePath(id)}?promptFollow=1` };
  }
  if (input.racingHorseId) {
    return {
      ...shared,
      id: input.racingHorseId,
      raceData: false,
      code: null,
      profilePath: `/racing/horses/${input.racingHorseId}?promptFollow=1`,
    };
  }
  const id = manualShareId({ name, breed: shared.breed, trainer: shared.trainer, sire: shared.sire, dam: shared.dam });
  return { ...shared, id, raceData: false, code: null, profilePath: `${horseSharePagePath(id)}?promptFollow=1` };
}

/** A direct horse page, not this preview. */
export function isHorseProfilePath(path: string): boolean {
  const bare = path.split(/[?#]/, 1)[0];
  return bare.startsWith("/community/horses/") || bare.startsWith("/racing/horses/") || bare.startsWith("/workout-horses/");
}

export function horseShareUrl(id: string, sharerId: string, source: string, campaign = "horse_share"): string {
  const params = new URLSearchParams();
  const ref = sharerId.trim();
  if (SAFE_TOKEN.test(ref)) params.set("ref", ref);
  if (SAFE_TOKEN.test(source)) params.set("utm_source", source);
  params.set("utm_medium", "referral");
  if (SAFE_TOKEN.test(campaign)) params.set("utm_campaign", campaign);
  const path = horseSharePagePath(id);
  return path ? `${SHARE_ORIGIN}${path}?${params.toString()}` : `${SHARE_ORIGIN}/`;
}

export function horseShareLine(horse: HorseSharePreview, source: ShareNetwork | string, sharerId: string, campaign?: string): string {
  const url = horseShareUrl(horse.id, sharerId, source, campaign);
  return `${horse.name} on Stayblz ${url}`;
}

/** Pull a preview out of GET /api/public/horses/:id/share (or the racing-horse share route). */
export function parseHorseSharePayload(id: string, body: unknown): HorseSharePreview | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  const horse = (root.horse && typeof root.horse === "object" ? root.horse : root) as Record<string, unknown>;
  const name = text(horse.name);
  if (!name) return null;
  const stats = (horse.stats && typeof horse.stats === "object" ? horse.stats : {}) as Record<string, unknown>;
  const kind = text(horse.kind || horse.source);
  const raceData = horse.raceData === true || kind === "formfav" || kind === "race" || kind === "race_data";
  const code = horse.code === "harness" || horse.formfavCode === "harness" ? "harness" : raceData ? "gallops" : null;
  const profile = text(horse.profilePath || horse.href);
  const earningsCents = num(stats.earningsCents ?? horse.earningsCents);
  const photo = parseHorsePhoto(horse.photo ?? root.photo) || parseHorsePhoto({ url: text(horse.photoUrl) || (text(horse.coverImageId) ? horseImageUrl(text(horse.coverImageId)) : "") });
  const years = num(horse.foaledYear);
  const sexRaw = text(horse.sex);
  const age = ageLabel(years) || text(horse.age);
  const sex = text(horse.sexLabel) || (sexRaw ? racingSexLabel(sexRaw, years ? racingAgeYears(years) : null) : "");
  const fallback = isHorseProfilePath(profile)
    ? profile
    : raceData
      ? `${horseSharePagePath(id)}?promptFollow=1`
      : `/community/horses/${text(horse.id) || id}?promptFollow=1`;
  const careerStats = parseCareerStats(horse.careerStats ?? root.careerStats ?? stats.careerStats);
  return {
    id: text(horse.id) || id,
    name,
    breed: breedFromCode(code ?? "gallops", text(horse.breed)),
    sex: sex === "—" ? "" : sex,
    age,
    color: text(horse.color),
    sire: text(horse.sire),
    dam: text(horse.dam),
    damSire: text(horse.damSire ?? horse.dam_sire),
    pedigreeLinks: parsePedigreeLinks(root),
    trainer: text(horse.trainer),
    photoUrl: photo?.url ?? null,
    photo,
    initials: horseInitials(name),
    raceData,
    starts: num(stats.starts ?? horse.starts),
    wins: num(stats.wins ?? horse.wins),
    places: num(stats.places ?? horse.places),
    earnings: earningsLabel({
      earningsCents,
      earnings: horse.earnings ?? stats.earnings,
      earningsUsd: horse.earningsUsd ?? stats.earningsUsd,
    }),
    logCount: num(stats.logCount ?? stats.races ?? horse.logCount),
    statsWindow: parseStatsWindow(horse.statsWindow ?? stats.statsWindow ?? root.statsWindow),
    careerStats,
    profilePath: fallback.includes("promptFollow") ? fallback : `${fallback}${fallback.includes("?") ? "&" : "?"}promptFollow=1`,
    code,
    description: text(horse.description ?? horse.bio ?? horse.summary ?? root.description),
  };
}
