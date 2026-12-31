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

/** Same-origin paths and https images. img-src allows https:, and a failed load falls back to the placeholder. */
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
    return url.protocol === "https:" ? href : null;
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

/** Prefer a stored Supabase or same-origin copy, then any other https address. */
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
