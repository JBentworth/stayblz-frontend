import { MAX_STALLION_SLOTS } from "./stallionCap";
import type { ChallengeConfig, SlotScarcity } from "./types";
import { FOUNDING_WAVE_SIZE } from "./wavePricing";

export function foundingStallionSlots(
  config?: Pick<ChallengeConfig, "foundingStallionSlots" | "maxStallionSlots"> | null,
  slots?: Pick<SlotScarcity, "foundingMax"> | null,
): number {
  const fromConfig = config?.foundingStallionSlots;
  if (typeof fromConfig === "number" && Number.isFinite(fromConfig) && fromConfig > 0) return fromConfig;
  const fromSlots = slots?.foundingMax;
  if (typeof fromSlots === "number" && Number.isFinite(fromSlots) && fromSlots > 0) return fromSlots;
  const fromMax = config?.maxStallionSlots;
  if (typeof fromMax === "number" && Number.isFinite(fromMax) && fromMax > 0) return fromMax;
  return FOUNDING_WAVE_SIZE || MAX_STALLION_SLOTS;
}

export function stallionsAreUncapped(
  config?: Pick<ChallengeConfig, "uncappedStallions"> | null,
  slots?: Pick<SlotScarcity, "uncapped"> | null,
): boolean {
  if (slots?.uncapped === false) return false;
  if (config?.uncappedStallions === false) return false;
  return true;
}

export function foundingSlotsClaimedCount(filled: number, foundingMax: number): number {
  if (!Number.isFinite(filled) || !Number.isFinite(foundingMax) || foundingMax <= 0) return 0;
  return Math.max(0, Math.min(foundingMax, Math.floor(filled)));
}

export function foundingWaveCopy(claimed: number, foundingMax: number, enrolled: number, uncapped: boolean): string {
  const founding = `Founding ${foundingMax}: first ${foundingMax} slots lock the renewal rate (${claimed} / ${foundingMax} claimed)`;
  if (!uncapped) return founding;
  return `${founding}. ${enrolled} stallion${enrolled === 1 ? "" : "s"} enrolled · enrollment stays open`;
}
