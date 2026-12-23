import { api, ApiError } from "../../api";
import { getListing, mediaUrl, pictureUrl } from "./media";
import type { Listing } from "./options";
import { isMarketplaceListingId, parsePedigreeFromText } from "../../share/marketplaceShare";
import {
  askingPriceFrom,
  parsePublicMarketplaceListing,
  type PublicMarketplaceListing,
} from "../../share/marketplacePublicParse";

export type { PublicMarketplaceListing, PublicMarketplacePhoto } from "../../share/marketplacePublicParse";
export { parsePublicMarketplaceListing };

function listingFromMember(listing: Listing): PublicMarketplaceListing {
  const photos = (listing.media ?? (listing.cover ? [listing.cover] : [])).map((item) => {
    if (item.kind === "video") {
      const poster = pictureUrl(item) ?? "";
      return {
        id: item.id,
        kind: "video" as const,
        url: poster,
        posterUrl: poster || undefined,
        videoUrl: mediaUrl(item.id),
      };
    }
    return { id: item.id, kind: "photo" as const, url: pictureUrl(item) || mediaUrl(item.id) };
  });
  const pedigree = parsePedigreeFromText(listing.description ?? "");
  const extra = listing as Listing & Record<string, unknown>;
  return {
    id: listing.id,
    name: listing.name,
    sire: (typeof extra.sire === "string" && extra.sire) || pedigree.sire,
    dam: (typeof extra.dam === "string" && extra.dam) || pedigree.dam,
    breed: listing.breed,
    discipline: listing.discipline,
    type: listing.type,
    gender: listing.gender,
    color: listing.color,
    age: listing.age,
    foaledYear: typeof extra.foaledYear === "number" ? extra.foaledYear : undefined,
    heightIn: listing.heightIn,
    location: listing.location,
    description: listing.description ?? "",
    photoUrl: photos.find((item) => item.url)?.url ?? null,
    price: askingPriceFrom(extra) ?? (listing.price > 0 ? listing.price : undefined),
    photos,
    documents: listing.documents ?? [],
    sellerName: listing.sellerName,
    mine: listing.mine,
    verified: listing.documents?.length ? ["Registry papers on file"] : [],
    catalog: extra,
    media: photos,
  };
}

async function readJson(path: string, signal?: AbortSignal): Promise<unknown | null> {
  try {
    return await api.get<unknown>(path, { signal });
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

async function fromPublicCatalog(id: string, signal?: AbortSignal): Promise<PublicMarketplaceListing | null> {
  for (let page = 0; page < 8; page++) {
    const body = await readJson(`/api/public/marketplace?page=${page}`, signal);
    const root = body && typeof body === "object" ? (body as { listings?: unknown; more?: unknown }) : null;
    const listings = Array.isArray(root?.listings) ? root.listings : [];
    const found = listings.find((item) => item && typeof item === "object" && (item as { id?: string }).id === id);
    if (found) return parsePublicMarketplaceListing(id, { listing: found });
    if (!root?.more) break;
  }
  return null;
}

/** Load a listing for the public page. Signed-in members get the full member record first. */
export async function loadPublicMarketplaceListing(
  id: string,
  options: { signedIn: boolean; signal?: AbortSignal },
): Promise<PublicMarketplaceListing> {
  if (!isMarketplaceListingId(id)) throw new Error("This listing isn't available.");
  if (options.signedIn) {
    try {
      return listingFromMember(await getListing(id, options.signal));
    } catch (error) {
      if (!(error instanceof ApiError) || (error.status !== 401 && error.status !== 403 && error.status !== 404)) {
        if (!(error instanceof Error) || !/couldn't be loaded/i.test(error.message)) throw error;
      }
    }
  }
  // Signed-out reads use the public JSON listing. `/api/share/marketplace/:id` is Open Graph HTML
  // for Facebook crawlers and must never be requested by this page.
  const attempts = [`/api/public/marketplace/listings/${encodeURIComponent(id)}`];
  for (const path of attempts) {
    const body = await readJson(path, options.signal);
    const parsed = body ? parsePublicMarketplaceListing(id, body) : null;
    if (parsed) return parsed;
  }
  const fallback = await fromPublicCatalog(id, options.signal);
  if (fallback) return fallback;
  throw new Error("This listing is no longer available.");
}

export function memberMediaUrl(fileId: string) {
  return mediaUrl(fileId);
}
