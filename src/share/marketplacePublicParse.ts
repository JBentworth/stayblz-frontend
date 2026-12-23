import {
  parsePedigreeFromText,
  type MarketplaceShareListing,
} from "./marketplaceShare";

export type PublicMarketplacePhoto = {
  id?: string;
  url: string;
  alt?: string;
  kind?: "photo" | "video";
  posterUrl?: string;
  videoUrl?: string;
  label?: string;
};

export type PublicMarketplaceListing = MarketplaceShareListing & {
  photos: PublicMarketplacePhoto[];
  documents: { id: string; name: string; size: number }[];
  sellerName?: string;
  mine?: boolean;
  heightIn: number;
  discipline: string;
  type: string;
  description: string;
  catalog?: Record<string, unknown>;
  media?: PublicMarketplacePhoto[];
};

type Loose = Record<string, unknown>;

const asRecord = (value: unknown): Loose | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : null;

const asString = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const asNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

function photoUrlFrom(value: unknown): string {
  if (typeof value === "string" && value.trim()) {
    const url = value.trim();
    if (url.startsWith("/api/") || url.startsWith("https://stayblz-app.com/api/")) return url.replace("https://stayblz-app.com", "");
    return url;
  }
  const row = asRecord(value);
  if (!row) return "";
  return photoUrlFrom(row.url ?? row.photoUrl ?? row.src);
}

function photosFrom(body: Loose, listing: Loose): PublicMarketplacePhoto[] {
  const raw = listing.photos ?? listing.media ?? body.photos ?? body.media;
  const photos: PublicMarketplacePhoto[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const row = asRecord(item);
      const kind = asString(row?.kind) === "video" ? "video" : "photo";
      const id = asString(row?.id) || undefined;
      const url = photoUrlFrom(item);
      const poster = photoUrlFrom(row?.posterUrl ?? row?.poster);
      if (kind === "video") {
        const posterUrl = poster || (id ? `/api/public/marketplace/photos/${id}` : "");
        photos.push({
          id,
          kind: "video",
          url: posterUrl,
          posterUrl: posterUrl || undefined,
          videoUrl: url && url !== posterUrl ? url : id ? `/api/marketplace/media/${id}` : undefined,
          label: asString(row?.label ?? row?.caption) || undefined,
        });
        continue;
      }
      if (url) photos.push({ id, kind: "photo", url, label: asString(row?.label ?? row?.caption) || undefined });
      else if (id) photos.push({ id, kind: "photo", url: `/api/public/marketplace/photos/${id}` });
    }
  }
  const cover = photoUrlFrom(listing.photoUrl ?? listing.coverUrl ?? body.photoUrl);
  if (cover && !photos.some((photo) => photo.url === cover)) photos.unshift({ kind: "photo", url: cover });
  return photos;
}

export function parsePublicMarketplaceListing(id: string, body: unknown): PublicMarketplaceListing | null {
  const root = asRecord(body);
  if (!root) return null;
  const listing = asRecord(root.listing) ?? root;
  const listingId = asString(listing.id) || id;
  const name = asString(listing.name);
  if (!name) return null;
  const description = asString(listing.description ?? root.description);
  const parsed = parsePedigreeFromText(description);
  const photos = photosFrom(root, listing);
  const documentsRaw = listing.documents ?? root.documents;
  const documents = Array.isArray(documentsRaw)
    ? documentsRaw
        .map((item) => {
          const row = asRecord(item);
          const docId = asString(row?.id);
          const docName = asString(row?.name);
          if (!docId || !docName) return null;
          return { id: docId, name: docName, size: asNumber(row?.size) ?? 0 };
        })
        .filter((item): item is { id: string; name: string; size: number } => !!item)
    : [];
  const verifiedRaw = listing.verified ?? listing.verifiedFacts ?? listing.verifiedDetails ?? root.verified ?? root.verifiedFacts;
  const verified = Array.isArray(verifiedRaw)
    ? verifiedRaw.map((item) => (typeof item === "string" ? item.trim() : asString(asRecord(item)?.label))).filter(Boolean)
    : documents.length
      ? ["Papers on file"]
      : [];
  return {
    id: listingId,
    name,
    sire: asString(listing.sire) || parsed.sire,
    dam: asString(listing.dam) || parsed.dam,
    breed: asString(listing.breed) || "other",
    discipline: asString(listing.discipline),
    type: asString(listing.type ?? listing.horseType),
    gender: asString(listing.gender ?? listing.sex) || "other",
    color: asString(listing.color) || "other",
    age: asNumber(listing.age) ?? 0,
    foaledYear: asNumber(listing.foaledYear ?? listing.year),
    heightIn: asNumber(listing.heightIn ?? listing.height_in) ?? 0,
    location: asString(listing.location),
    description,
    photoUrl: photos[0]?.url ?? photoUrlFrom(listing.photoUrl) ?? null,
    price: asNumber(listing.price) ?? undefined,
    photos,
    documents,
    sellerName: asString(listing.sellerName) || undefined,
    mine: listing.mine === true,
    verified,
    catalog: asRecord(listing.catalog) ?? asRecord(root.catalog) ?? listing,
    media: photos,
  };
}
