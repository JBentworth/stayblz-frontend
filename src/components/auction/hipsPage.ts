/** Backend hips pages: 0 and 1 are both the first page. Page 2 is the second page. */
export const HIPS_BACKEND_PAGE_CAP = 200;

export const CATALOG_PAGE_SIZES = [10, 20, 50, 1000] as const;
export type CatalogPageSize = (typeof CATALOG_PAGE_SIZES)[number];
export const DEFAULT_CATALOG_PAGE_SIZE: CatalogPageSize = 20;
export const CATALOG_PAGE_SIZE_KEY = "stayblz.auction.hipsPageSize";

/** The auction hips route counts pages from 0. The sale page counts from 1. */
export function hipsApiPage(uiPage: number): number {
  if (!Number.isFinite(uiPage) || uiPage <= 1) return 0;
  // Page 1 is still the first backend page, so the second UI page asks for page 2.
  return Math.floor(uiPage);
}

/** API `page` value for a 0-based backend chunk index. */
export function hipsApiPageForIndex(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.floor(index) + 1;
}

/** Remaining catalog pages hydrate after first paint, with at most this many requests in flight. */
export const HIPS_HYDRATE_IN_FLIGHT = 2;

export function catalogHydrateLabel(loaded: number, total: number | null | undefined): string {
  const have = Number.isFinite(loaded) && loaded > 0 ? Math.floor(loaded) : 0;
  if (typeof total === "number" && Number.isFinite(total) && total > 0) {
    return `Loaded ${have.toLocaleString("en-US")} of ${Math.floor(total).toLocaleString("en-US")} hips. Search and filters keep updating as the rest of this catalog arrives.`;
  }
  return `Loaded ${have.toLocaleString("en-US")} hips. The rest of this catalog is still loading.`;
}

/** Runs `count` jobs with at most `concurrency` in flight. Aborts before starting the next job. */
export async function runWithConcurrency<T>(
  count: number,
  concurrency: number,
  worker: (index: number) => Promise<T>,
  signal?: AbortSignal,
): Promise<T[]> {
  const total = Math.max(0, Math.floor(count) || 0);
  const results: T[] = new Array(total);
  if (!total) return results;
  const limit = Math.max(1, Math.min(Math.floor(concurrency) || 1, total));
  let next = 0;
  const run = async () => {
    while (next < total) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const index = next;
      next += 1;
      results[index] = await worker(index);
    }
  };
  await Promise.all(Array.from({ length: limit }, () => run()));
  return results;
}

export function isCatalogPageSize(value: unknown): value is CatalogPageSize {
  return CATALOG_PAGE_SIZES.includes(Number(value) as CatalogPageSize);
}

export function readCatalogPageSize(): CatalogPageSize {
  try {
    const raw = localStorage.getItem(CATALOG_PAGE_SIZE_KEY);
    const size = Number(raw);
    if (isCatalogPageSize(size)) return size;
  } catch {
    /* Private mode still uses the default. */
  }
  return DEFAULT_CATALOG_PAGE_SIZE;
}

export function writeCatalogPageSize(size: CatalogPageSize) {
  try {
    localStorage.setItem(CATALOG_PAGE_SIZE_KEY, String(size));
  } catch {
    /* The choice still applies for this visit. */
  }
}

export function catalogPageCount(total: number, pageSize: number): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  const size = Math.max(1, Math.floor(pageSize) || DEFAULT_CATALOG_PAGE_SIZE);
  return Math.max(1, Math.ceil(total / size));
}

export function clampCatalogPage(page: number, pageCount: number): number {
  const last = Math.max(1, Math.floor(pageCount) || 1);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(last, Math.floor(page));
}

export function catalogPageSlice<T>(items: T[], page: number, pageSize: number): T[] {
  const size = Math.max(1, Math.floor(pageSize) || DEFAULT_CATALOG_PAGE_SIZE);
  const current = !Number.isFinite(page) || page < 1 ? 1 : Math.floor(page);
  const start = (current - 1) * size;
  return items.slice(start, start + size);
}

export function catalogShowingLabel(page: number, pageSize: number, total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "Showing 0 of 0";
  const size = Math.max(1, Math.floor(pageSize) || DEFAULT_CATALOG_PAGE_SIZE);
  const current = clampCatalogPage(page, catalogPageCount(total, size));
  const start = (current - 1) * size + 1;
  const end = Math.min(total, current * size);
  return `Showing ${start.toLocaleString("en-US")}–${end.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`;
}
