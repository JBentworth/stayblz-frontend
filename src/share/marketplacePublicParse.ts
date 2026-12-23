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

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const next = Number(cleaned);
  return Number.isFinite(next) ? next : null;
}

function firstPositive(values: unknown[]): number | null {
  for (const value of values) {
    const next = asFiniteNumber(value);
    if (next != null && next > 0) return next;
  }
  return null;
}

/** Asking price in dollars from every public field name the listing APIs have used. */
export function askingPriceFrom(listing: Loose, root: Loose = listing): number | undefined {
  const dollars = firstPositive([
    listing.price,
    listing.askingPrice,
    listing.asking_price,
    listing.priceDollars,
    listing.price_dollars,
    root.price,
    root.askingPrice,
    root.asking_price,
  ]);
  if (dollars != null) return dollars;
  const cents = firstPositive([
    listing.priceCents,
    listing.price_cents,
    listing.askingPriceCents,
    listing.asking_price_cents,
    root.priceCents,
    root.price_cents,
    root.askingPriceCents,
    root.asking_price_cents,
  ]);
  if (cents != null) return cents / 100;
  const display = firstPositive([
    listing.priceDisplay,
    listing.price_display,
    listing.priceFormatted,
    listing.askingPriceDisplay,
    root.priceDisplay,
    root.price_display,
    root.priceFormatted,
  ]);
  return display ?? undefined;
}

/** Same-origin listing photos, including the absolute stayblz-app.com URLs the public API sends. */
export function normalizeMarketplacePhotoUrl(value: string): string {
  const url = value.trim();
  if (!url) return "";
  if (url.startsWith("https://stayblz-app.com/")) return url.slice("https://stayblz-app.com".length);
  if (url.startsWith("http://stayblz-app.com/")) return url.slice("http://stayblz-app.com".length);
  return url;
}

function photoUrlFrom(value: unknown): string {
  if (typeof value === "string" && value.trim()) return normalizeMarketplacePhotoUrl(value);
  const row = asRecord(value);
  if (!row) return "";
  return photoUrlFrom(row.url ?? row.photoUrl ?? row.src);
}

function photoKeys(photo: PublicMarketplacePhoto): string[] {
  const keys: string[] = [];
  if (photo.id) keys.push(`id:${photo.id}`);
  if (photo.kind === "video") {
    if (photo.videoUrl) keys.push(`video:${normalizeMarketplacePhotoUrl(photo.videoUrl)}`);
    else {
      const poster = normalizeMarketplacePhotoUrl(photo.posterUrl || photo.url || "");
      if (poster) keys.push(`url:${poster}`);
    }
    return keys;
  }
  const url = normalizeMarketplacePhotoUrl(photo.url || photo.posterUrl || "");
  if (url) keys.push(`url:${url}`);
  return keys;
}

/** Keep the first copy of a photo when the API repeats a cover, poster, or the same file twice. */
export function dedupeMarketplacePhotos(photos: PublicMarketplacePhoto[]): PublicMarketplacePhoto[] {
  const seen = new Set<string>();
  const unique: PublicMarketplacePhoto[] = [];
  for (const photo of photos) {
    const keys = photoKeys(photo);
    if (!keys.length || keys.some((key) => seen.has(key))) continue;
    for (const key of keys) seen.add(key);
    unique.push(photo);
  }
  return unique;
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
  if (cover && !photos.some((photo) => photoKeys(photo).includes(`url:${cover}`) || (photo.id && cover.endsWith(`/${photo.id}`)))) {
    photos.unshift({ kind: "photo", url: cover });
  }
  return dedupeMarketplacePhotos(photos);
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
  const verifiedRaw = listing.verified ?? listing.verifiedDetails ?? listing.verifiedFacts ?? root.verified ?? root.verifiedFacts;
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
    price: askingPriceFrom(listing, root),
    photos,
    documents,
    sellerName: asString(listing.sellerName) || undefined,
    mine: listing.mine === true,
    verified,
    catalog: asRecord(listing.catalog) ?? asRecord(root.catalog) ?? listing,
    media: photos,
  };
}
