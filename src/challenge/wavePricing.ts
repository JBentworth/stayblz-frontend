/** Uncapped Stayblz Racing Challenge stallion-slot wave pricing. */

export const EARLY_FOUNDING_END = 10;
export const FOUNDING_TIER2_END = 25;
export const FOUNDING_WAVE_SIZE = 50;
export const GROWTH_WAVE_END = 100;

export const DEFAULT_EARLY_FOUNDING_FEE = 500;
export const DEFAULT_FOUNDING_TIER2_FEE = 1500;
export const DEFAULT_FOUNDING_TIER3_FEE = 2500;
export const DEFAULT_GROWTH_WAVE_FEE = 4000;
export const DEFAULT_OPEN_WAVE_FEE = 5000;

export const DEFAULT_SMALL_BOOK_MULTIPLIER = 0.6;
export const DEFAULT_MID_BOOK_MULTIPLIER = 1;
export const DEFAULT_COMMERCIAL_BOOK_MULTIPLIER = 1.4;

export const DEFAULT_MARES_BRED = 40;
export const MAX_SWAPS_PER_SEASON = 1;
export const DEFAULT_BONUS_POOL_SPLIT = 80;
export const DEFAULT_ADMIN_RESERVE_SPLIT = 20;

export type SlotWaveId = "early_founding" | "founding_tier2" | "founding_tier3" | "growth" | "open";
export type BookSizeId = "small" | "mid" | "commercial";

export type WaveFeeConfig = {
  earlyFoundingFee: number;
  foundingTier2Fee: number;
  foundingTier3Fee: number;
  growthWaveFee: number;
  openWaveFee: number;
  smallBookMultiplier: number;
  midBookMultiplier: number;
  commercialBookMultiplier: number;
};

export const DEFAULT_WAVE_FEES: WaveFeeConfig = {
  earlyFoundingFee: DEFAULT_EARLY_FOUNDING_FEE,
  foundingTier2Fee: DEFAULT_FOUNDING_TIER2_FEE,
  foundingTier3Fee: DEFAULT_FOUNDING_TIER3_FEE,
  growthWaveFee: DEFAULT_GROWTH_WAVE_FEE,
  openWaveFee: DEFAULT_OPEN_WAVE_FEE,
  smallBookMultiplier: DEFAULT_SMALL_BOOK_MULTIPLIER,
  midBookMultiplier: DEFAULT_MID_BOOK_MULTIPLIER,
  commercialBookMultiplier: DEFAULT_COMMERCIAL_BOOK_MULTIPLIER,
};

export const BOOK_SIZE_OPTIONS: Array<{
  id: BookSizeId;
  label: string;
  range: string;
  sampleMares: number;
}> = [
  { id: "small", label: "Small Book", range: "1–24 mares", sampleMares: 12 },
  { id: "mid", label: "Mid Book", range: "25–59 mares", sampleMares: 40 },
  { id: "commercial", label: "Commercial Book", range: "60+ mares", sampleMares: 80 },
];

export const WAVE_LADDER: Array<{
  id: SlotWaveId;
  label: string;
  range: string;
  feeKey: keyof Pick<WaveFeeConfig, "earlyFoundingFee" | "foundingTier2Fee" | "foundingTier3Fee" | "growthWaveFee" | "openWaveFee">;
  lockedRenewal: boolean;
  uncapped: boolean;
}> = [
  { id: "early_founding", label: "Early Founding", range: "#1–10", feeKey: "earlyFoundingFee", lockedRenewal: true, uncapped: false },
  { id: "founding_tier2", label: "Founding Tier 2", range: "#11–25", feeKey: "foundingTier2Fee", lockedRenewal: true, uncapped: false },
  { id: "founding_tier3", label: "Founding Tier 3", range: "#26–50", feeKey: "foundingTier3Fee", lockedRenewal: true, uncapped: false },
  { id: "growth", label: "Growth Wave", range: "#51–100", feeKey: "growthWaveFee", lockedRenewal: false, uncapped: false },
  { id: "open", label: "Open Wave", range: "#101+", feeKey: "openWaveFee", lockedRenewal: false, uncapped: true },
];

export function clampMaresBred(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MARES_BRED;
  return Math.max(1, Math.min(999, Math.round(value)));
}

export function bookSizeFromMares(maresBred: number): BookSizeId {
  const mares = clampMaresBred(maresBred);
  if (mares <= 24) return "small";
  if (mares <= 59) return "mid";
  return "commercial";
}

export function bookMultiplier(book: BookSizeId, fees: WaveFeeConfig = DEFAULT_WAVE_FEES): number {
  if (book === "small") return fees.smallBookMultiplier;
  if (book === "commercial") return fees.commercialBookMultiplier;
  return fees.midBookMultiplier;
}

export function isSlotWaveId(value: string | null | undefined): value is SlotWaveId {
  return value === "early_founding" || value === "founding_tier2" || value === "founding_tier3" || value === "growth" || value === "open";
}

export function waveForSlotNumber(slotNumber: number): SlotWaveId {
  if (slotNumber <= EARLY_FOUNDING_END) return "early_founding";
  if (slotNumber <= FOUNDING_TIER2_END) return "founding_tier2";
  if (slotNumber <= FOUNDING_WAVE_SIZE) return "founding_tier3";
  if (slotNumber <= GROWTH_WAVE_END) return "growth";
  return "open";
}

export function waveForFilledCount(filled: number): SlotWaveId {
  return waveForSlotNumber(Math.max(1, filled + 1));
}

export function isFoundingWave(wave: SlotWaveId): boolean {
  return wave === "early_founding" || wave === "founding_tier2" || wave === "founding_tier3";
}

export function waveBaseFee(wave: SlotWaveId, fees: WaveFeeConfig = DEFAULT_WAVE_FEES): number {
  if (wave === "early_founding") return fees.earlyFoundingFee;
  if (wave === "founding_tier2") return fees.foundingTier2Fee;
  if (wave === "founding_tier3") return fees.foundingTier3Fee;
  if (wave === "growth") return fees.growthWaveFee;
  return fees.openWaveFee;
}

export function waveLabel(wave: SlotWaveId): string {
  return WAVE_LADDER.find((step) => step.id === wave)?.label ?? "Open Wave";
}

export function waveRangeLabel(wave: SlotWaveId): string {
  return WAVE_LADDER.find((step) => step.id === wave)?.range ?? "#101+";
}

export function quoteStallionFee(
  filled: number,
  maresBred: number,
  fees: WaveFeeConfig = DEFAULT_WAVE_FEES,
): {
  slotNumber: number;
  wave: SlotWaveId;
  bookSize: BookSizeId;
  bookMultiplier: number;
  baseFee: number;
  amount: number;
  foundingRenewalLock: boolean;
  lockedRenewalFee: number;
  openWaveAmount: number;
  renewalSavings: number;
  earlyFoundingSlotsLeft: number;
} {
  const slotNumber = Math.max(1, Math.floor(filled) + 1);
  const wave = waveForSlotNumber(slotNumber);
  const bookSize = bookSizeFromMares(maresBred);
  const multiplier = bookMultiplier(bookSize, fees);
  const baseFee = waveBaseFee(wave, fees);
  const amount = Math.round(baseFee * multiplier);
  const foundingRenewalLock = isFoundingWave(wave);
  const lockedRenewalFee = amount;
  const openWaveAmount = Math.round(fees.openWaveFee * multiplier);
  const renewalSavings = foundingRenewalLock ? Math.max(0, openWaveAmount - amount) : 0;
  return {
    slotNumber,
    wave,
    bookSize,
    bookMultiplier: multiplier,
    baseFee,
    amount,
    foundingRenewalLock,
    lockedRenewalFee,
    openWaveAmount,
    renewalSavings,
    earlyFoundingSlotsLeft: earlyFoundingSlotsLeft(filled),
  };
}

export function foundingSlotsClaimed(filled: number): number {
  return Math.max(0, Math.min(FOUNDING_WAVE_SIZE, Math.floor(filled)));
}

/** Founding 50 progress. Stallion enrollment stays uncapped after this wave. */
export function foundingSlotCounterCopy(claimed: number, max = FOUNDING_WAVE_SIZE): string {
  return `${claimed} / ${max} Founding Slots · Uncapped`;
}

export function foundingFiftyClaimedCopy(claimed: number, max = FOUNDING_WAVE_SIZE): string {
  return `Founding 50: ${claimed} / ${max} claimed (uncapped total)`;
}

export function foundingFillPct(filled: number): number {
  return Math.max(0, Math.min(100, (foundingSlotsClaimed(filled) / FOUNDING_WAVE_SIZE) * 100));
}

export function earlyFoundingSlotsLeft(filled: number): number {
  return Math.max(0, EARLY_FOUNDING_END - Math.max(0, Math.floor(filled)));
}

export function waveFeesFromConfig(config: {
  earlyFoundingFee?: number;
  foundingTier2Fee?: number;
  foundingTier3Fee?: number;
  growthWaveFee?: number;
  openWaveFee?: number;
  smallBookMultiplier?: number;
  midBookMultiplier?: number;
  commercialBookMultiplier?: number;
} | null): WaveFeeConfig {
  if (!config) return DEFAULT_WAVE_FEES;
  return {
    earlyFoundingFee: config.earlyFoundingFee ?? DEFAULT_WAVE_FEES.earlyFoundingFee,
    foundingTier2Fee: config.foundingTier2Fee ?? DEFAULT_WAVE_FEES.foundingTier2Fee,
    foundingTier3Fee: config.foundingTier3Fee ?? DEFAULT_WAVE_FEES.foundingTier3Fee,
    growthWaveFee: config.growthWaveFee ?? DEFAULT_WAVE_FEES.growthWaveFee,
    openWaveFee: config.openWaveFee ?? DEFAULT_WAVE_FEES.openWaveFee,
    smallBookMultiplier: config.smallBookMultiplier ?? DEFAULT_WAVE_FEES.smallBookMultiplier,
    midBookMultiplier: config.midBookMultiplier ?? DEFAULT_WAVE_FEES.midBookMultiplier,
    commercialBookMultiplier: config.commercialBookMultiplier ?? DEFAULT_WAVE_FEES.commercialBookMultiplier,
  };
}

export function waveProgressCopy(fees: WaveFeeConfig = DEFAULT_WAVE_FEES): string {
  return WAVE_LADDER.map((step) => {
    const fee = fees[step.feeKey].toLocaleString("en-US");
    return `${step.label} ${step.range} $${fee}${step.uncapped ? " uncapped" : ""}`;
  }).join(" → ");
}
