/**
 * Public /h/:id values.
 *
 * Legacy ids are member, racing-record, ff_, or mn_ tokens: letters, digits, _ and -.
 * Search and share APIs also return race-data keys such as gallops|classic legacy.
 * Path segments may arrive encoded (gallops%7Cclassic%20legacy) or already decoded.
 */

const LEGACY_HORSE_SHARE_ID = /^[A-Za-z0-9_-]{1,480}$/;
const RACE_HORSE_SHARE_ID = /^(gallops|harness)\|([^/\\?#\u0000-\u001f\u007f]{1,200})$/;
const MAX_HORSE_SHARE_ID = 480;

/** Decode a path segment once. Invalid encodings stay as the trimmed raw value. */
export function decodeHorseShareId(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function isSafeHorseShareId(id: string): boolean {
  if (!id || id.length > MAX_HORSE_SHARE_ID) return false;
  if (id.includes("..") || id.includes("/") || id.includes("\\") || id.includes("?") || id.includes("#")) return false;
  if (/[\u0000-\u001f\u007f]/.test(id)) return false;
  return true;
}

/** True when a raw or decoded /h/:id value is a horse share id. */
export function isHorseShareId(raw: string): boolean {
  const id = decodeHorseShareId(raw);
  if (!isSafeHorseShareId(id)) return false;
  if (LEGACY_HORSE_SHARE_ID.test(id)) return true;
  const race = RACE_HORSE_SHARE_ID.exec(id);
  return !!race && !!race[2]?.trim();
}

/** gallops|name or harness|name, after decoding. Null for legacy ids. */
export function parseRaceHorseShareId(raw: string): { code: "gallops" | "harness"; name: string } | null {
  const id = decodeHorseShareId(raw);
  if (!isSafeHorseShareId(id)) return null;
  const race = RACE_HORSE_SHARE_ID.exec(id);
  const name = race?.[2]?.trim() ?? "";
  if (!race || !name) return null;
  return { code: race[1] === "harness" ? "harness" : "gallops", name };
}

/** Race-data pages load history from the id itself: ff_ cards and code|name keys. */
export function isRaceDataHorseShareId(raw: string): boolean {
  const id = decodeHorseShareId(raw);
  return isHorseShareId(id) && (id.startsWith("ff_") || parseRaceHorseShareId(id) != null);
}

/** True when a code|name key still uses an all-lowercase legacy horse name. */
export function isLowercaseRaceHorseShareId(raw: string): boolean {
  const race = parseRaceHorseShareId(raw);
  if (!race) return false;
  return race.name === race.name.toLowerCase() && race.name !== race.name.toUpperCase();
}

/** Canonical gallops|Name or harness|Name, using the stored horse name. Empty when the name is missing. */
export function canonicalRaceHorseShareId(code: "gallops" | "harness", name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  const id = `${code}|${trimmed}`;
  return isHorseShareId(id) ? id : "";
}

/** In-app /h/<encoded-id> path. Empty when the id is not a horse share id. */
export function horseSharePagePath(raw: string, search = ""): string {
  const id = decodeHorseShareId(raw);
  if (!isHorseShareId(id)) return "";
  const path = `/h/${encodeURIComponent(id)}`;
  if (!search) return path;
  return `${path}${search.startsWith("?") || search.startsWith("#") ? search : `?${search}`}`;
}
