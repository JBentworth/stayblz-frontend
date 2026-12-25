import { parseMyStallionSlots } from "./parse";
import type { MyStallionSlotList } from "./types";

export function emptyMySlots(): MyStallionSlotList {
  return { slots: [] };
}

/**
 * Live GET /api/challenge/my-slots.
 * A 404, missing route, or failed read returns no slots. The public nomination
 * catalog is never used as a stand-in, so other accounts' stallions cannot leak
 * onto My Stallion Program Slots.
 */
export function mySlotsFromLiveRead(result: { ok: true; body: unknown } | { ok: false }): MyStallionSlotList {
  if (!result.ok) return emptyMySlots();
  return parseMyStallionSlots(result.body);
}
