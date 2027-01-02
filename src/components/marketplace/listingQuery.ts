import type { Listing } from "./options";

/** Keyword match used when the listings API ignores `q`. */
export function listingMatchesKeyword(
  listing: Pick<Listing, "name" | "location" | "sellerName"> & { sire?: string; dam?: string },
  q: string,
): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [listing.name, listing.location, listing.sellerName, listing.sire, listing.dam]
    .some((value) => (value ?? "").toLowerCase().includes(needle));
}

export function listingMatchesLocation(listing: Pick<Listing, "location">, location: string): boolean {
  const needle = location.trim().toLowerCase();
  if (!needle) return true;
  return (listing.location ?? "").toLowerCase().includes(needle);
}

/** Ask the media route for a card-sized picture. Unknown query keys are ignored by older servers. */
export function cardThumbUrl(url: string | null): string | null {
  if (!url) return null;
  if (!url.includes("/api/")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}w=640`;
}
