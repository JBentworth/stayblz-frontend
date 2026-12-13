import photoA from "../../assets/horses/h1.jpg";
import photoB from "../../assets/horses/h3.jpg";
import { api, ApiError } from "../../api";
import { auctionMissing } from "./api";
import { catalogBreed, showDate, textOf } from "./format";
import type { CatalogBreed } from "./types";

export type SaleFormat = "digital" | "live";

export interface HubSale {
  id: string;
  name: string;
  house: string;
  breed: CatalogBreed;
  start: string;
  end: string;
  location: string;
  format: SaleFormat;
  hips: number;
  biddingOpen: boolean;
  sourceUrl: string;
}

export interface FeaturedHorse {
  id: string;
  saleId: string;
  breed: CatalogBreed;
  hip: number;
  name: string;
  sire: string;
  dam: string;
  seller: string;
  sponsored: boolean;
  /** Same-origin or approved seller upload. Missing means the glass placeholder. */
  photo?: string;
}

export interface HubHip {
  id: string;
  hip: number;
  name: string;
  sex: string;
  sire: string;
  dam: string;
  consignor: string;
  matchName?: string;
  matchHref?: string;
}

const DAY = 86_400_000;

function iso(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * DAY).toISOString();
}

const TB_LIVE = "example-tb-sale";
const QH_LIVE = "example-qh-sale";
const TB_LONG = "example-tb-long";
const QH_NEXT = "example-qh-next";
const TB_APRIL = "example-tb-april";
const TB_WINTER = "example-tb-winter";
const QH_FALL = "example-qh-fall";
const QH_RANCH = "example-qh-ranch";

export const hubSales: HubSale[] = [
  {
    id: TB_LIVE,
    name: "Example September Yearling Sale",
    house: "Example Thoroughbred House",
    breed: "thoroughbred",
    start: iso(-1),
    end: iso(3),
    location: "Example Park",
    format: "digital",
    hips: 2,
    biddingOpen: true,
    sourceUrl: "https://example.test/thoroughbred-sale",
  },
  {
    id: TB_LONG,
    name: "Example International Yearling Sale of the Very Long Named Example Consignment",
    house: "Example Thoroughbred House",
    breed: "thoroughbred",
    start: iso(18),
    end: iso(21),
    location: "Example Park",
    format: "live",
    hips: 3,
    biddingOpen: false,
    sourceUrl: "https://example.test/long-sale",
  },
  {
    id: TB_APRIL,
    name: "Example April Two-Year-Old Sale",
    house: "Example Thoroughbred House",
    breed: "thoroughbred",
    start: iso(40),
    end: iso(42),
    location: "Example Park",
    format: "digital",
    hips: 2,
    biddingOpen: false,
    sourceUrl: "https://example.test/april-sale",
  },
  {
    id: TB_WINTER,
    name: "Example Winter Mixed Sale",
    house: "Example Thoroughbred House",
    breed: "thoroughbred",
    start: iso(70),
    end: iso(72),
    location: "Example Park",
    format: "live",
    hips: 2,
    biddingOpen: false,
    sourceUrl: "https://example.test/winter-sale",
  },
  {
    id: QH_LIVE,
    name: "Example Western Yearling Sale",
    house: "Example Quarter Horse House",
    breed: "quarter_horse",
    start: iso(-1),
    end: iso(2),
    location: "Example Arena",
    format: "live",
    hips: 2,
    biddingOpen: true,
    sourceUrl: "https://example.test/quarter-horse-sale",
  },
  {
    id: QH_NEXT,
    name: "Example Summer Mixed Sale",
    house: "Example Quarter Horse House",
    breed: "quarter_horse",
    start: iso(30),
    end: iso(32),
    location: "Example Arena",
    format: "digital",
    hips: 2,
    biddingOpen: false,
    sourceUrl: "https://example.test/qh-summer",
  },
  {
    id: QH_FALL,
    name: "Example Fall Yearling Sale",
    house: "Example Quarter Horse House",
    breed: "quarter_horse",
    start: iso(48),
    end: iso(50),
    location: "Example Arena",
    format: "live",
    hips: 2,
    biddingOpen: false,
    sourceUrl: "https://example.test/qh-fall",
  },
  {
    id: QH_RANCH,
    name: "Example Ranch Reduction Sale",
    house: "Example Quarter Horse House",
    breed: "quarter_horse",
    start: iso(80),
    end: iso(81),
    location: "Example Arena",
    format: "digital",
    hips: 2,
    biddingOpen: false,
    sourceUrl: "https://example.test/qh-ranch",
  },
];

export const featuredHorses: FeaturedHorse[] = [
  { id: "feat-tb", saleId: TB_LIVE, breed: "thoroughbred", hip: 214, name: "Example Star", sire: "Example Sire", dam: "Example Dam", seller: "Example Consignor", sponsored: true, photo: photoA },
  { id: "feat-tb-2", saleId: TB_LONG, breed: "thoroughbred", hip: 18, name: "Example Moon", sire: "Example Sire", dam: "Example Moon Dam", seller: "Long Name Example Seller of Example Park", sponsored: true },
  { id: "feat-qh", saleId: QH_LIVE, breed: "quarter_horse", hip: 88, name: "Unnamed", sire: "Example Dash", dam: "Example Melody", seller: "Example Ranch", sponsored: true, photo: photoB },
  { id: "feat-qh-2", saleId: QH_NEXT, breed: "quarter_horse", hip: 12, name: "Example Melody", sire: "Example Dash", dam: "Example Song", seller: "Example Ranch", sponsored: true },
];

export const hubHips: Record<string, HubHip[]> = {
  [TB_LIVE]: [
    { id: "example-tb-hip", hip: 214, name: "Example Star", sex: "colt", sire: "Example Sire", dam: "Example Dam", consignor: "Example Consignor", matchName: "Example Star", matchHref: "/racing/horses/h0000001-0000-4000-8000-0000000000aa" },
    { id: "example-tb-hip-2", hip: 215, name: "Example Moon", sex: "filly", sire: "Example Sire", dam: "Example Moon Dam", consignor: "Example Moon Barn" },
  ],
  [TB_LONG]: [
    { id: "example-long-1", hip: 18, name: "Example Ledger", sex: "colt", sire: "Example Sire", dam: "Example Ledger Dam", consignor: "Very Long Named Example Consignment Company" },
    { id: "example-long-2", hip: 19, name: "Example Verse", sex: "filly", sire: "Example Verse Sire", dam: "Example Verse Dam", consignor: "Example Moon Barn" },
    { id: "example-long-3", hip: 20, name: "Example Harbor", sex: "colt", sire: "Example Verse Sire", dam: "Example Harbor Dam", consignor: "Example Consignor", matchName: "Example Harbor", matchHref: "/racing/horses/h0000001-0000-4000-8000-0000000000aa" },
  ],
  [QH_LIVE]: [
    { id: "example-qh-hip", hip: 88, name: "Unnamed", sex: "filly", sire: "Example Dash", dam: "Example Melody", consignor: "Example Ranch", matchName: "Example Melody filly", matchHref: "/racing/horses/h0000001-0000-4000-8000-0000000000bb" },
    { id: "example-qh-hip-2", hip: 89, name: "Example Jet", sex: "colt", sire: "Example Jet", dam: "Example Fancy", consignor: "Example Ranch" },
  ],
  [QH_NEXT]: [
    { id: "example-qh-next-1", hip: 12, name: "Example Melody", sex: "mare", sire: "Example Dash", dam: "Example Song", consignor: "Example Ranch" },
    { id: "example-qh-next-2", hip: 13, name: "Example Dutch", sex: "gelding", sire: "Example Dutch", dam: "Example Song", consignor: "Example Moon Barn" },
  ],
  [TB_APRIL]: [
    { id: "example-tb-april-1", hip: 4, name: "Example April", sex: "colt", sire: "Example Sire", dam: "Example April Dam", consignor: "Example Consignor" },
    { id: "example-tb-april-2", hip: 5, name: "Example Breeze", sex: "filly", sire: "Example Verse Sire", dam: "Example Breeze Dam", consignor: "Example Moon Barn" },
  ],
  [TB_WINTER]: [
    { id: "example-tb-winter-1", hip: 7, name: "Example Frost", sex: "colt", sire: "Example Sire", dam: "Example Frost Dam", consignor: "Example Consignor" },
  ],
  [QH_FALL]: [
    { id: "example-qh-fall-1", hip: 30, name: "Example Autumn", sex: "filly", sire: "Example Dash", dam: "Example Autumn Dam", consignor: "Example Ranch" },
  ],
  [QH_RANCH]: [
    { id: "example-qh-ranch-1", hip: 2, name: "Example Remuda", sex: "gelding", sire: "Example Jet", dam: "Example Remuda Dam", consignor: "Example Ranch" },
  ],
};

export function saleById(id: string): HubSale | undefined {
  return hubSales.find((sale) => sale.id === id);
}

export function salesFor(breed: CatalogBreed): { live: HubSale | null; upcoming: HubSale[] } {
  const now = Date.now();
  const mine = hubSales.filter((sale) => sale.breed === breed);
  const live = mine.find((sale) => sale.biddingOpen && Date.parse(sale.start) <= now && now <= Date.parse(sale.end)) ?? null;
  const upcoming = mine
    .filter((sale) => sale.id !== live?.id && Date.parse(sale.end) >= now)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return { live, upcoming };
}

export function featuredFor(breed: CatalogBreed): FeaturedHorse[] {
  return featuredHorses.filter((horse) => horse.breed === breed);
}

export function countdown(start: string, end: string, now = Date.now()): string {
  const open = Date.parse(start);
  const close = Date.parse(end);
  if (Number.isNaN(open) || Number.isNaN(close)) return "";
  if (now >= open && now <= close) return `Bids close in ${span(close - now)}`;
  if (now < open) return `Starts in ${span(open - now)}`;
  return "Sale closed";
}

function span(ms: number): string {
  const hours = Math.max(0, Math.floor(ms / 3_600_000));
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}

export function dateRange(sale: HubSale): string {
  const start = showDate(sale.start);
  const end = showDate(sale.end);
  if (start && end && start !== end) return `${start} – ${end}`;
  return start || end;
}

const ALERTS = "stayblz.auction.alerts";
const WATCHES = "stayblz.auction.watches";

function readSet(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeSet(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* The toggle still changes on screen. */
  }
}

export function alertsOn(): string[] {
  return readSet(ALERTS);
}

export function toggleAlert(id: string): string[] {
  const next = readSet(ALERTS);
  const i = next.indexOf(id);
  if (i >= 0) next.splice(i, 1);
  else next.push(id);
  writeSet(ALERTS, next);
  return next;
}

export function watchesOn(): string[] {
  return readSet(WATCHES);
}

export function toggleWatch(id: string): string[] {
  const next = readSet(WATCHES);
  const i = next.indexOf(id);
  if (i >= 0) next.splice(i, 1);
  else next.push(id);
  writeSet(WATCHES, next);
  return next;
}

function asBreed(value: unknown): CatalogBreed | null {
  return catalogBreed(value);
}

function asSale(raw: unknown): HubSale | null {
  if (!raw || typeof raw !== "object") return null;
  const bag = raw as Record<string, unknown>;
  const id = textOf(bag.id);
  const breed = asBreed(bag.breed);
  if (!id || !breed) return null;
  const format = textOf(bag.format ?? bag.mode).toLowerCase() === "live" ? "live" : "digital";
  return {
    id,
    name: textOf(bag.name) || "Sale",
    house: textOf(bag.house ?? bag.auction_house),
    breed,
    start: textOf(bag.start ?? bag.start_date),
    end: textOf(bag.end ?? bag.end_date),
    location: textOf(bag.location),
    format,
    hips: Number(bag.hips ?? bag.hip_count) || 0,
    biddingOpen: bag.bidding_open === true || bag.biddingOpen === true,
    sourceUrl: textOf(bag.source_url ?? bag.sourceUrl),
  };
}

export interface HubLoad {
  live: HubSale | null;
  upcoming: HubSale[];
  featured: FeaturedHorse[];
  example: boolean;
}

/** Prefer the auction service. Until it answers, labeled example sales fill the hub. */
export async function loadHub(breed: CatalogBreed, signal?: AbortSignal): Promise<HubLoad> {
  const fallback = (): HubLoad => {
    const sample = salesFor(breed);
    return { live: sample.live, upcoming: sample.upcoming, featured: featuredFor(breed), example: true };
  };
  try {
    const body = await api.get<unknown>(`/api/auction/upcoming?breed=${breed}`, { signal });
    const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const list = Array.isArray(bag.sales) ? bag.sales : Array.isArray(bag.upcoming) ? bag.upcoming : [];
    const upcoming = list.map(asSale).filter((sale): sale is HubSale => !!sale && sale.breed === breed);
    const live = asSale(bag.live);
    const featuredRaw = Array.isArray(bag.featured) ? bag.featured : [];
    const featured = featuredRaw
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const row = item as Record<string, unknown>;
        const rowBreed = asBreed(row.breed) ?? breed;
        if (rowBreed !== breed) return null;
        const horse: FeaturedHorse = {
          id: textOf(row.id) || `${textOf(row.hip)}`,
          saleId: textOf(row.sale_id ?? row.saleId),
          breed: rowBreed,
          hip: Number(row.hip) || 0,
          name: textOf(row.name ?? row.horse_name) || "Unnamed",
          sire: textOf(row.sire),
          dam: textOf(row.dam),
          seller: textOf(row.seller ?? row.consignor) || "Seller",
          sponsored: row.sponsored !== false,
          photo: safePhoto(row.photo ?? row.seller_photo ?? row.image),
        };
        return horse.id ? horse : null;
      })
      .filter((horse): horse is FeaturedHorse => !!horse);
    if (upcoming.length || live) return { live: live?.breed === breed ? live : null, upcoming, featured, example: false };
    return fallback();
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof ApiError && !auctionMissing(error) && error.status !== 404) throw error;
    return fallback();
  }
}

export function hipsForSale(saleId: string): HubHip[] {
  return hubHips[saleId] ?? [];
}

function safePhoto(value: unknown): string | undefined {
  const raw = textOf(value);
  if (!raw) return undefined;
  if (raw.startsWith("/") || raw.startsWith("data:image/") || raw.startsWith("blob:")) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && url.hostname.endsWith(".supabase.co")) return url.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function asHip(raw: unknown): HubHip | null {
  if (!raw || typeof raw !== "object") return null;
  const bag = raw as Record<string, unknown>;
  const id = textOf(bag.id ?? bag.hip_id);
  if (!id) return null;
  const match = bag.match && typeof bag.match === "object" ? (bag.match as Record<string, unknown>) : bag.horse && typeof bag.horse === "object" ? (bag.horse as Record<string, unknown>) : null;
  const href = textOf(match?.href ?? bag.match_href ?? bag.profile_url);
  return {
    id,
    hip: Number(bag.hip) || 0,
    name: textOf(bag.name ?? bag.horse_name) || "Unnamed",
    sex: textOf(bag.sex),
    sire: textOf(bag.sire),
    dam: textOf(bag.dam),
    consignor: textOf(bag.consignor),
    matchName: textOf(match?.name ?? bag.match_name) || undefined,
    matchHref: href.startsWith("/") && !href.startsWith("//") ? href : undefined,
  };
}

/** Real sale when the hub API has it. Example rows only when that sale is one of the samples and the API has nothing. */
export async function loadSale(id: string, signal?: AbortSignal): Promise<{ sale: HubSale | null; hips: HubHip[]; example: boolean }> {
  try {
    const body = await api.get<unknown>(`/api/auction/sales/${encodeURIComponent(id)}`, { signal });
    const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const sale = asSale(bag.sale ?? bag);
    const list = Array.isArray(bag.hips) ? bag.hips : [];
    const hips = list.map(asHip).filter((hip): hip is HubHip => !!hip);
    if (sale) return { sale, hips, example: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (!(error instanceof ApiError) || (!auctionMissing(error) && error.status !== 404)) throw error;
  }
  const sample = saleById(id);
  if (!sample) return { sale: null, hips: [], example: false };
  return { sale: sample, hips: hipsForSale(id), example: true };
}
