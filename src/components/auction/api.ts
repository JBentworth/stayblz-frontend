import { ApiError, api } from "../../api";
import { exampleHip, exampleHipsForSale, exampleHistory, exampleMatches, exampleSales } from "./fixtures";
import { historyForBreed, safeHttp, textOf } from "./format";
import { mergeSaleMedia, saleMediaFrom } from "./saleMedia";
import { HIPS_BACKEND_PAGE_CAP, HIPS_HYDRATE_IN_FLIGHT, hipsApiPage, hipsApiPageForIndex, runWithConcurrency } from "./hipsPage";
import type { AuctionSale, CatalogBreed, DamProduceRow, HipDetail, HipMatch, HipMedia, IngestInput, SaleHip, SaleRef, SalesHistoryRow } from "./types";

/**
 * Auction archive client.
 * Horses: GET /api/horses/:id/sales-history
 * Stallions: GET /api/stallions/:id/sales-history
 * Catalog: GET /api/auction/hips/:id
 * Browse: GET /api/auction/sales and GET /api/auction/sales/:id/hips?q=&sex=&page=&pageSize=
 * The hips route caps pageSize at 200. A 1,000-hip catalog page is several of those requests.
 * Dedicated sire, dam, consignor, session, and status queries are not on that route, so the
 * sale page loads the unfiltered catalog in 200-hip batches and filters in the browser.
 * `/auctions/:id` asks for the sale and hips page 0 first. Later hip pages load on demand
 * (pagination past the hips already in, a larger page size, or search/filter/sort) with at
 * most two requests in flight. The full sales list is only a fallback.
 * Superadmin: GET /api/admin/auction/matches?status=pending
 *             POST /api/admin/auction/matches/:id/confirm|reject
 *             POST /api/admin/auction/ingest
 * Missing fields are dropped. A Vercel preview (or VITE_AUCTION_EXAMPLES=1) fills an empty
 * answer with labeled sample rows. Production does not.
 */

export function auctionExamplesEnabled(): boolean {
  if (__AUCTION_EXAMPLES__) return true;
  // Local review only. A production build cannot turn samples on from the browser.
  if (!import.meta.env.DEV) return false;
  try {
    return localStorage.getItem("stayblz.auction.examples") === "1";
  } catch {
    return false;
  }
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function listFrom(body: unknown, keys: string[]): unknown[] {
  if (Array.isArray(body)) return body;
  const bag = record(body);
  if (!bag) return [];
  for (const key of keys) {
    if (Array.isArray(bag[key])) return bag[key] as unknown[];
  }
  return [];
}

function str(value: unknown): string | null {
  const text = textOf(value);
  return text || null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function saleRef(value: unknown): SaleRef | null {
  const bag = record(value);
  if (!bag) return null;
  return {
    id: str(bag.id) ?? undefined,
    name: str(bag.name) ?? undefined,
    house: str(bag.house ?? bag.auction_house ?? bag.sale_house) ?? undefined,
    breed: str(bag.breed) ?? undefined,
    year: num(bag.year),
    start_date: str(bag.start_date ?? bag.startDate) ?? undefined,
  };
}

function linesOf(value: unknown): string[] {
  if (!Array.isArray(value)) {
    const one = str(value);
    return one ? [one] : [];
  }
  return value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      const bag = record(item);
      if (!bag) return "";
      const bits = [bag.name, bag.horse, bag.text, bag.note, bag.summary, bag.record]
        .map((part) => textOf(part))
        .filter(Boolean);
      return [...new Set(bits)].join(" — ");
    })
    .filter(Boolean);
}

function produceOf(value: unknown): DamProduceRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return { record: item.trim() };
      const bag = record(item);
      if (!bag) return null;
      const row: DamProduceRow = {};
      const year = str(bag.year ?? bag.foaled ?? bag.yob);
      const name = str(bag.name ?? bag.horse ?? bag.horse_name);
      const sex = str(bag.sex);
      const sire = str(bag.sire);
      const note = str(bag.record ?? bag.summary ?? bag.notes ?? bag.note ?? bag.result);
      if (year) row.year = year;
      if (name) row.name = name;
      if (sex) row.sex = sex;
      if (sire) row.sire = sire;
      if (note) row.record = note;
      return Object.keys(row).length ? row : null;
    })
    .filter((row): row is DamProduceRow => !!row);
}

function mediaOf(value: unknown): HipMedia[] {
  if (!Array.isArray(value)) return [];
  const out: HipMedia[] = [];
  for (const item of value) {
    const bag = record(item);
    const url = safeHttp(bag ? bag.url ?? bag.href : item);
    if (!bag || !url) continue;
    out.push({ type: str(bag.type ?? bag.kind), url, host: str(bag.host), credit: str(bag.credit) });
  }
  return out;
}

function ancestor(bag: Record<string, unknown>, pedigree: Record<string, unknown> | null, keys: string[], pedKey: string): string | null {
  for (const key of keys) {
    const found = str(bag[key]);
    if (found) return found;
  }
  return pedigree ? str(pedigree[pedKey]) : null;
}

export function hipFrom(body: unknown): HipDetail | null {
  const bag = record(body);
  if (!bag) return null;
  const inner = record(bag.hip) ?? bag;
  const id = str(inner.id);
  if (!id) return null;
  const pedigree = record(inner.pedigree);
  const resultBag = record(inner.result);
  return {
    id,
    sale: saleRef(inner.sale),
    hip: str(inner.hip ?? inner.hip_number) ?? num(inner.hip ?? inner.hip_number),
    horse_name: str(inner.horse_name ?? inner.horseName ?? inner.name),
    registration_number: str(inner.registration_number ?? inner.registration ?? inner.reg_number),
    sex: str(inner.sex),
    color: str(inner.color ?? inner.colour),
    foaling_date: str(inner.foaling_date ?? inner.foaled ?? inner.foalingDate),
    sire: ancestor(inner, pedigree, ["sire"], "s"),
    dam: ancestor(inner, pedigree, ["dam"], "d"),
    damsire: ancestor(inner, pedigree, ["damsire", "dam_sire", "damSire"], "ds"),
    sire_sire: ancestor(inner, pedigree, ["sire_sire", "sireSire"], "ss"),
    sire_dam: ancestor(inner, pedigree, ["sire_dam", "sireDam"], "sd"),
    dam_dam: ancestor(inner, pedigree, ["dam_dam", "second_dam", "damDam"], "dd"),
    state_bred: str(inner.state_bred ?? inner.stateBred ?? inner.bred),
    consignor: str(inner.consignor),
    barn: str(inner.barn),
    in_foal_to: str(inner.in_foal_to ?? inner.inFoalTo),
    cover_date: str(inner.cover_date ?? inner.coverDate),
    sire_summary: str(inner.sire_summary ?? inner.sireSummary),
    dam_produce: produceOf(inner.dam_produce ?? inner.damProduce),
    family_black_type: linesOf(inner.family_black_type ?? inner.familyBlackType ?? inner.black_type),
    result: resultBag
      ? { status: str(resultBag.status), price: num(resultBag.price), buyer: str(resultBag.buyer), currency: str(resultBag.currency) }
      : inner.status
        ? { status: str(inner.status), price: num(inner.price), buyer: str(inner.buyer), currency: str(inner.currency) }
        : null,
    media: mergeSaleMedia(mediaOf(inner.media), saleMediaFrom(inner)),
    source_url: safeHttp(inner.source_url ?? inner.sourceUrl),
    horse_id: str(inner.horse_id ?? inner.horseId),
    catalog_page_id: str(inner.catalog_page_id ?? inner.catalogPageId),
  };
}

export function historyFrom(body: unknown): SalesHistoryRow[] {
  return listFrom(body, ["sales", "history", "rows", "results"])
    .map((item) => {
      const bag = record(item);
      if (!bag) return null;
      const id = str(bag.id);
      if (!id) return null;
      const sale = saleRef(bag.sale) ?? {
        id: str(bag.sale_id) ?? undefined,
        name: str(bag.sale_name) ?? undefined,
        house: str(bag.house) ?? undefined,
        breed: str(bag.breed) ?? undefined,
        year: num(bag.year),
      };
      const row: SalesHistoryRow = {
        id,
        sale,
        sale_date: str(bag.sale_date ?? bag.saleDate ?? bag.date),
        hip: str(bag.hip) ?? num(bag.hip),
        status: str(bag.status),
        price: num(bag.price),
        currency: str(bag.currency),
        buyer: str(bag.buyer),
        consignor: str(bag.consignor),
        source_url: safeHttp(bag.source_url ?? bag.sourceUrl),
        hip_id: str(bag.hip_id ?? bag.hipId),
        horse_name: str(bag.horse_name ?? bag.horseName),
        sire: str(bag.sire),
        dam: str(bag.dam),
        catalog: bag.catalog === true,
      };
      return row;
    })
    .filter((row): row is SalesHistoryRow => !!row);
}

export function salesFrom(body: unknown): AuctionSale[] {
  return listFrom(body, ["sales", "results"])
    .map((item) => {
      const bag = record(item);
      if (!bag) return null;
      const id = str(bag.id);
      if (!id) return null;
      const houseBag = record(bag.house);
      const sale: AuctionSale = {
        id,
        name: str(bag.name) ?? undefined,
        house: str(bag.houseName ?? bag.house_name) ?? str(bag.house) ?? (houseBag ? str(houseBag.name) ?? undefined : undefined),
        houseContact: houseBag
          ? {
              name: str(houseBag.name),
              websiteUrl: safeHttp(houseBag.websiteUrl ?? houseBag.website),
              phone: str(houseBag.phone),
              email: str(houseBag.email),
              fax: str(houseBag.fax),
              address: str(houseBag.address),
              mailingAddress: str(houseBag.mailingAddress),
              consignmentUrl: safeHttp(houseBag.consignmentUrl),
              contactNotes: str(houseBag.contactNotes),
            }
          : null,
        breed: str(bag.breed) ?? (houseBag ? str(houseBag.breed) ?? undefined : undefined),
        year: num(bag.year),
        start_date: str(bag.start_date ?? bag.startDate),
        end_date: str(bag.end_date ?? bag.endDate),
        location: str(bag.location),
        hip_count: num(bag.hip_count ?? bag.hipCount ?? bag.listedHips ?? bag.hips ?? bag.count),
        catalog_url: safeHttp(bag.catalog_url ?? bag.catalogUrl),
        results_url: safeHttp(bag.results_url ?? bag.resultsUrl),
        country: str(bag.country),
        when: str(bag.when),
      };
      return sale;
    })
    .filter((sale): sale is AuctionSale => !!sale);
}

export function saleHipsFrom(body: unknown): { hips: SaleHip[]; page: number; pages: number | null; more: boolean; total: number | null; pageSize: number | null } {
  const bag = record(body);
  const hips = listFrom(body, ["hips", "results", "rows"])
    .map((item) => {
      const row = record(item);
      if (!row) return null;
      const id = str(row.id ?? row.hip_id);
      if (!id) return null;
      const hip: SaleHip = {
        id,
        hip: str(row.hip) ?? num(row.hip),
        horse_name: str(row.horse_name ?? row.horseName ?? row.name),
        sex: str(row.sex),
        color: str(row.color),
        sire: str(row.sire),
        dam: str(row.dam),
        damsire: str(row.damsire ?? row.damSire ?? row.dam_sire),
        covering_sire: str(row.coveringSire ?? row.covering_sire ?? row.inFoalTo ?? row.in_foal_to),
        consignor: str(row.consignor),
        barn: str(row.barn),
        session: str(row.session ?? row.sessionLabel),
        catalog_url: safeHttp(row.catalogPageUrl ?? row.catalog_url ?? row.sourcePdfUrl ?? row.source_pdf_url),
        status: str(row.status ?? record(row.result)?.status),
        price: num(row.price ?? record(row.result)?.price),
        currency: str(row.currency ?? record(row.result)?.currency),
        buyer: str(row.buyer ?? record(row.result)?.buyer),
        catalog: row.catalog === true,
        catalogPage: row.catalogPage && typeof row.catalogPage === "object" ? row.catalogPage as SaleHip["catalogPage"] : null,
        horse_id: str(row.horse_id ?? row.horseId),
        foaling_year: num(row.foaling_year ?? row.foalingYear),
        media: saleMediaFrom(row),
        catalog_page_number: str(row.catalogPageNumber ?? row.catalog_page_number ?? row.pageNumber ?? row.page_number) ?? num(row.catalogPageNumber ?? row.pageNumber),
      };
      return hip;
    })
    .filter((hip): hip is SaleHip => !!hip);
  const rawPage = num(bag?.page);
  const page = rawPage == null ? 0 : Math.max(0, rawPage);
  const pages = num(bag?.pages);
  const more = bag?.more === true || (!!str(bag?.next) && str(bag?.next) !== null) || (pages != null && page + 1 < pages);
  const total = num(bag?.total ?? bag?.count ?? bag?.hip_count ?? bag?.hipCount);
  const pageSize = num(bag?.pageSize ?? bag?.page_size ?? bag?.limit);
  return { hips, page, pages, more, total, pageSize };
}

function candidateHref(bag: Record<string, unknown>): string | null {
  const direct = str(bag.horse_href ?? bag.profile_url ?? bag.href);
  if (direct && direct.startsWith("/") && !direct.startsWith("//")) return direct;
  const stallion = str(bag.stallion_id ?? bag.stallionId);
  if (stallion) return `/stallions/${encodeURIComponent(stallion)}`;
  const community = str(bag.community_horse_id ?? bag.communityHorseId);
  if (community) return `/community/horses/${encodeURIComponent(community)}`;
  const racing = str(bag.racing_horse_id ?? bag.racingHorseId);
  if (racing) return `/racing/horses/${encodeURIComponent(racing)}`;
  const horse = record(bag.horse);
  if (horse) {
    if (str(horse.kind) === "stallion" && str(horse.id)) return `/stallions/${encodeURIComponent(str(horse.id)!)}`;
    if (str(horse.id)) return `/racing/horses/${encodeURIComponent(str(horse.id)!)}`;
  }
  return null;
}

export function matchesFrom(body: unknown): HipMatch[] {
  return listFrom(body, ["matches", "results", "rows"])
    .map((item) => {
      const bag = record(item);
      if (!bag) return null;
      const id = str(bag.id);
      if (!id) return null;
      const hip = record(bag.hip);
      const horse = record(bag.horse);
      const sale = saleRef(bag.sale) ?? saleRef(hip?.sale);
      const match: HipMatch = {
        id,
        score: num(bag.score),
        status: str(bag.status),
        hipId: str(bag.hip_id ?? bag.hipId ?? hip?.id),
        hip: str(bag.hip_number ?? hip?.hip) ?? num(bag.hip_number ?? hip?.hip ?? (typeof bag.hip === "string" || typeof bag.hip === "number" ? bag.hip : null)),
        horseName: str(bag.horse_name ?? bag.hip_name ?? hip?.horse_name ?? hip?.name),
        saleName: str(bag.sale_name ?? sale?.name),
        house: str(bag.house ?? sale?.house),
        breed: str(bag.breed ?? sale?.breed ?? hip?.breed),
        candidateName: str(bag.candidate_name ?? bag.matched_name ?? horse?.name ?? bag.horse_match),
        candidateHref: candidateHref(bag),
        registration: str(bag.registration_number ?? bag.registration ?? hip?.registration_number),
        note: str(bag.reason ?? bag.note ?? bag.summary),
      };
      return match;
    })
    .filter((match): match is HipMatch => !!match);
}

/** 404, an unreachable new route, or a 5xx means "no auction payload yet". Auth failures do not. */
export function auctionMissing(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 401 || error.status === 403) return false;
  return error.status === 404 || error.status === 0 || error.status >= 500;
}

export interface HistoryResult {
  rows: SalesHistoryRow[];
  example: boolean;
}

export interface HipResult {
  hip: HipDetail | null;
  missing: boolean;
  error: string;
  example: boolean;
}

export interface SalesResult {
  sales: AuctionSale[];
  example: boolean;
  error: string;
}

export interface HipsPageResult {
  hips: SaleHip[];
  page: number;
  pages: number | null;
  more: boolean;
  total: number | null;
  pageSize: number | null;
  example: boolean;
  error: string;
}

export interface HipsCatalogResult {
  hips: SaleHip[];
  total: number | null;
  example: boolean;
  error: string;
  complete: boolean;
}

export interface MatchResult {
  matches: HipMatch[];
  example: boolean;
  error: string;
}

async function read(path: string, signal?: AbortSignal): Promise<unknown> {
  return api.get<unknown>(path, { signal });
}

export const auctionApi = {
  async history(subject: "horse" | "stallion", id: string, breed: string, signal?: AbortSignal): Promise<HistoryResult> {
    const path = subject === "stallion"
      ? `/api/stallions/${encodeURIComponent(id)}/sales-history`
      : `/api/horses/${encodeURIComponent(id)}/sales-history`;
    const samples = () => historyForBreed(exampleHistory, breed);
    try {
      const received = historyFrom(await read(path, signal));
      const rows = historyForBreed(received, breed);
      if (received.length) return { rows, example: false };
      if (auctionExamplesEnabled()) return { rows: samples(), example: samples().length > 0 };
      return { rows: [], example: false };
    } catch (error) {
      if (signal?.aborted) throw error;
      if (auctionExamplesEnabled() && auctionMissing(error)) {
        const rows = samples();
        return { rows, example: rows.length > 0 };
      }
      return { rows: [], example: false };
    }
  },

  async hip(id: string, signal?: AbortSignal): Promise<HipResult> {
    try {
      const hip = hipFrom(await read(`/api/auction/hips/${encodeURIComponent(id)}`, signal));
      if (hip) return { hip, missing: false, error: "", example: false };
      return substituteHip(id, true, "");
    } catch (error) {
      if (signal?.aborted) throw error;
      const missing = error instanceof ApiError && error.status === 404;
      if (auctionExamplesEnabled() && (auctionMissing(error) || missing)) return substituteHip(id, missing, "");
      return {
        hip: null,
        missing,
        error: missing ? "" : error instanceof Error ? error.message : "This catalog page could not be loaded.",
        example: false,
      };
    }
  },

  async sale(id: string, signal?: AbortSignal): Promise<AuctionSale | null> {
    try {
      const body = record(await read(`/api/auction/sales/${encodeURIComponent(id)}`, signal));
      const sale = salesFrom({ sales: body?.sale ? [body.sale] : [] })[0];
      return sale ?? null;
    } catch (error) {
      if (signal?.aborted) throw error;
      return null;
    }
  },

  async sales(signal?: AbortSignal): Promise<SalesResult> {
    try {
      const sales = salesFrom(await read("/api/auction/sales?pageSize=200", signal));
      if (sales.length) return { sales, example: false, error: "" };
      if (auctionExamplesEnabled()) return { sales: exampleSales, example: true, error: "" };
      return { sales: [], example: false, error: "" };
    } catch (error) {
      if (signal?.aborted) throw error;
      if (auctionExamplesEnabled() && auctionMissing(error)) return { sales: exampleSales, example: true, error: "" };
      return { sales: [], example: false, error: error instanceof Error ? error.message : "Auctions could not be loaded." };
    }
  },

  async saleHips(saleId: string, query: string, page: number, signal?: AbortSignal, sex = "", pageSize = HIPS_BACKEND_PAGE_CAP): Promise<HipsPageResult> {
    return saleHipsByApiPage(saleId, query, hipsApiPage(page), signal, sex, pageSize);
  },

  /**
   * Loads every hip that matches search and sex. The live hips route refuses
   * pageSize above 200, so this walks 200-row pages. Search totals from the
   * API are the whole sale, so a filtered catalog keeps going until `more` is false.
   */
  async saleHipCatalog(
    saleId: string,
    query: string,
    signal?: AbortSignal,
    sex = "",
    onChunk?: (hips: SaleHip[], meta: { total: number | null; done: boolean }) => void,
  ): Promise<HipsCatalogResult> {
    const first = await saleHipsByApiPage(saleId, query, 0, signal, sex, HIPS_BACKEND_PAGE_CAP);
    if (first.error && !first.hips.length) return { hips: [], total: first.total, example: first.example, error: first.error, complete: false };
    return walkSaleHipPages(saleId, query, sex, signal, onChunk, [first.hips], first);
  },

  /**
   * First unfiltered hip page for one sale. Later pages stay unloaded until
   * `saleHipIndexEnsure` asks for them. Cached in memory per sale.
   */
  async saleHipIndex(
    saleId: string,
    signal?: AbortSignal,
    onChunk?: (hips: SaleHip[], meta: { total: number | null; done: boolean }) => void,
  ): Promise<HipsCatalogResult> {
    const cached = hipIndexCache.get(saleId);
    if (cached && !cached.error) {
      onChunk?.(cached.hips.slice(), { total: cached.total, done: cached.complete });
      return cached;
    }
    const pending = hipIndexInflight.get(saleId);
    if (pending) {
      try {
        const result = await pending;
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        onChunk?.(result.hips.slice(), { total: result.total, done: result.complete && !result.error });
        return result;
      } catch (error) {
        if (signal?.aborted) throw error;
        if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
      }
    }
    const load = saleHipsByApiPage(saleId, "", 0, signal, "", HIPS_BACKEND_PAGE_CAP).then((first) => {
      const result: HipsCatalogResult = {
        hips: first.hips.slice(),
        total: first.total,
        example: first.example,
        error: first.error,
        complete: !first.error && !first.more,
      };
      if (!result.error && !signal?.aborted) hipIndexCache.set(saleId, result);
      hipIndexInflight.delete(saleId);
      onChunk?.(result.hips.slice(), { total: result.total, done: result.complete });
      return result;
    }).catch((error) => {
      hipIndexInflight.delete(saleId);
      throw error;
    });
    hipIndexInflight.set(saleId, load);
    return load;
  },

  /**
   * Load more of the unfiltered hip index. `need` is a hip count, or `"all"`
   * when search, filters, or a non-hip sort need the rest of the sale.
   */
  async saleHipIndexEnsure(
    saleId: string,
    need: number | "all",
    signal?: AbortSignal,
    onChunk?: (hips: SaleHip[], meta: { total: number | null; done: boolean }) => void,
  ): Promise<HipsCatalogResult> {
    const current = (await auctionApi.saleHipIndex(saleId, signal, onChunk));
    if (current.error || current.complete) return current;
    const wantAll = need === "all";
    const target = wantAll ? Number.POSITIVE_INFINITY : Math.max(0, Math.floor(need) || 0);
    if (!wantAll && current.hips.length >= target) {
      onChunk?.(current.hips.slice(), { total: current.total, done: false });
      return current;
    }
    const pending = hipIndexEnsureInflight.get(saleId);
    if (pending) {
      const result = await pending;
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      if (result.complete || (!wantAll && result.hips.length >= target)) {
        onChunk?.(result.hips.slice(), { total: result.total, done: result.complete && !result.error });
        return result;
      }
      return auctionApi.saleHipIndexEnsure(saleId, need, signal, onChunk);
    }
    const load = (async () => {
      const latest = hipIndexCache.get(saleId) ?? current;
      const pageHips: Array<SaleHip[] | undefined> = [];
      for (let i = 0; i < latest.hips.length; i += HIPS_BACKEND_PAGE_CAP) {
        pageHips.push(latest.hips.slice(i, i + HIPS_BACKEND_PAGE_CAP));
      }
      if (!pageHips.length) pageHips.push([]);
      const firstMeta: HipsPageResult = {
        hips: pageHips[0] ?? [],
        page: 0,
        pages: null,
        more: !latest.complete,
        total: latest.total,
        pageSize: HIPS_BACKEND_PAGE_CAP,
        example: latest.example,
        error: latest.error,
      };
      const walked = await walkSaleHipPages(saleId, "", "", signal, onChunk, pageHips, firstMeta, wantAll ? undefined : target);
      if (!walked.error && !signal?.aborted) hipIndexCache.set(saleId, walked);
      return walked;
    })().finally(() => {
      hipIndexEnsureInflight.delete(saleId);
    });
    hipIndexEnsureInflight.set(saleId, load);
    return load;
  },

  async matches(signal?: AbortSignal): Promise<MatchResult> {
    try {
      const matches = matchesFrom(await read("/api/admin/auction/matches?status=pending", signal));
      if (matches.length) return { matches, example: false, error: "" };
      if (auctionExamplesEnabled()) return { matches: exampleMatches, example: true, error: "" };
      return { matches: [], example: false, error: "" };
    } catch (error) {
      if (signal?.aborted) throw error;
      if (auctionExamplesEnabled() && auctionMissing(error)) return { matches: exampleMatches, example: true, error: "" };
      return { matches: [], example: false, error: error instanceof Error ? error.message : "Matches could not be loaded." };
    }
  },

  confirm(id: string) {
    return api.post(`/api/admin/auction/matches/${encodeURIComponent(id)}/confirm`, {});
  },
  reject(id: string) {
    return api.post(`/api/admin/auction/matches/${encodeURIComponent(id)}/reject`, {});
  },
  ingest(body: IngestInput) {
    return api.post<{ message?: string }>("/api/admin/auction/ingest", body);
  },
};

function substituteHip(id: string, missing: boolean, error: string): HipResult {
  const sample = exampleHip(id);
  if (sample && auctionExamplesEnabled()) return { hip: sample, missing: false, error: "", example: true };
  return { hip: null, missing, error, example: false };
}

const hipIndexCache = new Map<string, HipsCatalogResult>();
const hipIndexInflight = new Map<string, Promise<HipsCatalogResult>>();
const hipIndexEnsureInflight = new Map<string, Promise<HipsCatalogResult>>();

async function walkSaleHipPages(
  saleId: string,
  query: string,
  sex: string,
  signal: AbortSignal | undefined,
  onChunk: ((hips: SaleHip[], meta: { total: number | null; done: boolean }) => void) | undefined,
  pageHips: Array<SaleHip[] | undefined>,
  first: HipsPageResult,
  minCount?: number,
): Promise<HipsCatalogResult> {
  const filtered = Boolean(query.trim() || sex.trim());
  const reportedTotal = filtered ? null : first.total;
  let example = first.example;
  const publish = (done: boolean, total: number | null) => {
    const hips = contiguousSaleHips(pageHips);
    onChunk?.(hips.slice(), { total, done });
    return hips;
  };
  publish(!first.more, reportedTotal ?? (first.more ? null : first.hips.length));
  if (!first.more) {
    return { hips: contiguousSaleHips(pageHips), total: reportedTotal ?? first.hips.length, example, error: "", complete: true };
  }
  if (minCount != null && contiguousSaleHips(pageHips).length >= minCount) {
    return { hips: contiguousSaleHips(pageHips), total: reportedTotal, example, error: "", complete: false };
  }

  if (minCount != null) {
    let index = pageHips.length;
    let more = true;
    while (more && index < 100 && contiguousSaleHips(pageHips).length < minCount) {
      const page = await saleHipsByApiPage(saleId, query, hipsApiPageForIndex(index), signal, sex, HIPS_BACKEND_PAGE_CAP);
      if (page.error && !page.hips.length) {
        const hips = contiguousSaleHips(pageHips);
        return { hips, total: reportedTotal ?? hips.length, example: example || page.example, error: page.error, complete: false };
      }
      example = example || page.example;
      pageHips[index] = page.hips;
      more = page.more && page.hips.length > 0;
      index += 1;
      const next = contiguousSaleHips(pageHips);
      onChunk?.(next.slice(), { total: reportedTotal ?? (more ? null : next.length), done: !more });
    }
    const hips = contiguousSaleHips(pageHips);
    return { hips, total: reportedTotal ?? hips.length, example, error: "", complete: !more };
  }

  const knownPages = reportedTotal != null ? Math.ceil(reportedTotal / HIPS_BACKEND_PAGE_CAP) : null;
  if (knownPages && knownPages > 1) {
    let pageError = "";
    const startIndex = pageHips.length;
    const remaining = knownPages - startIndex;
    if (remaining > 0) {
      await runWithConcurrency(
        remaining,
        HIPS_HYDRATE_IN_FLIGHT,
        async (offset) => {
          const index = startIndex + offset;
          if (pageHips[index]) return;
          const page = await saleHipsByApiPage(saleId, query, hipsApiPageForIndex(index), signal, sex, HIPS_BACKEND_PAGE_CAP);
          if (page.error && !page.hips.length) {
            pageError = page.error;
            return;
          }
          example = example || page.example;
          pageHips[index] = page.hips;
          const loaded = contiguousSaleHips(pageHips);
          const done = pageHips.filter(Boolean).length >= knownPages;
          onChunk?.(loaded.slice(), { total: reportedTotal, done });
        },
        signal,
      );
    }
    const hips = contiguousSaleHips(pageHips);
    const complete = !pageError && pageHips.filter(Boolean).length >= knownPages;
    if (pageError) return { hips, total: reportedTotal, example, error: pageError, complete: false };
    onChunk?.(hips.slice(), { total: reportedTotal ?? hips.length, done: complete });
    return { hips, total: reportedTotal ?? hips.length, example, error: "", complete };
  }

  let index = pageHips.length;
  let more = true;
  while (more && index < 100) {
    if (minCount != null && contiguousSaleHips(pageHips).length >= minCount) break;
    const page = await saleHipsByApiPage(saleId, query, hipsApiPageForIndex(index), signal, sex, HIPS_BACKEND_PAGE_CAP);
    const hips = contiguousSaleHips(pageHips);
    if (page.error && !page.hips.length) return { hips, total: hips.length, example: example || page.example, error: page.error, complete: false };
    example = example || page.example;
    pageHips[index] = page.hips;
    more = page.more && page.hips.length > 0;
    index += 1;
    const next = contiguousSaleHips(pageHips);
    onChunk?.(next.slice(), { total: more ? null : next.length, done: !more });
  }
  const hips = contiguousSaleHips(pageHips);
  return { hips, total: reportedTotal ?? hips.length, example, error: "", complete: !more };
}

function contiguousSaleHips(pageHips: Array<SaleHip[] | undefined>): SaleHip[] {
  const hips: SaleHip[] = [];
  const seen = new Set<string>();
  for (const page of pageHips) {
    if (!page) break;
    for (const hip of page) {
      if (seen.has(hip.id)) continue;
      seen.add(hip.id);
      hips.push(hip);
    }
  }
  return hips;
}

function clampHipsPageSize(pageSize: number): number {
  if (!Number.isFinite(pageSize)) return HIPS_BACKEND_PAGE_CAP;
  return Math.min(HIPS_BACKEND_PAGE_CAP, Math.max(1, Math.floor(pageSize)));
}

async function saleHipsByApiPage(
  saleId: string,
  query: string,
  apiPage: number,
  signal: AbortSignal | undefined,
  sex: string,
  pageSize: number,
): Promise<HipsPageResult> {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (sex.trim()) params.set("sex", sex.trim());
  params.set("page", String(apiPage));
  params.set("pageSize", String(clampHipsPageSize(pageSize)));
  const qs = params.toString();
  try {
    const parsed = saleHipsFrom(await read(`/api/auction/sales/${encodeURIComponent(saleId)}/hips${qs ? `?${qs}` : ""}`, signal));
    if (parsed.hips.length || !auctionExamplesEnabled()) return { ...parsed, example: false, error: "" };
    return exampleHipsPage(saleId, query, apiPage);
  } catch (error) {
    if (signal?.aborted) throw error;
    if (auctionExamplesEnabled() && auctionMissing(error)) return exampleHipsPage(saleId, query, apiPage);
    return {
      hips: [],
      page: apiPage,
      pages: null,
      more: false,
      total: null,
      pageSize: clampHipsPageSize(pageSize),
      example: false,
      error: error instanceof Error ? error.message : "Hips could not be loaded.",
    };
  }
}

function exampleHipsPage(saleId: string, query: string, page: number): HipsPageResult {
  const known = exampleSales.some((sale) => sale.id === saleId);
  if (!known) return { hips: [], page, pages: null, more: false, total: 0, pageSize: HIPS_BACKEND_PAGE_CAP, example: false, error: "" };
  const hips = exampleHipsForSale(saleId, query);
  return { hips, page: 1, pages: 1, more: false, total: hips.length, pageSize: hips.length || HIPS_BACKEND_PAGE_CAP, example: true, error: "" };
}

export type { CatalogBreed };
