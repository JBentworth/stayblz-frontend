import { ApiError, api } from "../api";
import { parseHorseCatalogLookup, parseHorseCatalogPage, type HorseCatalogLookup, type HorseCatalogPage } from "./model";

function pathFor(horseId: string) {
  return `/api/horses/${encodeURIComponent(horseId)}/catalog-page`;
}

export async function loadHorseCatalogPage(horseId: string, signal?: AbortSignal): Promise<HorseCatalogLookup> {
  try {
    const body = await api.get<unknown>(pathFor(horseId), { signal, background: true });
    return parseHorseCatalogLookup(horseId, body);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 501)) {
      return { exists: false, page: null };
    }
    throw error;
  }
}

export async function saveHorseCatalogPage(
  horseId: string,
  options: { refresh?: boolean; signal?: AbortSignal } = {},
): Promise<HorseCatalogPage> {
  const body = await api.post<unknown>(pathFor(horseId), options.refresh ? { refresh: true } : {}, {
    signal: options.signal,
    timeoutMs: 60_000,
  });
  const page = parseHorseCatalogPage(horseId, body) ?? parseHorseCatalogLookup(horseId, body).page;
  if (!page) {
    throw new ApiError(502, "The catalog page came back without horse details.", "catalog_page_empty");
  }
  return page;
}
