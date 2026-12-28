/**
 * Horse-profile post times. ISO instants become a clock time in Stayblz Mountain Time,
 * the same zone as the race modal. Already-formatted strings stay as they are.
 * Missing values stay blank.
 */
import { APP_ZONE } from "../appTime";

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;

function formatInMountain(iso: string): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: APP_ZONE,
    timeZoneName: "short",
  }).formatToParts(new Date(at));
  const hour = parts.find((part) => part.type === "hour")?.value ?? "";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "";
  const dayPeriod = parts.find((part) => part.type === "dayPeriod")?.value ?? "";
  const zone = parts.find((part) => part.type === "timeZoneName")?.value ?? "";
  if (!hour || !minute || !dayPeriod) return "";
  return [`${hour}:${minute} ${dayPeriod}`, zone].filter(Boolean).join(" ");
}

/** Human post time such as `9:05 AM MST`. Blank when the value is missing. */
export function formatPostTime(
  value: string | null | undefined,
  _input: { timeZone?: string | null; track?: string | null } = {},
): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (!ISO_INSTANT.test(raw)) return raw.replace(/^post\s+/i, "").trim() || raw;
  return formatInMountain(raw) || "";
}
