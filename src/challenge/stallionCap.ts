/** Founding Wave size. Stallion enrollment itself is uncapped after this wave. */
export const MAX_STALLION_SLOTS = 50;

export function stallionSlotFillPct(filled: number, max = MAX_STALLION_SLOTS): number {
  if (!Number.isFinite(filled) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, (filled / max) * 100));
}

export function stallionSlotsOpen(filled: number, max = MAX_STALLION_SLOTS): number {
  return Math.max(0, max - filled);
}
