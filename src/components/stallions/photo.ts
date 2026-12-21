import type { StallionCard, StallionPhotoCredit } from "./types";

/** http(s) image address. WebP and PNG are shown like any other picture; the browser decodes them. */
export function safeImage(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Hosts vercel.json img-src already allows. Farm CDNs stay off so the browser never logs a CSP miss. */
const CSP_IMG_HOSTS = new Set([
  "sxeienenawvnysnrtgyd.supabase.co",
  "i.ytimg.com",
  "media.tenor.com",
  "upload.wikimedia.org",
  "thumb.wikimedia.org",
  "commons.wikimedia.org",
  "live.staticflickr.com",
]);

function cspHostAllowed(host: string): boolean {
  const name = host.trim().toLowerCase();
  if (!name) return false;
  if (CSP_IMG_HOSTS.has(name)) return true;
  if (name === "giphy.com" || name.endsWith(".giphy.com")) return true;
  if (name === "stripe.com" || name.endsWith(".stripe.com")) return true;
  if (name === "stayblz-app.com" || name.endsWith(".stayblz-app.com")) return true;
  return false;
}

/** Same-origin paths and img-src hosts. Anything else would be blocked before a fallback could run. */
export function cspSafeImage(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  if (raw.startsWith("data:") || raw.startsWith("blob:")) return raw;
  const href = safeImage(raw);
  if (!href) return null;
  try {
    const url = new URL(href);
    if (typeof window !== "undefined" && url.origin === window.location.origin) return href;
    return cspHostAllowed(url.hostname) ? href : null;
  } catch {
    return null;
  }
}

function storedStallionPhoto(url: string): boolean {
  return (
    url.includes("/storage/v1/object/public/stallion-photos/") ||
    url.includes("/api/public/stallions/media/") ||
    url.startsWith("/")
  );
}

/** Prefer a stored Supabase or same-origin copy, then any other CSP-safe address. */
export function preferredStallionPhotoUrl(stallion: Pick<StallionCard, "photo" | "photoUrl">): string | null {
  const candidates = [stallion.photoUrl, stallion.photo?.url]
    .map((value) => cspSafeImage(value))
    .filter((value): value is string => !!value);
  return candidates.find(storedStallionPhoto) ?? candidates[0] ?? null;
}

/** Drop a stored "Photo:" prefix so the card never reads "Photo: Photo: Lazy E Ranch". */
export function photoCreditName(photo: Pick<StallionPhotoCredit, "credit" | "source">): string {
  const raw = photo.credit?.trim() || photo.source?.trim() || "Source";
  return raw.replace(/^(?:photo:\s*)+/i, "").trim() || "Source";
}
