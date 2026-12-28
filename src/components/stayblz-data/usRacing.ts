/** Stayblz customer racing is United States tracks only. */

const US_CODES = new Set(["us", "usa"]);

/** Canadian courses that can still arrive from mixed race-data or TV feeds. */
const CANADIAN_TRACKS = new Set([
  "woodbine",
  "woodbine mohawk park",
  "woodbine mohawk",
  "mohawk",
  "hastings",
  "hastings racecourse",
  "century mile",
  "century downs",
  "assiniboia",
  "assiniboia downs",
  "fort erie",
  "ajax downs",
  "grande prairie",
  "northlands",
  "northlands park",
  "marquis downs",
  "rocky mountain turf club",
]);

export const US_RACING_COUNTRIES = ["us"] as const;

export function normalizeRacingCountry(country: string | null | undefined) {
  return (country ?? "").trim().toLowerCase();
}

/** Missing country stays visible so US cards that omit it still load. */
export function isUsRacingCountry(country: string | null | undefined) {
  const value = normalizeRacingCountry(country);
  return !value || US_CODES.has(value);
}

export function isNonUsRacingCountry(country: string | null | undefined) {
  const value = normalizeRacingCountry(country);
  return Boolean(value) && !US_CODES.has(value);
}

function trackKey(value: string | null | undefined) {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isCanadianTrack(slug?: string | null, name?: string | null) {
  const keys = [trackKey(slug), trackKey(name)].filter(Boolean);
  return keys.some((key) => CANADIAN_TRACKS.has(key) || key.startsWith("woodbine ") || key === "woodbine");
}

export function isUsTrack(row: { country?: string | null; slug?: string | null; track?: string | null; name?: string | null }) {
  if (isNonUsRacingCountry(row.country)) return false;
  if (isCanadianTrack(row.slug, row.track ?? row.name)) return false;
  return true;
}

export function horseInUsRacing(countries: string[] | null | undefined) {
  if (!countries?.length) return true;
  return countries.some((country) => US_CODES.has(normalizeRacingCountry(country)));
}

export function usCountriesOnly(countries: string[] | null | undefined) {
  return (countries ?? []).filter((country) => US_CODES.has(normalizeRacingCountry(country)));
}
