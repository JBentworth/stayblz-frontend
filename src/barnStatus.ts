import type { InventoryItem, TrackedHorse } from "./types";

const RACE_READY = new Set(["race ready", "entered", "racing"]);
const TRAINING = new Set(["in training", "training"]);
const RECOVERING = new Set(["recovering", "layup", "injured"]);

function key(status: string): string {
  return status.trim().toLowerCase();
}

/** Inventory is the barn's status of record. Tracking fills in only when inventory has none. */
export function barnStatus(inventoryStatus: string | undefined, trackingStatus: string | undefined): string {
  const barn = (inventoryStatus ?? "").trim();
  if (barn) return barn;
  return (trackingStatus ?? "").trim();
}

export function isRaceReady(status: string): boolean {
  return RACE_READY.has(key(status));
}

export function isInTraining(status: string): boolean {
  return TRAINING.has(key(status));
}

export function isRecovering(status: string): boolean {
  return RECOVERING.has(key(status));
}

/** Tracker cards read the same barn status Inventory shows. */
export function withBarnStatus(horses: TrackedHorse[], inventory: InventoryItem[] | null): TrackedHorse[] {
  if (!inventory?.length) return horses;
  const byId = new Map(inventory.map((item) => [item.id, item.status]));
  return horses.map((horse) => {
    const status = barnStatus(byId.get(horse.id), horse.status);
    return status && status !== horse.status ? { ...horse, status } : horse;
  });
}
