import type { InventoryItem } from "./types";

export type BarnHorse = InventoryItem & { trainer?: Record<string, unknown> };

/** GET /api/inventory returns `{ items }`. A horses array is accepted only as a fallback for older payloads. */
export function inventoryItemsFrom(body: unknown): BarnHorse[] {
  if (!body || typeof body !== "object") throw new Error("Invalid stable response.");
  const bag = body as { items?: unknown; horses?: unknown };
  const rows = Array.isArray(bag.items) ? bag.items : Array.isArray(bag.horses) ? bag.horses : null;
  if (!rows) throw new Error("Invalid stable response.");
  return rows as BarnHorse[];
}
