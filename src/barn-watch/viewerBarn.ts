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

export function writeViewerBarn(barn: ViewerBarn) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ barnId: barn.barnId, barnName: barn.barnName || "" }));
  } catch {
    /* Preference is optional. */
  }
}
