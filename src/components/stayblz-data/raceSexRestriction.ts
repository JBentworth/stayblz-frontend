/**
 * Clean sex-restriction label for a race list card.
 *
 * Prefer the canonical `sexRestriction` / `sex_restriction` field a companion
 * backend can send. Fall back to older race payload keys and Equibase prose.
 * Missing sex and conditions leave the pill off rather than guessing.
 */

export type RaceSexRestriction =
  | "Fillies & Mares"
  | "Fillies"
  | "Mares"
  | "Colts & Geldings"
  | "Colts"
  | "Geldings"
  | "Open";

const CANONICAL_KEYS = ["sexRestriction", "sex_restriction"];
const FALLBACK_KEYS = [
  "sex",
  "ageSex",
  "age_sex",
  "ageSexRestriction",
  "age_sex_restriction",
  "conditions",
  "race_conditions",
  "raceConditions",
  "eligibility",
  "restrictions",
];

const FEMALE_LABELS = new Set<RaceSexRestriction>(["Fillies & Mares", "Fillies", "Mares"]);

type Loose = Record<string, unknown>;

function asRecord(value: unknown): Loose | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null;
}

function textOf(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim();
  if (Array.isArray(value)) {
    return value
      .map((item) => textOf(item))
      .filter(Boolean)
      .join(" ");
  }
  const nested = asRecord(value);
  if (!nested) return "";
  for (const key of [...CANONICAL_KEYS, ...FALLBACK_KEYS, "label", "text", "value", "name"]) {
    const inner = textOf(nested[key]);
    if (inner) return inner;
  }
  return "";
}

function fieldText(row: Loose, keys: string[]): string {
  for (const key of keys) {
    const text = textOf(row[key]);
    if (text) return text;
  }
  return "";
}

function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_/,.|]+/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9+& ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wholeCode(token: string): RaceSexRestriction | null {
  if (token === "f" || token === "filly" || token === "fillies") return "Fillies";
  if (token === "m" || token === "mare" || token === "mares") return "Mares";
  if (token === "b" || token === "fm" || token === "f m" || token === "f and m") return "Fillies & Mares";
  if (token === "c" || token === "colt" || token === "colts") return "Colts";
  if (token === "g" || token === "gelding" || token === "geldings") return "Geldings";
  if (token === "cg" || token === "c and g") return "Colts & Geldings";
  if (token === "open" || token === "none" || token === "all" || token === "any") return "Open";
  return null;
}

/** Map Equibase codes, short labels, and conditions prose onto a compact pill. */
export function normalizeRaceSexRestriction(value: unknown): RaceSexRestriction | null {
  const raw = textOf(value);
  if (!raw) return null;
  const token = fold(raw);
  if (!token) return null;

  const coded = wholeCode(token);
  if (coded) return coded;

  const filliesAndMares =
    /\b(?:fillies and mares|mares and fillies|f and m)\b/.test(token) ||
    (/\bfillies\b|\bfilly\b/.test(token) && /\bmares\b|\bmare\b/.test(token));
  if (filliesAndMares) return "Fillies & Mares";
  if (/\bfillies\b|\bfilly\b/.test(token)) return "Fillies";
  if (/\bmares\b|\bmare\b/.test(token)) return "Mares";

  const coltsAndGeldings =
    /\b(?:colts and geldings|geldings and colts|c and g)\b/.test(token) ||
    (/\bcolts?\b/.test(token) && /\bgeldings?\b/.test(token));
  if (coltsAndGeldings) return "Colts & Geldings";
  if (/\bcolts?\b/.test(token)) return "Colts";
  if (/\bgeldings?\b/.test(token)) return "Geldings";

  if (/\bopen\b/.test(token)) return "Open";
  return null;
}

export function isFemaleRaceSex(label: string | null | undefined): boolean {
  return Boolean(label && FEMALE_LABELS.has(label as RaceSexRestriction));
}

/**
 * Read a race's sex restriction. Returns null when the race payload has no
 * sex or conditions text at all, so the list does not invent Open.
 */
export function formatRaceSexRestriction(race: unknown): RaceSexRestriction | null {
  const row = asRecord(race);
  if (!row) return null;

  const canonical = fieldText(row, CANONICAL_KEYS);
  if (canonical) {
    return normalizeRaceSexRestriction(canonical) ?? "Open";
  }

  let sawFallback = false;
  for (const key of FALLBACK_KEYS) {
    const text = textOf(row[key]);
    if (!text) continue;
    sawFallback = true;
    const label = normalizeRaceSexRestriction(text);
    if (label) return label;
  }
  return sawFallback ? "Open" : null;
}
