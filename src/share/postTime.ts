/**
 * Horse-profile post times. ISO instants become a clock time with a short zone label.
 * Track local time is used when the track is known; otherwise Stayblz Mountain Time.
 * Already-formatted strings stay as they are. Missing values stay blank.
 */
import { APP_ZONE } from "../appTime";

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;

const TRACK_ZONES: Record<string, string> = {
  aqueduct: "America/New_York",
  "belmont park": "America/New_York",
  belmont: "America/New_York",
  saratoga: "America/New_York",
  "gulfstream park": "America/New_York",
  gulfstream: "America/New_York",
  "tampa bay downs": "America/New_York",
  "tampa bay": "America/New_York",
  laurel: "America/New_York",
  "laurel park": "America/New_York",
  pimlico: "America/New_York",
  "churchill downs": "America/New_York",
  churchill: "America/New_York",
  keeneland: "America/New_York",
  "ellis park": "America/New_York",
  turfway: "America/New_York",
  "turfway park": "America/New_York",
  "finger lakes": "America/New_York",
  "penn national": "America/New_York",
  parx: "America/New_York",
  "parx racing": "America/New_York",
  monmouth: "America/New_York",
  "monmouth park": "America/New_York",
  delaware: "America/New_York",
  "delaware park": "America/New_York",
  "colonial downs": "America/New_York",
  "charles town": "America/New_York",
  "mountaineer park": "America/New_York",
  "presque isle downs": "America/New_York",
  "suffolk downs": "America/New_York",
  "oaklawn park": "America/Chicago",
  oaklawn: "America/Chicago",
  "fair grounds": "America/Chicago",
  "lone star park": "America/Chicago",
  "lone star": "America/Chicago",
  "remington park": "America/Chicago",
  remington: "America/Chicago",
  "prairie meadows": "America/Chicago",
  canterbury: "America/Chicago",
  "canterbury park": "America/Chicago",
  hawthorne: "America/Chicago",
  "arlington park": "America/Chicago",
  arlington: "America/Chicago",
  "horseshoe indianapolis": "America/Indiana/Indianapolis",
  indiana: "America/Indiana/Indianapolis",
  "fonner park": "America/Chicago",
  "sam houston": "America/Chicago",
  "sam houston race park": "America/Chicago",
  "louisiana downs": "America/Chicago",
  "delta downs": "America/Chicago",
  "evangeline downs": "America/Chicago",
  "will rogers downs": "America/Chicago",
  "sunland park": "America/Denver",
  sunland: "America/Denver",
  albuquerque: "America/Denver",
  "arapahoe park": "America/Denver",
  "santa anita": "America/Los_Angeles",
  "santa anita park": "America/Los_Angeles",
  "del mar": "America/Los_Angeles",
  "los alamitos": "America/Los_Angeles",
  "golden gate": "America/Los_Angeles",
  "golden gate fields": "America/Los_Angeles",
  "emerald downs": "America/Los_Angeles",
  "portland meadows": "America/Los_Angeles",
  "turf paradise": "America/Phoenix",
  woodbine: "America/Toronto",
  "woodbine mohawk park": "America/Toronto",
  "hastings racecourse": "America/Vancouver",
  "century mile": "America/Edmonton",
  "century downs": "America/Edmonton",
};

function foldTrack(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function isIanaZone(value: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function trackTimeZone(track: string | null | undefined): string | null {
  const key = foldTrack(track ?? "");
  if (!key) return null;
  if (TRACK_ZONES[key]) return TRACK_ZONES[key];
  const stripped = key.replace(/\s+\(.*\)$/, "");
  return TRACK_ZONES[stripped] ?? null;
}

function zoneFor(input: { timeZone?: string | null; track?: string | null }): string {
  const fromTrack = trackTimeZone(input.track);
  if (fromTrack) return fromTrack;
  const zone = (input.timeZone ?? "").trim();
  if (zone && zone !== "America/Los_Angeles" && isIanaZone(zone)) return zone;
  return APP_ZONE;
}

function formatInZone(iso: string, timeZone: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).formatToParts(new Date(at));
  const hour = parts.find((part) => part.type === "hour")?.value ?? "";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "";
  const dayPeriod = parts.find((part) => part.type === "dayPeriod")?.value ?? "";
  const zone = parts.find((part) => part.type === "timeZoneName")?.value ?? "";
  if (!hour || !minute || !dayPeriod) return "";
  return [ `${hour}:${minute} ${dayPeriod}`, zone ].filter(Boolean).join(" ");
}

/** Human post time such as `3:25 PM CST`. Blank when the value is missing. */
export function formatPostTime(
  value: string | null | undefined,
  input: { timeZone?: string | null; track?: string | null } = {},
): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (!ISO_INSTANT.test(raw)) return raw.replace(/^post\s+/i, "").trim() || raw;
  return formatInZone(raw, zoneFor(input)) || "";
}
