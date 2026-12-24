import { ApiError, api } from "../../api";
import type { StallionCard } from "../stallions/types";
import { pickExactStallions, type SireLookupResult } from "./sireStallion";

const PUBLIC = "/api/public/stallions";

function readByName(body: unknown, sireName: string): SireLookupResult | null {
  if (!body || typeof body !== "object") return null;
  const bag = body as { listed?: unknown; stallion?: unknown; matches?: unknown };
  const rawMatches = Array.isArray(bag.matches) ? (bag.matches as Partial<StallionCard>[]) : [];
  const stallionCard = bag.stallion && typeof bag.stallion === "object" ? (bag.stallion as Partial<StallionCard>) : null;
  const matches = pickExactStallions(stallionCard ? [...rawMatches, stallionCard] : rawMatches, sireName);
  if (matches.length || bag.listed === false) {
    return {
      name: sireName,
      listed: matches.length > 0,
      stallion: matches.length === 1 ? matches[0]! : null,
      matches,
    };
  }
  return null;
}

async function searchDirectory(sireName: string, breed: string, signal?: AbortSignal): Promise<SireLookupResult> {
  const query = new URLSearchParams({ q: sireName.replace(/\s*\([A-Za-z]{2,3}\)\s*$/, "").trim(), sort: "name" });
  let pageData = await api.get<{ stallions?: StallionCard[]; more?: boolean }>(`${PUBLIC}?${query}`, { signal });
  let cards = [...(pageData.stallions ?? [])];
  let page = 0;
  while (pageData.more && page < 4) {
    page += 1;
    pageData = await api.get<{ stallions?: StallionCard[]; more?: boolean }>(`${PUBLIC}?${query}&page=${page}`, { signal });
    cards = cards.concat(pageData.stallions ?? []);
  }
  const matches = pickExactStallions(cards, sireName, breed);
  return {
    name: sireName,
    listed: matches.length > 0,
    stallion: matches.length === 1 ? matches[0] : null,
    matches,
  };
}

/** Prefer the exact-name route. If that route is not on this API yet, fall back to directory search. */
export async function lookupSireStallion(sireName: string, opts: { breed?: string; signal?: AbortSignal } = {}): Promise<SireLookupResult> {
  const name = sireName.replace(/\s+/g, " ").trim();
  if (!name) return { name: "", listed: false, stallion: null, matches: [] };
  const breed = (opts.breed ?? "").trim();
  const params = new URLSearchParams({ name });
  if (breed) params.set("breed", breed);
  try {
    const body = await api.get<unknown>(`${PUBLIC}/by-name?${params}`, { signal: opts.signal });
    const parsed = readByName(body, name);
    if (parsed) {
      if (parsed.matches.length > 1 && breed) {
        const preferred = pickExactStallions(parsed.matches, name, breed);
        return {
          ...parsed,
          matches: preferred,
          stallion: preferred.length === 1 ? preferred[0] : null,
          listed: preferred.length > 0,
        };
      }
      return parsed;
    }
  } catch (error) {
    if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 400)) throw error;
  }
  return searchDirectory(name, breed, opts.signal);
}
