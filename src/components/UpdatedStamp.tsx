import { fmtTime } from "../appTime";

type StampSource = {
  savedAt?: string | null;
  updatedAt?: string | null;
  saved?: boolean;
  stale?: boolean;
  raceUpdatedAt?: string | null;
} | null | undefined;

/** The data's own clock time: updatedAt, then savedAt, then a race result time. */
export function racingDataTimestamp(data: StampSource): string | null {
  const raw = data?.updatedAt || data?.savedAt || data?.raceUpdatedAt || null;
  if (!raw || typeof raw !== "string") return null;
  const when = new Date(raw);
  return Number.isNaN(when.getTime()) ? null : raw;
}

/** "Updated 10:14 PM MT" from an ISO timestamp. Empty when the clock time was not kept. */
export function updatedStampLabel(at: string | null | undefined): string | null {
  if (!at) return null;
  const time = fmtTime(at, { hour: "numeric", minute: "2-digit" });
  return time ? `Updated ${time} MT` : null;
}

export function racingFreshnessLabel(data: StampSource): string | null {
  return updatedStampLabel(racingDataTimestamp(data));
}

/** One freshness line for dashboard, Entries, and race sheets. */
export function UpdatedStamp({
  data,
  at,
  warn,
}: {
  data?: StampSource;
  at?: string | null;
  warn?: boolean;
}) {
  const label = updatedStampLabel(at ?? racingDataTimestamp(data));
  if (!label) return null;
  const stale = warn ?? Boolean(data?.stale);
  return (
    <p className={`sd-saved gx-glass${stale ? " is-warn" : ""}`} role="status">
      {label}
      {stale ? ". Live Stayblz Racing Data isn't available, so this may be behind." : ""}
    </p>
  );
}
