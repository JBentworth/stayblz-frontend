/** Placeholder names stored before a foal is named. */
const PLACEHOLDER = /^(pending|unnamed|tbd|tba|n\/a|none|-|—)$/i;

export type HorseNameExtras = {
  damName?: string | null;
  sire?: string | null;
  dam?: string | null;
  foalYear?: number | null;
  expectedFoal?: boolean;
  color?: string | null;
  sex?: string | null;
  /** Barn nickname, when the stable stored one. */
  barnName?: string | null;
  nickname?: string | null;
};

export function isPlaceholderHorseName(name: string | null | undefined): boolean {
  const text = (name ?? "").trim();
  return !text || PLACEHOLDER.test(text);
}

function clean(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function detailBits(extras: HorseNameExtras): string[] {
  const sire = clean(extras.sire);
  const dam = clean(extras.damName || extras.dam);
  const color = clean(extras.color);
  const sex = clean(extras.sex);
  const year = extras.foalYear && extras.foalYear > 1900 ? extras.foalYear : null;
  const bits: string[] = [];
  if (sire && dam) bits.push(`${sire} × ${dam}`);
  else if (sire) bits.push(sire);
  else if (dam) bits.push(dam);
  const look = [color, sex].filter(Boolean).join(" ");
  if (look) bits.push(look);
  if (year) bits.push(String(year));
  return bits;
}

/**
 * A readable label when the stored name is still Pending.
 * The stored name is left unchanged. Real names pass through.
 */
export function displayHorseName(name: string | null | undefined, extras: HorseNameExtras = {}): string {
  const raw = clean(name);
  if (!isPlaceholderHorseName(raw)) return raw;
  const nickname = clean(extras.barnName || extras.nickname);
  const bits: string[] = [];
  if (nickname && !isPlaceholderHorseName(nickname)) bits.push(nickname);
  bits.push("Name pending");
  bits.push("Unregistered");
  bits.push(...detailBits(extras));
  if (extras.expectedFoal && bits.length === 2) bits.push("Expected foal");
  return bits.join(" · ");
}
