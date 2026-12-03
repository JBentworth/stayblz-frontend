import { api } from "../../api";
import type { BreedInfo } from "../stayblz-data/breed";
import { formFav, type IndexCode } from "../stayblz-data/formfavApi";
import { olderHorseFacts } from "../stayblz-data/formfavUi";
import { virtualHorsePath } from "../virtual/api";

/**
 * The header search's extra places (boss, 2026-11-29: "one search … it should pull up where the horse is in the data"):
 * US & Canada race data (Entries & Results → Horses) and your own Virtual Stayblz list, next to members and their horses.
 * Each place can fail on its own: the others still show.
 * Older horses too (boss, 2026-11-30: "all the horses … even the old horse data"): US/Canada horses out of the 30-day
 * window (Stayblz race history, then FormFav's profiles) and the earlier published racing records (/racing/horses/:id).
 */
export type RaceHit = BreedInfo & { name: string; code: IndexCode; countries: string[]; starts: number; wins: number; to: string };
export type VirtualHit = { id: string; name: string; breed: string; to: string };
export type OlderHit = { key: string; name: string; code: IndexCode; source: "history" | "formfav"; facts: string; to: string };
export type PublishedHit = { id: string; name: string; facts: string; to: string };

export const raceHorsePath = (name: string, code: IndexCode) =>
  `/stayblz-data?tab=horses&q=${encodeURIComponent(name)}&horse=${encodeURIComponent(name)}&hcode=${code}`;
/** A horse only FormFav knows (no race-by-race results here): Entries & Results → Horses opens its FormFav profile. */
export const olderHorsePath = (name: string, code: IndexCode, runnerId: number | null | undefined) =>
  `${raceHorsePath(name, code)}&older=${runnerId ?? 0}`;
export const raceSearchPath = (text: string) => `/stayblz-data?tab=horses&q=${encodeURIComponent(text)}`;

export async function searchRaceHorses(text: string, signal: AbortSignal): Promise<RaceHit[]> {
  const page = await formFav.horses({ offset: 0, limit: 4, q: text, codes: ["gallops", "harness"], countries: ["us", "ca"] }, signal);
  return page.records.slice(0, 4).map((h) => ({
    name: h.name,
    code: h.code,
    breed: h.breed,
    breedSure: h.breedSure,
    countries: h.countries,
    starts: h.starts,
    wins: h.wins,
    to: raceHorsePath(h.name, h.code),
  }));
}

/** Not raced in US/Canada in the last 30 days. Uses FormFav's search too, so it shares the same allowance. */
export async function searchOlderHorses(text: string, signal: AbortSignal): Promise<OlderHit[]> {
  const r = await formFav.olderHorses(text, ["gallops", "harness"], signal);
  return (Array.isArray(r.records) ? r.records : []).slice(0, 4).map((h) => ({
    key: `${h.source}|${h.key}|${h.runnerId ?? ""}`,
    name: h.name,
    code: h.code,
    source: h.source,
    facts: olderHorseFacts(h),
    // History horses open like race horses (the horse endpoint reads the history); FormFav-only ones need their runner id.
    to: h.source === "history" ? raceHorsePath(h.name, h.code) : olderHorsePath(h.name, h.code, h.runnerId),
  }));
}

/** Horses in the earlier published racing records (results, entries and workouts on Stayblz's racing pages). */
export async function searchPublishedHorses(text: string, signal: AbortSignal): Promise<PublishedHit[]> {
  const r = await api.get<{ horses?: { id: string; name: string; country: string | null; sire: string | null; dam: string | null }[] }>(
    `/api/public/racing/search?q=${encodeURIComponent(text)}`,
    { signal },
  );
  return (r.horses ?? []).slice(0, 4).map((h) => ({
    id: h.id,
    name: h.name,
    facts: [h.country?.toUpperCase(), h.sire || h.dam ? `${h.sire ?? "?"} – ${h.dam ?? "?"}` : null].filter(Boolean).join(" · "),
    to: `/racing/horses/${encodeURIComponent(h.id)}`,
  }));
}

// Your Virtual Stayblz list is small: read once a minute per account and matched here.
let cached: { user: string; at: number; horses: { id: string; name: string; breed: string }[] } | null = null;
export function forgetVirtualSearch() {
  cached = null;
}

export async function searchMyVirtual(text: string, userId: string, signal: AbortSignal): Promise<VirtualHit[]> {
  if (!cached || cached.user !== userId || Date.now() - cached.at > 60_000) {
    const r = await api.get<{ horses: { id: string; name: string; breed?: string }[] }>("/api/my-racing/virtual", { signal });
    cached = {
      user: userId,
      at: Date.now(),
      horses: (r.horses ?? []).map((h) => ({ id: h.id, name: h.name, breed: h.breed ?? "" })),
    };
  }
  const q = text.toLowerCase();
  return cached.horses
    .filter((h) => h.name.toLowerCase().includes(q))
    .slice(0, 4)
    .map((h) => ({ id: h.id, name: h.name, breed: h.breed, to: virtualHorsePath("personal", h.id) }));
}
