/** Workspace Inventory linking from the signed-in member's My horses list. */

export type MyHorseLinkRow = {
  ownerHorseId: string;
  name: string;
  sex: string | null;
  breed: string | null;
  color: string | null;
  foalYear: number | null;
  status: string | null;
  sire: string | null;
  dam: string | null;
  damSire: string | null;
  alreadyLinked: boolean;
  linkedMemberHorseId: string | null;
};

export const MY_HORSE_STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "breeding", label: "Breeding" },
  { id: "racing", label: "Racing" },
  { id: "training", label: "Training" },
  { id: "resting", label: "Resting" },
  { id: "retired", label: "Retired" },
] as const;

export type MyHorseStatusFilter = (typeof MY_HORSE_STATUS_FILTERS)[number]["id"];

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed : null;
}

function year(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Normalize My horses status values, including barn labels such as "In training". */
export function myHorseStatusKey(status: string | null | undefined): string {
  const key = (status ?? "").trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!key) return "";
  if (key === "in training" || key === "training") return "training";
  if (key === "for sale") return "for_sale";
  return key.replace(/\s+/g, "_");
}

export function parseMyHorseLinkRow(value: unknown): MyHorseLinkRow | null {
  const row = asRecord(value);
  if (!row) return null;
  const ownerHorseId = text(row.ownerHorseId) ?? text(row.owner_horse_id) ?? text(row.id);
  const name = text(row.name) ?? text(row.horseName);
  if (!ownerHorseId || !name) return null;
  return {
    ownerHorseId,
    name,
    sex: text(row.sex),
    breed: text(row.breed),
    color: text(row.color),
    foalYear: year(row.foalYear ?? row.foaledYear ?? row.foal_year),
    status: text(row.status),
    sire: text(row.sire),
    dam: text(row.dam),
    damSire: text(row.damSire) ?? text(row.dam_sire),
    alreadyLinked: row.alreadyLinked === true || row.already_linked === true,
    linkedMemberHorseId: text(row.linkedMemberHorseId) ?? text(row.linked_member_horse_id),
  };
}

export function myHorsesFrom(body: unknown): MyHorseLinkRow[] {
  const bag = asRecord(body);
  const rows = bag && Array.isArray(bag.horses) ? bag.horses : Array.isArray(body) ? body : null;
  if (!rows) throw new Error("My horses response was invalid.");
  return rows.map(parseMyHorseLinkRow).filter((row): row is MyHorseLinkRow => !!row);
}

export function matchesMyHorseFilter(horse: MyHorseLinkRow, filter: MyHorseStatusFilter): boolean {
  if (filter === "all") return true;
  return myHorseStatusKey(horse.status) === filter;
}

export function myHorseFilterCounts(horses: MyHorseLinkRow[]): Record<MyHorseStatusFilter, number> {
  const counts = {
    all: horses.length,
    breeding: 0,
    racing: 0,
    training: 0,
    resting: 0,
    retired: 0,
  };
  for (const horse of horses) {
    const key = myHorseStatusKey(horse.status);
    if (key === "breeding" || key === "racing" || key === "training" || key === "resting" || key === "retired") {
      counts[key] += 1;
    }
  }
  return counts;
}

export function visibleMyHorses(
  horses: MyHorseLinkRow[],
  filter: MyHorseStatusFilter,
  query: string,
): MyHorseLinkRow[] {
  const q = query.trim().toLowerCase();
  return horses.filter((horse) => {
    if (!matchesMyHorseFilter(horse, filter)) return false;
    if (!q) return true;
    return [horse.name, horse.sire, horse.dam, horse.color, horse.sex].some((value) => (value ?? "").toLowerCase().includes(q));
  });
}

export function selectableVisibleIds(horses: MyHorseLinkRow[]): string[] {
  return horses.filter((horse) => !horse.alreadyLinked).map((horse) => horse.ownerHorseId);
}

export function allVisibleSelected(visible: MyHorseLinkRow[], selected: Iterable<string>): boolean {
  const ids = selectableVisibleIds(visible);
  if (!ids.length) return false;
  const chosen = selected instanceof Set ? selected : new Set(selected);
  return ids.every((id) => chosen.has(id));
}

export function linkButtonLabel(count: number, workspaceName: string): string {
  const noun = count === 1 ? "horse" : "horses";
  return `Link ${count} ${noun} to ${workspaceName}`;
}

export function linkedCountMessage(linkedCount: number, skippedCount: number, workspaceName: string): string {
  const linked = linkedCount === 1 ? "1 horse" : `${linkedCount} horses`;
  const skipped = skippedCount > 0 ? ` ${skippedCount} already in this workspace.` : "";
  return `Linked ${linked} to ${workspaceName}.${skipped}`;
}
