import photoA from "../../assets/horses/h1.jpg";
import photoB from "../../assets/horses/h3.jpg";
import { api, ApiError } from "../../api";
import { auctionMissing } from "./api";
import { catalogBreed, showDate, textOf } from "./format";
import type { CatalogBreed } from "./types";

export type SaleFormat = "digital" | "live" | "mixed";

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asBreed(value: unknown): CatalogBreed | null {
  const raw = textOf(value).toUpperCase().replace(/[\s-]+/g, "_");
  if (raw === "TB" || raw === "THOROUGHBRED") return "thoroughbred";
  if (raw === "QH" || raw === "QUARTER_HORSE" || raw === "QUARTERHORSE") return "quarter_horse";
  return catalogBreed(value);
}

function asFormat(value: unknown): SaleFormat {
  const raw = textOf(value).toLowerCase();
  if (raw === "live") return "live";
  if (raw === "mixed") return "mixed";
  return "digital";
}

function asSale(raw: unknown): HubSale | null {
  if (!raw || typeof raw !== "object") return null;
  const bag = raw as Record<string, unknown>;
  const id = textOf(bag.id);
  const breed = asBreed(bag.breed);
  if (!id || !breed) return null;
  const status = textOf(bag.status).toLowerCase();
  return {
    id,
    name: textOf(bag.name) || "Sale",
    house: textOf(bag.companyName ?? bag.company_name ?? bag.house ?? bag.company),
    breed,
    start: textOf(bag.startDate ?? bag.start_date ?? bag.start),
    end: textOf(bag.endDate ?? bag.end_date ?? bag.end),
    location: textOf(bag.location),
    format: asFormat(bag.format ?? bag.mode),
    hips: Number(bag.hipCount ?? bag.hip_count ?? bag.hips) || 0,
    biddingOpen: bag.bidding_open === true || bag.biddingOpen === true || status === "bidding_open" || status === "in_progress",
    sourceUrl: textOf(bag.catalogUrl ?? bag.catalog_url ?? bag.sourceUrl ?? bag.source_url),
  };
}

function splitHub(sales: HubSale[]): { live: HubSale | null; upcoming: HubSale[] } {
  const now = Date.now();
  const live = sales.find((sale) => sale.biddingOpen) ?? null;
  const upcoming = sales
    .filter((sale) => sale.id !== live?.id && (!sale.end || Date.parse(sale.end) >= now - DAY))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return { live, upcoming };
}

export interface HubLoad {
  live: HubSale | null;
  upcoming: HubSale[];
  featured: FeaturedHorse[];
  example: boolean;
}

function localPhoto(value: unknown): string | undefined {
  const raw = textOf(value);
  if (!raw) return undefined;
  try {
    const url = new URL(raw, "https://stayblz-app.com");
    if (url.pathname.startsWith("/api/auctions/hips/") && url.pathname.includes("/photos/")) return `${url.pathname}${url.search}`;
  } catch {
    return safePhoto(raw);
  }
  return safePhoto(raw);
}

function asFeatured(raw: unknown, breed: CatalogBreed, saleIds: Set<string>): FeaturedHorse | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const saleId = textOf(row.saleId ?? row.sale_id);
  const rowBreed = asBreed(row.breed);
  if (rowBreed && rowBreed !== breed) return null;
  if (saleId && saleIds.size && !saleIds.has(saleId)) return null;
  const photos = Array.isArray(row.photos) ? row.photos : [];
  const photo = photos
    .map((item) => (item && typeof item === "object" ? localPhoto((item as Record<string, unknown>).url) : undefined))
    .find((item): item is string => !!item);
  const id = textOf(row.id);
  if (!id) return null;
  return {
    id,
    saleId,
    breed,
    hip: Number(row.hip) || 0,
    name: textOf(row.horseName ?? row.horse_name ?? row.name) || "Unnamed",
    sire: textOf(row.sire),
    dam: textOf(row.dam),
    seller: textOf(row.consignor ?? row.seller) || "Seller",
    sponsored: true,
    photo,
  };
}

/** Prefer GET /api/auctions (backend hub). Labeled examples only when that calendar is empty or missing. */
export async function loadHub(breed: CatalogBreed, signal?: AbortSignal): Promise<HubLoad> {
  const fallback = (): HubLoad => {
    const sample = salesFor(breed);
    return { live: sample.live, upcoming: sample.upcoming, featured: featuredFor(breed), example: true };
  };
  const code = breed === "quarter_horse" ? "QH" : "TB";
  try {
    const body = await api.get<unknown>(`/api/auctions?breed=${code}`, { signal });
    const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const list = Array.isArray(bag.sales) ? bag.sales : [];
    const sales = list.map(asSale).filter((sale): sale is HubSale => !!sale && sale.breed === breed);
    if (!sales.length) return fallback();
    const { live, upcoming } = splitHub(sales);
    let featured: FeaturedHorse[] = [];
    try {
      const feat = await api.get<unknown>("/api/auctions/featured", { signal });
      const rows = feat && typeof feat === "object" && Array.isArray((feat as Record<string, unknown>).featured) ? ((feat as Record<string, unknown>).featured as unknown[]) : [];
      const saleIds = new Set(sales.map((sale) => sale.id));
      featured = rows.map((row) => asFeatured(row, breed, saleIds)).filter((horse): horse is FeaturedHorse => !!horse);
    } catch (error) {
      if (signal?.aborted) throw error;
      featured = [];
    }
    return { live, upcoming, featured, example: false };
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

function matchFor(bag: Record<string, unknown>, name: string): { matchName?: string; matchHref?: string } {
  const horseId = textOf(bag.horseId ?? bag.horse_id);
  const stallionId = textOf(bag.stallionId ?? bag.stallion_id);
  const ownerId = textOf(bag.ownerHorseId ?? bag.owner_horse_id);
  const href = horseId
    ? `/racing/horses/${horseId}`
    : stallionId
      ? `/stallions/${stallionId}`
      : ownerId
        ? `/community/horses/${ownerId}`
        : textOf(bag.match_href);
  if (!href.startsWith("/") || href.startsWith("//")) return {};
  return { matchName: name || "This horse", matchHref: href };
}

function asHip(raw: unknown): HubHip | null {
  if (!raw || typeof raw !== "object") return null;
  const bag = raw as Record<string, unknown>;
  const id = textOf(bag.id ?? bag.hip_id);
  if (!id) return null;
  const name = textOf(bag.horseName ?? bag.horse_name ?? bag.name) || "Unnamed";
  const match = matchFor(bag, name);
  return {
    id,
    hip: Number(bag.hip) || 0,
    name,
    sex: textOf(bag.sex),
    sire: textOf(bag.sire),
    dam: textOf(bag.dam),
    consignor: textOf(bag.consignor),
    ...match,
  };
}

function remember(key: string, id: string, on: boolean): string[] {
  const next = readSet(key).filter((item) => item !== id);
  if (on) next.push(id);
  writeSet(key, next);
  return next;
}

/** One tap. A real sale id tells the hub API; an example id is remembered on this device. */
export async function setSaleAlert(id: string, on: boolean): Promise<string[]> {
  if (UUID.test(id)) {
    if (on) await api.post(`/api/auctions/${id}/watch`, { events: ["catalog_posted", "bidding_open", "starts_today", "results"] });
    else await api.delete(`/api/auctions/${id}/watch`);
  }
  return remember(ALERTS, id, on);
}

export async function setHipWatch(id: string, on: boolean): Promise<string[]> {
  if (UUID.test(id)) {
    if (on) await api.post(`/api/auctions/hips/${id}/watch`, {});
    else await api.delete(`/api/auctions/hips/${id}/watch`);
  }
  return remember(WATCHES, id, on);
}

/** Real sale from GET /api/auctions/:id. Example rows only when that call is missing and the id is a sample. */
export async function loadSale(id: string, signal?: AbortSignal): Promise<{ sale: HubSale | null; hips: HubHip[]; example: boolean }> {
  try {
    const [detail, list] = await Promise.all([
      api.get<unknown>(`/api/auctions/${encodeURIComponent(id)}`, { signal }),
      api.get<unknown>(`/api/auctions/${encodeURIComponent(id)}/hips`, { signal }).catch((error) => {
        if (signal?.aborted) throw error;
        return { hips: [] };
      }),
    ]);
    const bag = detail && typeof detail === "object" ? (detail as Record<string, unknown>) : {};
    const sale = asSale(bag.sale ?? bag);
    const rows = list && typeof list === "object" && Array.isArray((list as Record<string, unknown>).hips) ? ((list as Record<string, unknown>).hips as unknown[]) : [];
    const hips = rows.map(asHip).filter((hip): hip is HubHip => !!hip);
    if (sale) return { sale, hips, example: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (!(error instanceof ApiError) || (!auctionMissing(error) && error.status !== 404)) throw error;
  }
  const sample = saleById(id);
  if (!sample) return { sale: null, hips: [], example: false };
  return { sale: sample, hips: hipsForSale(id), example: true };
}
