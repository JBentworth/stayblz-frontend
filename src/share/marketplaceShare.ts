/**
 * Marketplace Facebook share links and group-safe post copy.
 * Shared listing URLs used on Facebook are the Open Graph address
 * https://stayblz-app.com/share/marketplace/:id
 */
import { foalingYearFromRacingAge } from "./racingAge";
import { zoneParts } from "../appTime";
import { SHARE_ORIGIN } from "./links";
import { BREEDS, COLORS, GENDERS, formatAge, labelOf } from "../components/marketplace/options";

export const MARKETPLACE_LISTING_ID = /^[A-Za-z0-9_-]{1,80}$/;

export type MarketplaceShareListing = {
  id: string;
  name: string;
  sire?: string;
  dam?: string;
  breed: string;
  discipline?: string;
  type?: string;
  gender: string;
  color: string;
  age: number;
  foaledYear?: number | null;
  heightIn?: number;
  location: string;
  description?: string;
  photoUrl?: string | null;
  price?: number;
  verified?: string[];
};

const BANNED = [
  /\bfor sale\b/gi,
  /\bbuy now\b/gi,
  /\$\s*[\d,]+(?:\.\d{1,2})?/g,
  /\bUSD\s*[\d,]+(?:\.\d{1,2})?/gi,
];

export function isMarketplaceListingId(id: string): boolean {
  return MARKETPLACE_LISTING_ID.test(id.trim());
}

export function marketplaceListingPath(id: string): string {
  return `/marketplace/${encodeURIComponent(id.trim())}`;
}

export function marketplaceSharePath(id: string): string {
  return `/share/marketplace/${encodeURIComponent(id.trim())}`;
}

/** Canonical Open Graph URL Facebook should crawl. */
export function marketplaceShareUrl(id: string): string {
  const clean = id.trim();
  if (!isMarketplaceListingId(clean)) return `${SHARE_ORIGIN}/marketplace`;
  return `${SHARE_ORIGIN}${marketplaceSharePath(clean)}`;
}

export function marketplaceListingUrl(id: string): string {
  const clean = id.trim();
  if (!isMarketplaceListingId(clean)) return `${SHARE_ORIGIN}/marketplace`;
  return `${SHARE_ORIGIN}${marketplaceListingPath(clean)}`;
}

export function marketplaceFacebookHref(id: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(marketplaceShareUrl(id))}`;
}

export function marketplaceLoginPath(id: string): string {
  const next = isMarketplaceListingId(id) ? marketplaceListingPath(id) : "/marketplace";
  return `/login?returnTo=${encodeURIComponent(next)}`;
}

export function pedigreeLine(listing: Pick<MarketplaceShareListing, "sire" | "dam">): string {
  const sire = listing.sire?.trim() ?? "";
  const dam = listing.dam?.trim() ?? "";
  if (sire && dam) return `${sire} × ${dam}`;
  if (sire) return `By ${sire}`;
  if (dam) return `Out of ${dam}`;
  return "";
}

export function foaledYearOf(listing: Pick<MarketplaceShareListing, "age" | "foaledYear">, now: Date | number = zoneParts().year): number | null {
  const nowYear = typeof now === "number" ? now : zoneParts(now).year;
  if (typeof listing.foaledYear === "number" && listing.foaledYear >= 1980 && listing.foaledYear <= nowYear + 1) {
    return listing.foaledYear;
  }
  if (!Number.isFinite(listing.age) || listing.age < 0) return null;
  return foalingYearFromRacingAge(listing.age, nowYear);
}

export function stripCommerceWords(text: string): string {
  let next = text;
  for (const pattern of BANNED) next = next.replace(pattern, " ");
  return next.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export function containsCommerceWords(text: string): boolean {
  return BANNED.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}

function highlightOf(listing: MarketplaceShareListing): string {
  const raw = stripCommerceWords(listing.description ?? "").replace(/\s+/g, " ").trim();
  if (raw) {
    const sentence = raw.split(/(?<=[.!?])\s+/)[0] ?? raw;
    return sentence.length > 180 ? `${sentence.slice(0, 177).trim()}…` : sentence;
  }
  const bits = [
    labelOf(GENDERS, listing.gender),
    labelOf(COLORS, listing.color),
    labelOf(BREEDS, listing.breed),
    listing.location.trim(),
  ].filter(Boolean);
  return bits.length ? `${listing.name.trim() || "This horse"} — ${bits.join(" · ")}.` : "";
}

/** Group-safe Facebook post: no commerce ban words, with the Stayblz share link. */
export function groupSafeMarketplacePost(listing: MarketplaceShareListing, now = new Date()): string {
  const name = listing.name.trim() || "This horse";
  const pedigree = pedigreeLine(listing);
  const year = foaledYearOf(listing, now);
  const breed = labelOf(BREEDS, listing.breed);
  const location = listing.location.trim();
  const highlight = highlightOf(listing);
  const lines = [
    name,
    pedigree,
    [year ? `Foaled ${year}` : formatAge(listing.age), breed, location].filter(Boolean).join(" · "),
    highlight,
    "",
    `View full pedigree, race record, photos & details on Stayblz: ${marketplaceShareUrl(listing.id)}`,
  ].filter((line, index, all) => line !== "" || all[index - 1] !== "");
  return stripCommerceWords(lines.join("\n"));
}

export function parsePedigreeFromText(text: string): { sire: string; dam: string } {
  const source = text.replace(/\s+/g, " ").trim();
  if (!source) return { sire: "", dam: "" };
  const labeled = source.match(/\bsire[:\s]+([^,;×x]+?)(?:\s*[,;]|\s+dam\b|$)/i);
  const labeledDam = source.match(/\bdam[:\s]+([^,;×x]+?)(?:\s*[,;.]|$)/i);
  if (labeled?.[1] || labeledDam?.[1]) {
    return { sire: (labeled?.[1] ?? "").trim(), dam: (labeledDam?.[1] ?? "").trim() };
  }
  const cross = source.match(/\bby\s+([^,;]+?)\s+(?:out of|×|x)\s+([^,;.]+)/i);
  if (cross) return { sire: cross[1].trim(), dam: cross[2].trim() };
  const times = source.match(/([A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,4})\s*[×x]\s*([A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,4})/);
  if (times) return { sire: times[1].trim(), dam: times[2].trim() };
  return { sire: "", dam: "" };
}
