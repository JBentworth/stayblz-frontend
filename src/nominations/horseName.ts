/** Placeholder names stored before a foal is named. */
const PLACEHOLDER = /^(pending|unnamed|tbd|tba|n\/a|none|-|—)$/i;

export function isPlaceholderHorseName(name: string | null | undefined): boolean {
  const text = (name ?? "").trim();
  return !text || PLACEHOLDER.test(text);
}

/** A readable label when the stored name is still Pending. */
export function displayHorseName(
  name: string | null | undefined,
  extras: { damName?: string | null; sire?: string | null; dam?: string | null; foalYear?: number | null; expectedFoal?: boolean } = {},
): string {
  const raw = (name ?? "").trim();
  if (!isPlaceholderHorseName(raw)) return raw;
  const dam = (extras.damName || extras.dam || "").trim();
  const sire = (extras.sire || "").trim();
  const year = extras.foalYear && extras.foalYear > 1900 ? extras.foalYear : null;
  if (dam && year) return `${dam} ${year} foal`;
  if (sire && dam) return `${sire} × ${dam} foal`;
  if (dam) return `${dam} foal`;
  if (sire && year) return `${sire} ${year} foal`;
  if (year) return `${year} foal`;
  return extras.expectedFoal ? "Expected foal" : "Unnamed foal";
}
