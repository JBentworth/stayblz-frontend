import type { SaleHip } from "./types";

export type LightPick = {
  id: string;
  hip: string;
  horseName: string;
  color: string;
  year: string;
  sire: string;
  dam: string;
  damsire: string;
  consignor: string;
  session: string;
  barn: string;
  catalogUrl: string;
  status: string;
  price: number | null;
};

const keyFor = (saleId: string, userId: string | null) => `stayblz.light-shortlist.v1.${userId || "guest"}.${saleId}`;

function readKey(key: string): LightPick[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((row) => row && typeof row.id === "string") : [];
  } catch {
    return [];
  }
}

function stored(pick: LightPick) {
  return {
    id: pick.id,
    hip: pick.hip,
    horseName: pick.horseName,
    color: pick.color,
    year: pick.year,
    sire: pick.sire,
    dam: pick.dam,
    damsire: pick.damsire,
    consignor: pick.consignor,
    session: pick.session,
    barn: pick.barn,
    catalogUrl: pick.catalogUrl,
    status: pick.status,
    price: pick.price,
  };
}

function writeKey(key: string, picks: LightPick[]) {
  localStorage.setItem(key, JSON.stringify(picks.map(stored)));
}

export function readLightPicks(saleId: string, userId: string | null) {
  if (userId) {
    const guest = readKey(keyFor(saleId, null));
    const mine = readKey(keyFor(saleId, userId));
    if (guest.length) {
      const seen = new Set(mine.map((row) => row.id));
      const merged = [...mine, ...guest.filter((row) => !seen.has(row.id))];
      writeKey(keyFor(saleId, userId), merged);
      localStorage.removeItem(keyFor(saleId, null));
      return merged;
    }
    return mine;
  }
  return readKey(keyFor(saleId, null));
}

export function writeLightPicks(saleId: string, userId: string | null, picks: LightPick[]) {
  writeKey(keyFor(saleId, userId), picks);
}

export function pickFromHip(hip: SaleHip): LightPick {
  return {
    id: hip.id,
    hip: hip.hip == null ? "" : String(hip.hip),
    horseName: hip.horse_name || "",
    color: hip.color || "",
    year: hip.foaling_year == null ? "" : String(hip.foaling_year),
    sire: hip.sire || "",
    dam: hip.dam || "",
    damsire: hip.damsire || "",
    consignor: hip.consignor || "",
    session: hip.session || "",
    barn: hip.barn || "",
    catalogUrl: hip.catalog_url || "",
    status: hip.status || "",
    price: hip.price ?? null,
  };
}
