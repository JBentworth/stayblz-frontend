import type { NominationCatalog, NominationCatalogHorse, NominationCatalogSlot } from "./types";

export type NominateKind = "offspring" | "stallion_slot";

export type NominateQuery = {
  horseId: string;
  sireSlotId: string;
  stallionName: string;
  kind: NominateKind | null;
};

function text(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function normalizeHorseName(value: string | null | undefined): string {
  return text(value).toLowerCase().replace(/\s+/g, " ");
}

export function parseNominateQuery(params: URLSearchParams): NominateQuery {
  const role = text(params.get("role") || params.get("type")).toLowerCase();
  const kind: NominateKind | null =
    role === "stallion_slot" || role === "stallion"
      ? "stallion_slot"
      : role === "offspring" || role === "horse"
        ? "offspring"
        : null;
  return {
    horseId: text(params.get("horseId")),
    sireSlotId: text(params.get("sireSlotId")),
    stallionName: text(params.get("stallionName")),
    kind,
  };
}

export function nominatePath(input: {
  horseId?: string;
  sireSlotId?: string;
  kind?: NominateKind;
  stallionName?: string;
} = {}): string {
  const query = new URLSearchParams();
  if (text(input.horseId)) query.set("horseId", text(input.horseId));
  if (text(input.sireSlotId)) query.set("sireSlotId", text(input.sireSlotId));
  if (input.kind) query.set("role", input.kind);
  if (text(input.stallionName)) query.set("stallionName", text(input.stallionName));
  const search = query.toString();
  return search ? `/challenge/nominate?${search}` : "/challenge/nominate";
}

export function matchCatalogHorse(
  catalog: NominationCatalog | null | undefined,
  horseId?: string | null,
  horseName?: string | null,
): NominationCatalogHorse | null {
  if (!catalog) return null;
  const id = text(horseId);
  if (id) {
    const byId = catalog.horses.find((horse) => horse.horseId === id);
    if (byId) return byId;
  }
  const name = normalizeHorseName(horseName);
  if (!name) return null;
  return catalog.horses.find((horse) => normalizeHorseName(horse.horseName) === name) ?? null;
}

export function matchCatalogSlot(
  catalog: NominationCatalog | null | undefined,
  sireSlotId?: string | null,
  sireName?: string | null,
): NominationCatalogSlot | null {
  if (!catalog) return null;
  const id = text(sireSlotId);
  if (id) {
    const byId = catalog.slots.find((slot) => slot.sireSlotId === id || slot.id === id);
    if (byId) return byId;
  }
  const name = normalizeHorseName(sireName);
  if (!name) return null;
  return catalog.slots.find((slot) => normalizeHorseName(slot.stallionName) === name) ?? null;
}
