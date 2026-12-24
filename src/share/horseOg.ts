/**
 * Open Graph fields for /h/:id. Used by Vercel middleware so Facebook and other
 * crawlers can read a horse preview without running the app. No browser APIs
 * beyond atob / TextDecoder, which Edge and Node both provide.
 */
import type { ShareMeta } from "./ogDocument";
import { decodeHorseShareId, horseSharePagePath, isHorseShareId, parseRaceHorseShareId } from "./horseShareId";
import { SHARE_ORIGIN } from "./links";

const DEFAULT_SHARE_IMAGE = "https://stayblz-app.com/share/stayblz-og.png";
const DEFAULT_SHARE_IMAGE_WIDTH = 1200;
const DEFAULT_SHARE_IMAGE_HEIGHT = 630;
const SITE = "https://stayblz-app.com";

/** @deprecated Use isHorseShareId. Kept so middleware can keep asking whether an id is safe. */
export const HORSE_OG_ID = { test: isHorseShareId };

/**
 * Link-preview bots read Open Graph tags from the first HTML. People opening /h/
 * in a browser do not, so the page shell should not wait on the share API.
 */
const LINK_PREVIEW_CRAWLER =
  /facebookexternalhit|facebot|meta-externalagent|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|applebot|pinterest|embedly|iframely|vkshare|redditbot|googlebot|bingbot|duckduckbot|yandex|baiduspider|semrushbot|ahrefsbot|dotbot|mj12bot|petalbot|bytespider/i;

export function isLinkPreviewCrawler(userAgent: string): boolean {
  return LINK_PREVIEW_CRAWLER.test(userAgent);
}

export type HorseOgPreview = {
  id: string;
  name: string;
  breed: string;
  trainer: string;
  starts: number | null;
  wins: number | null;
  photoUrl: string | null;
  raceData: boolean;
  code: "gallops" | "harness" | null;
};

const GENERIC = "Race entries and results, horse profiles you can follow, and tools for owners, trainers and stables.";

function text(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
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

function readJson(value: string): Record<string, unknown> | null {
  const raw = fromB64Url(value);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function safeImageUrl(value: unknown): string | null {
  const url = text(value, 2000);
  if (!url || url.length > 2000) return null;
  if (url.startsWith("https://")) return url;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  return null;
}

function absoluteImage(url: string | null): string {
  if (!url) return DEFAULT_SHARE_IMAGE;
  if (url.startsWith("/") && !url.startsWith("//")) return `${SITE}${url}`;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" && (parsed.hostname === "stayblz-app.com" || parsed.hostname === "api.stayblz-app.com"))
      parsed.protocol = "https:";
    if (parsed.protocol !== "https:") return DEFAULT_SHARE_IMAGE;
    if (parsed.hostname === "api.stayblz-app.com" && parsed.pathname.startsWith("/api/"))
      return `${SITE}${parsed.pathname}${parsed.search}`;
    return parsed.toString();
  } catch {
    return DEFAULT_SHARE_IMAGE;
  }
}

function photoFrom(value: unknown): string | null {
  if (typeof value === "string") return safeImageUrl(value);
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  return safeImageUrl(row.url) || safeImageUrl(row.imageUrl) || safeImageUrl(row.photoUrl);
}

/** Decode an ff_ or mn_ id. Null when the id is not a self-contained horse card. */
export function previewHorseFromShareId(raw: string): HorseOgPreview | null {
  const id = decodeHorseShareId(raw);
  if (!isHorseShareId(id)) return null;
  if (id.startsWith("ff_")) {
    const body = readJson(id.slice(3));
    const name = text(body?.name, 80);
    if (!name) return null;
    const code = body?.code === "harness" ? "harness" : "gallops";
    return {
      id,
      name,
      breed: text(body?.breed, 40),
      trainer: text(body?.trainer, 80),
      starts: num(body?.starts),
      wins: num(body?.wins),
      photoUrl: null,
      raceData: true,
      code,
    };
  }
  if (id.startsWith("mn_")) {
    const body = readJson(id.slice(3));
    const name = text(body?.name, 80);
    if (!name) return null;
    return {
      id,
      name,
      breed: text(body?.breed, 40),
      trainer: text(body?.trainer, 80),
      starts: null,
      wins: null,
      photoUrl: null,
      raceData: false,
      code: null,
    };
  }
  const race = parseRaceHorseShareId(id);
  if (race) {
    return {
      id,
      name: race.name,
      breed: "",
      trainer: "",
      starts: null,
      wins: null,
      photoUrl: null,
      raceData: true,
      code: race.code,
    };
  }
  return {
    id,
    name: "",
    breed: "",
    trainer: "",
    starts: null,
    wins: null,
    photoUrl: null,
    raceData: false,
    code: null,
  };
}

/** Public share payload from GET /api/public/horses/:id/share or the racing-horse share route. */
export function parseHorseShareForOg(id: string, body: unknown): HorseOgPreview | null {
  if (!body || typeof body !== "object") return null;
  const root = body as Record<string, unknown>;
  const horse = (root.horse && typeof root.horse === "object" ? root.horse : root) as Record<string, unknown>;
  const name = text(horse.name, 80);
  if (!name) return null;
  const stats = (horse.stats && typeof horse.stats === "object" ? horse.stats : {}) as Record<string, unknown>;
  const kind = text(horse.kind || horse.source, 40);
  const raceData = horse.raceData === true || kind === "formfav" || kind === "race" || kind === "race_data" || id.startsWith("ff_");
  const code = horse.code === "harness" || horse.formfavCode === "harness" ? "harness" : raceData ? "gallops" : null;
  const cover = text(horse.coverImageId, 80);
  const photo =
    photoFrom(horse.photo ?? root.photo) ||
    safeImageUrl(horse.photoUrl) ||
    (cover ? `/api/community/media/horse/${cover}` : null);
  return {
    id: text(horse.id, 480) || id,
    name,
    breed: text(horse.breed, 40),
    trainer: text(horse.trainer, 80),
    starts: num(stats.starts ?? horse.starts),
    wins: num(stats.wins ?? horse.wins),
    photoUrl: photo,
    raceData,
    code,
  };
}

function clip(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function canonicalHorseOgUrl(id: string): string {
  const path = horseSharePagePath(id);
  return path ? `${SHARE_ORIGIN}${path}` : `${SHARE_ORIGIN}/`;
}

export function buildHorseShareMeta(horse: HorseOgPreview | null, id: string): ShareMeta {
  const url = canonicalHorseOgUrl(id);
  if (!horse?.name) {
    return {
      title: "Horse on Stayblz",
      description: GENERIC,
      url,
      image: DEFAULT_SHARE_IMAGE,
      imageAlt: "Stayblz, the racing ledger",
      imageWidth: DEFAULT_SHARE_IMAGE_WIDTH,
      imageHeight: DEFAULT_SHARE_IMAGE_HEIGHT,
      imageType: "image/png",
      ogType: "website",
    };
  }
  const bits = [
    horse.breed,
    horse.trainer && `Trainer ${horse.trainer}`,
    horse.starts != null ? `${horse.starts} start${horse.starts === 1 ? "" : "s"}` : "",
    horse.wins != null ? `${horse.wins} win${horse.wins === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  const description = clip(
    bits.length ? `${horse.name} on Stayblz. ${bits.join(" · ")}.` : `${horse.name} on Stayblz. Follow this horse for entries, results, and updates.`,
    200,
  );
  const photo = absoluteImage(horse.photoUrl);
  const branded = photo === DEFAULT_SHARE_IMAGE;
  return {
    title: clip(`${horse.name} on Stayblz`, 70),
    description,
    url,
    image: photo,
    imageAlt: branded ? "Stayblz, the racing ledger" : `${horse.name} on Stayblz`,
    ...(branded
      ? { imageWidth: DEFAULT_SHARE_IMAGE_WIDTH, imageHeight: DEFAULT_SHARE_IMAGE_HEIGHT, imageType: "image/png" }
      : {}),
    ogType: "website",
  };
}

export function mergeHorseOg(local: HorseOgPreview | null, remote: HorseOgPreview | null): HorseOgPreview | null {
  if (!local && !remote) return null;
  if (!remote) return local;
  if (!local) return remote;
  return {
    ...local,
    ...remote,
    name: remote.name || local.name,
    breed: remote.breed || local.breed,
    trainer: remote.trainer || local.trainer,
    starts: remote.starts ?? local.starts,
    wins: remote.wins ?? local.wins,
    photoUrl: remote.photoUrl || local.photoUrl,
    raceData: remote.raceData || local.raceData,
    code: remote.code || local.code,
  };
}
