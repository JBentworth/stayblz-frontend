/** Shown on every personal-name form. Never lists blocked names. */
export const REAL_PERSON_NAME_MESSAGE = "Please enter your real first and last name.";

type ApiLike = {
  status?: number;
  code?: string;
  message?: string;
  details?: Record<string, unknown>;
};

function asApiError(reason: unknown): ApiLike | null {
  if (!reason || typeof reason !== "object") return null;
  const value = reason as ApiLike;
  if (typeof value.status !== "number" || typeof value.message !== "string") return null;
  return value;
}

const SUFFIX = /^(jr|jnr|sr|snr|ii|iii|iv)\.?$/i;
const KEYBOARD_MASH = /^(asdf|qwer|qwerty|zxcv|wasd|hjkl)/i;
const PLACEHOLDER = new Set([
  "admin",
  "anonymous",
  "asdf",
  "dummy",
  "example",
  "fake",
  "firstname",
  "fname",
  "lastname",
  "lname",
  "name",
  "none",
  "null",
  "placeholder",
  "qwerty",
  "sample",
  "stayblz",
  "test",
  "testing",
  "unknown",
  "user",
  "username",
  "zxcv",
]);

/** Full names that are jokes, placeholders, impersonation, or racing terms — not people. */
const BLOCKED_FULL = new Set([
  "also ran",
  "claim game",
  "dead heat",
  "fake name",
  "fake user",
  "first last",
  "foo bar",
  "full name",
  "hip check",
  "jane doe",
  "john doe",
  "morning line",
  "no name",
  "photo finish",
  "sample user",
  "starting gate",
  "stayblz admin",
  "stayblz member",
  "stayblz support",
  "test account",
  "test name",
  "test user",
  "your name",
]);

const TOKEN_OK = /^[\p{L}]+(?:['’\-][\p{L}]+)*\.?$/u;
const HAS_DIGIT = /\d/;
const HAS_URL = /https?:|www\.|@|[a-z0-9-]+\.(com|net|org|io|app|co|edu)\b/i;
const REPEAT = /(\p{L})\1{3,}/u;

function squash(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function lettersOf(token: string): string {
  return [...token].filter((ch) => /\p{L}/u.test(ch)).join("");
}

function fold(token: string): string {
  return lettersOf(token)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function hasVowel(letters: string): boolean {
  return /[aeiouyàáâãäåèéêëìíîïòóôõöùúûüýÿæœø]/i.test(letters.normalize("NFC"));
}

function isSuffix(token: string): boolean {
  return SUFFIX.test(token.replace(/\.$/, ""));
}

function tokensOf(value: string): string[] {
  return squash(value).split(" ").filter(Boolean);
}

function nameKey(firstName: string, lastName: string): string {
  const last = tokensOf(lastName).filter((token) => !isSuffix(token));
  return [...tokensOf(firstName), ...last].map(fold).filter(Boolean).join(" ");
}

function tokenFails(token: string): boolean {
  if (isSuffix(token)) return false;
  if (!TOKEN_OK.test(token)) return true;
  const letters = lettersOf(token);
  if (letters.length < 2) return true;
  if (REPEAT.test(letters)) return true;
  const folded = fold(token);
  if (PLACEHOLDER.has(folded)) return true;
  if (KEYBOARD_MASH.test(folded)) return true;
  if (folded.length >= 5 && !hasVowel(letters)) return true;
  return false;
}

/**
 * True when first + last look like a real person's name.
 * Organisation, stable, and farm names are not checked here.
 */
export function validateRealPersonName(firstName: string, lastName: string): string | null {
  const first = squash(firstName);
  const last = squash(lastName);
  if (!first || !last) return REAL_PERSON_NAME_MESSAGE;
  const combined = `${first} ${last}`;
  if (HAS_DIGIT.test(combined) || HAS_URL.test(combined)) return REAL_PERSON_NAME_MESSAGE;

  const firstTokens = tokensOf(first);
  const lastTokens = tokensOf(last);
  const lastCore = lastTokens.filter((token) => !isSuffix(token));
  if (firstTokens.length < 1 || lastCore.length < 1) return REAL_PERSON_NAME_MESSAGE;
  if (firstTokens.length + lastCore.length < 2) return REAL_PERSON_NAME_MESSAGE;
  if ([...firstTokens, ...lastTokens].some(tokenFails)) return REAL_PERSON_NAME_MESSAGE;

  const firstKey = firstTokens.map(fold).join(" ");
  const lastKey = lastCore.map(fold).join(" ");
  if (firstKey && firstKey === lastKey) return REAL_PERSON_NAME_MESSAGE;

  const full = nameKey(first, last);
  if (BLOCKED_FULL.has(full)) return REAL_PERSON_NAME_MESSAGE;
  return null;
}

/** Map a signup/onboarding/profile API failure to a clean inline form message. */
export function personNameApiMessage(reason: unknown, fallback: string): string {
  const api = asApiError(reason);
  if (api) {
    if (isInvalidPersonName(api)) return REAL_PERSON_NAME_MESSAGE;
    if (api.status === 400 && api.message?.trim()) return api.message;
    if (api.message?.trim()) return api.message;
  }
  if (reason instanceof Error && reason.message.trim()) return reason.message;
  return fallback;
}

export function isInvalidPersonName(reason: unknown): boolean {
  const api = asApiError(reason);
  if (!api) return false;
  return api.code === "INVALID_PERSON_NAME" || api.details?.code === "INVALID_PERSON_NAME";
}
