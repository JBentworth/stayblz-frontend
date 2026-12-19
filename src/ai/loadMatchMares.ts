import { api } from "../api";
import { community } from "../components/community/api";
import { raceWatch } from "../components/overview/raceWatch";
import { stallionsApi } from "../components/stallions/api";
import type { InventoryMare } from "../components/stallions/MarePicker";
import { cleanMatchMares, isMareSex, isPlaceholderMare, type MatchMare } from "./matchMares";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function mareFrom(row: {
  id?: unknown;
  key?: unknown;
  name?: unknown;
  sire?: unknown;
  damSire?: unknown;
  breed?: unknown;
  pedigree?: { s?: unknown; ds?: unknown } | null;
}): MatchMare | null {
  const name = text(row.name);
  if (!name || isPlaceholderMare(name)) return null;
  const pedigree = row.pedigree && typeof row.pedigree === "object" ? row.pedigree : null;
  return {
    id: text(row.id) || text(row.key) || name,
    name,
    sire: text(row.sire) || text(pedigree?.s),
    damSire: text(row.damSire) || text(pedigree?.ds),
    breed: text(row.breed),
  };
}

async function inventoryMares(signal: AbortSignal): Promise<MatchMare[]> {
  try {
    const body = await api.get<{ mares?: InventoryMare[] }>("/api/my-horses/mares", { signal });
    return (body.mares ?? []).map((mare) => mareFrom(mare)).filter((mare): mare is MatchMare => Boolean(mare));
  } catch {
    return [];
  }
}

async function savedMares(): Promise<MatchMare[]> {
  try {
    const mares = await stallionsApi.mares();
    return mares.map((mare) => mareFrom(mare)).filter((mare): mare is MatchMare => Boolean(mare));
  } catch {
    return [];
  }
}

async function ownedMares(): Promise<MatchMare[]> {
  try {
    const me = await community.me();
    if (!me.person) return [];
    const body = await community.personHorses(me.person.id);
    return (body.horses ?? [])
      .filter((horse) => isMareSex(horse.sex))
      .map((horse) => mareFrom(horse))
      .filter((mare): mare is MatchMare => Boolean(mare));
  } catch {
    return [];
  }
}

async function watchHorses(signal: AbortSignal): Promise<MatchMare[]> {
  try {
    const body = await raceWatch(signal);
    return (body.horses ?? []).map((horse) => mareFrom({ id: horse.key, name: horse.name, breed: "" })).filter((mare): mare is MatchMare => Boolean(mare));
  } catch {
    return [];
  }
}

/** Barn mares for Stallion Match. Owned and saved mares win; race-watch fills in when those lists are empty. */
export async function loadMatchMares(signal: AbortSignal): Promise<MatchMare[]> {
  const [inventory, saved, owned] = await Promise.all([inventoryMares(signal), savedMares(), ownedMares()]);
  const mares = cleanMatchMares([...inventory, ...saved, ...owned]);
  if (mares.length) return mares;
  if (signal.aborted) return [];
  return cleanMatchMares(await watchHorses(signal));
}
