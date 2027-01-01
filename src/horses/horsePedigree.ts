/** Shared horse pedigree line: `Sire x Dam (Dam Sire)`. */

export type HorsePedigreeParts = {
  sire: string;
  dam: string;
  damSire: string;
};

const SIRE_KEYS = ["sire", "sire_name", "sireName"];
const DAM_KEYS = ["dam", "dam_name", "damName"];
const DAM_SIRE_KEYS = [
  "dam_sire",
  "damSire",
  "damSireName",
  "dam_sire_name",
  "broodmare_sire",
  "broodmareSire",
  "damsire",
];
const PEDIGREE_SIRE_KEYS = [...SIRE_KEYS, "s"];
const PEDIGREE_DAM_KEYS = [...DAM_KEYS, "d"];
const PEDIGREE_DAM_SIRE_KEYS = [...DAM_SIRE_KEYS, "ds"];
const NEST_KEYS = ["horse", "pedigree", "profile", "facts", "bloodstock", "card"];

const EMPTY_MARKERS = new Set(["", "-", "—", "–", "n/a", "na", "none", "unknown", "not on file", "not recorded", "not listed"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function cleanName(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const row = value as Record<string, unknown>;
    return cleanName(row.name ?? row.sire ?? row.sireName ?? row.sire_name);
  }
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || EMPTY_MARKERS.has(text.toLowerCase())) return "";
  return text;
}

function pickName(source: Record<string, unknown> | null, keys: string[]): string {
  if (!source) return "";
  for (const key of keys) {
    const name = cleanName(source[key]);
    if (name) return name;
  }
  return "";
}

function readFrom(source: unknown, depth: number): HorsePedigreeParts {
  const row = asRecord(source);
  if (!row || depth > 3) return { sire: "", dam: "", damSire: "" };

  const pedigree = asRecord(row.pedigree);
  let sire = pickName(row, SIRE_KEYS) || pickName(pedigree, PEDIGREE_SIRE_KEYS);
  let dam = pickName(row, DAM_KEYS) || pickName(pedigree, PEDIGREE_DAM_KEYS);
  let damSire = pickName(row, DAM_SIRE_KEYS) || pickName(pedigree, PEDIGREE_DAM_SIRE_KEYS);

  if (sire && dam && damSire) return { sire, dam, damSire };

  for (const key of NEST_KEYS) {
    if (key === "pedigree") continue;
    const nested = readFrom(row[key], depth + 1);
    sire = sire || nested.sire;
    dam = dam || nested.dam;
    damSire = damSire || nested.damSire;
    if (sire && dam && damSire) break;
  }

  return { sire, dam, damSire };
}

/** Read sire, dam, and dam sire from the field names used across Stayblz payloads. */
export function readHorsePedigree(source: unknown): HorsePedigreeParts {
  return readFrom(source, 0);
}

/**
 * Full line when all three exist: `Into Mischief x Songbird (Medaglia d'Oro)`.
 * Partial lines keep whatever is on file. Empty when sire, dam, and dam sire are all missing.
 */
export function formatHorsePedigree(source: unknown): string {
  const { sire, dam, damSire } = readHorsePedigree(source);
  if (!sire && !dam && !damSire) return "";
  if (sire && dam) return damSire ? `${sire} x ${dam} (${damSire})` : `${sire} x ${dam}`;
  if (!sire && dam) return damSire ? `out of ${dam} (${damSire})` : `out of ${dam}`;
  if (sire && !dam) return damSire ? `${sire} (${damSire})` : sire;
  return `(${damSire})`;
}
