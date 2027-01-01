/** Barn Watch alert clocks. Viewer times use the device zone; barn work uses the barn IANA zone. */

export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function zoneAbbr(at: Date, timeZone: string) {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
    .formatToParts(at)
    .find((row) => row.type === "timeZoneName");
  const raw = part?.value ?? timeZone;
  if (raw === "MST" || raw === "MDT") return "MT";
  if (raw === "PST" || raw === "PDT") return "PT";
  if (raw === "CST" || raw === "CDT") return "CT";
  if (raw === "EST" || raw === "EDT") return "ET";
  return raw;
}

function formatInZone(at: Date, timeZone: string) {
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
  return `${time} ${zoneAbbr(at, timeZone)}`;
}

export function formatAlertTimes(iso: string, barnTimeZone?: string | null, viewerTimeZone = deviceTimeZone()) {
  const at = new Date(iso);
  if (!Number.isFinite(at.getTime())) return { viewer: "", barn: "", differs: false };
  const viewer = formatInZone(at, viewerTimeZone);
  const barnZone = barnTimeZone && barnTimeZone.trim() ? barnTimeZone.trim() : "";
  const differs = Boolean(barnZone && barnZone !== viewerTimeZone);
  return {
    viewer,
    barn: differs ? formatInZone(at, barnZone) : "",
    differs,
  };
}
