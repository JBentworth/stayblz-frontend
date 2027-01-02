const KEY = "stayblz.barnWatch.viewerBarn";

export type ViewerBarn = { barnId: string; barnName: string };

export function readViewerBarn(): ViewerBarn | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ViewerBarn;
    if (!parsed || typeof parsed.barnId !== "string" || !parsed.barnId) return null;
    return { barnId: parsed.barnId, barnName: typeof parsed.barnName === "string" ? parsed.barnName : "" };
  } catch {
    return null;
  }
}

export function notifiedWatchEventIds(alerts: { link?: string | null; ref?: string | null }[]): Set<string> {
  const ids = new Set<string>();
  for (const alert of alerts) {
    const link = typeof alert.link === "string" ? alert.link : "";
    const ref = typeof alert.ref === "string" ? alert.ref : "";
    try {
      const url = new URL(link, "https://stayblz.local");
      const eventId = url.searchParams.get("event");
      if (eventId) ids.add(eventId);
    } catch {
      /* Ignore a bad link. */
    }
    const refMatch = /^barn-watch:[^:]+:([^:]+):/.exec(ref);
    if (refMatch?.[1]) ids.add(refMatch[1]);
  }
  return ids;
}

export function writeViewerBarn(barn: ViewerBarn) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ barnId: barn.barnId, barnName: barn.barnName || "" }));
  } catch {
    /* Preference is optional. */
  }
}
