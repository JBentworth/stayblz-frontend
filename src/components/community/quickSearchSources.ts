import { api } from "../../api";
import { formFav, type IndexCode } from "../stayblz-data/formfavApi";
import { virtualHorsePath } from "../virtual/api";

/**
 * The header search's extra places (boss, 2026-11-29: "one search … it should pull up where the horse is in the data"):
 * US & Canada race data (Entries & Results → Horses) and your own Virtual Stayblz list, next to members and their horses.
 * Each place can fail on its own: the others still show.
 */
export type RaceHit = { name: string; code: IndexCode; countries: string[]; starts: number; wins: number; to: string };
export type VirtualHit = { id: string; name: string; breed: string; to: string };

export const raceHorsePath = (name: string, code: IndexCode) =>
  `/stayblz-data?tab=horses&q=${encodeURIComponent(name)}&horse=${encodeURIComponent(name)}&hcode=${code}`;
export const raceSearchPath = (text: string) => `/stayblz-data?tab=horses&q=${encodeURIComponent(text)}`;

export async function searchRaceHorses(text: string, signal: AbortSignal): Promise<RaceHit[]> {
  const page = await formFav.horses({ offset: 0, limit: 4, q: text, codes: ["gallops", "harness"], countries: ["us", "ca"] }, signal);
  return page.records.slice(0, 4).map((h) => ({
    name: h.name,
    code: h.code,
    countries: h.countries,
    starts: h.starts,
    wins: h.wins,
    to: raceHorsePath(h.name, h.code),
  }));
}

// Your Virtual Stayblz list is small: read once a minute per account and matched here.
let cached: { user: string; at: number; horses: { id: string; name: string; breed: string; racing: boolean }[] } | null = null;
export function forgetVirtualSearch() {
  cached = null;
}

export async function searchMyVirtual(text: string, userId: string, signal: AbortSignal): Promise<VirtualHit[]> {
  if (!cached || cached.user !== userId || Date.now() - cached.at > 60_000) {
    const r = await api.get<{ horses: { id: string; name: string; breed?: string; formfav?: unknown }[] }>("/api/my-racing/virtual", { signal });
    cached = {
      user: userId,
      at: Date.now(),
      horses: (r.horses ?? []).map((h) => ({ id: h.id, name: h.name, breed: h.breed ?? "", racing: !!h.formfav })),
    };
  }
  const q = text.toLowerCase();
  return cached.horses
    .filter((h) => h.name.toLowerCase().includes(q))
    .slice(0, 4)
    .map((h) => ({ id: h.id, name: h.name, breed: h.breed, to: virtualHorsePath("personal", h.id, h.racing) }));
}
