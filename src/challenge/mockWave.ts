import { ChallengeApiError } from "./errors";
import { mockStallionsAreEmpty } from "./mockSeason";
import {
  DEFAULT_ADMIN_RESERVE_SPLIT,
  DEFAULT_BONUS_POOL_SPLIT,
  DEFAULT_MARES_BRED,
  DEFAULT_WAVE_FEES,
  MAX_SWAPS_PER_SEASON,
  clampMaresBred,
  quoteStallionFee,
  waveLabel,
  type WaveFeeConfig,
} from "./wavePricing";
import type {
  AdminFeeConfigPatch,
  ChallengeActivityEvent,
  ChallengeActivityFeed,
  ChallengeBreed,
  MyStallionSlot,
  MyStallionSlotList,
  PricingQuote,
  SlotSwapRequest,
  SlotTransferRequest,
} from "./types";

let poolSplit = {
  pursePoolSplit: DEFAULT_BONUS_POOL_SPLIT,
  adminReserveSplit: DEFAULT_ADMIN_RESERVE_SPLIT,
};

let waveFees: WaveFeeConfig = { ...DEFAULT_WAVE_FEES };
let horseFees = {
  weanlingFee: 700,
  yearlingFee: 700,
  twoYoEntryFee: 1000,
  quarterlySustainingFee: 500,
};

let mySlots: MyStallionSlot[] = defaultMySlots();
let activity: ChallengeActivityEvent[] = defaultActivity();

function defaultMySlots(): MyStallionSlot[] {
  if (mockStallionsAreEmpty()) return [];
  return [
    {
      slotId: "11111111-1111-4111-8111-111111111111",
      slotNumber: 12,
      stallionName: "First Moonflash",
      equibaseSireId: "QH-SIRE-001",
      breed: "QH",
      wave: "founding_tier2",
      lockedRenewalFee: 1500,
      maresBred: 40,
      swapsUsed: 0,
      swapsAllowed: MAX_SWAPS_PER_SEASON,
      status: "active",
    },
    {
      slotId: "22222222-2222-4222-8222-222222222222",
      slotNumber: 18,
      stallionName: "Apollitical Jess",
      equibaseSireId: "QH-SIRE-002",
      breed: "QH",
      wave: "founding_tier2",
      lockedRenewalFee: 1500,
      maresBred: 36,
      swapsUsed: 0,
      swapsAllowed: MAX_SWAPS_PER_SEASON,
      status: "active",
    },
  ];
}

function defaultActivity(): ChallengeActivityEvent[] {
  if (mockStallionsAreEmpty()) return [];
  return [
    {
      id: "act-enroll-42",
      kind: "stallion_enrollment",
      message: "First Moonflash enrolled a transferable stallion program slot",
      createdAt: "2026-12-24T18:12:00.000Z",
      poolDelta: 2000,
    },
    {
      id: "act-nom-jewel",
      kind: "horse_nomination",
      message: "Moonflash Jewel nominated to the Stayblz Racing Challenge",
      createdAt: "2026-12-24T17:40:00.000Z",
      poolDelta: 560,
    },
    {
      id: "act-swap-jess",
      kind: "stallion_swap",
      message: "Founding Slot #18 swapped to Apollitical Jess for this season",
      createdAt: "2026-12-24T16:05:00.000Z",
      poolDelta: 0,
    },
    {
      id: "act-transfer-7",
      kind: "slot_transfer",
      message: "Transferable stallion program slot #7 moved to another Stayblz account",
      createdAt: "2026-12-24T15:22:00.000Z",
      poolDelta: 0,
    },
  ];
}

export function resetMockWaveState(): void {
  waveFees = { ...DEFAULT_WAVE_FEES };
  horseFees = {
    weanlingFee: 700,
    yearlingFee: 700,
    twoYoEntryFee: 1000,
    quarterlySustainingFee: 500,
  };
  poolSplit = {
    pursePoolSplit: DEFAULT_BONUS_POOL_SPLIT,
    adminReserveSplit: DEFAULT_ADMIN_RESERVE_SPLIT,
  };
  mySlots = defaultMySlots();
  activity = defaultActivity();
}

export function mockPoolSplit() {
  return { ...poolSplit };
}

export function mockWaveFees(): WaveFeeConfig {
  return { ...waveFees };
}

export function mockHorseNominationFees() {
  return { ...horseFees };
}

export function mockFilledSlots(breed: ChallengeBreed = "QH"): number {
  if (mockStallionsAreEmpty()) return 0;
  return breed === "TB" ? 8 : 42;
}

export function mockPricingQuote(role: string, maresBred = DEFAULT_MARES_BRED, filled?: number, breed: ChallengeBreed = "QH"): PricingQuote {
  if (role !== "stallion") {
    throw new ChallengeApiError(400, "role must be stallion.", "invalid_role");
  }
  const quote = quoteStallionFee(filled ?? mockFilledSlots(breed), clampMaresBred(maresBred), waveFees);
  return {
    role: "stallion",
    maresBred: clampMaresBred(maresBred),
    ...quote,
      waveLabel: waveLabel(quote.wave),
  };
}

export function mockActivityFeed(breed: ChallengeBreed = "QH"): ChallengeActivityFeed {
  if (mockStallionsAreEmpty()) return { breed, events: [] };
  if (breed === "TB") {
    return {
      breed,
      events: [
        {
          id: "act-enroll-tb-8",
          kind: "stallion_enrollment",
          message: "Into Mischief enrolled a Thoroughbred stallion program slot",
          createdAt: "2026-12-24T18:12:00.000Z",
          poolDelta: 700,
        },
        {
          id: "act-nom-tb-mischief",
          kind: "horse_nomination",
          message: "Pretty Mischief nominated to the Thoroughbred Challenge",
          createdAt: "2026-12-24T17:40:00.000Z",
          poolDelta: 560,
        },
      ],
    };
  }
  return { breed, events: activity.map((event) => ({ ...event })) };
}

export function mockMySlots(): MyStallionSlotList {
  return { slots: mySlots.map((slot) => ({ ...slot })) };
}

export function mockSwapStallion(slotId: string, body: SlotSwapRequest): MyStallionSlot {
  const slot = mySlots.find((row) => row.slotId === slotId);
  if (!slot) throw new ChallengeApiError(404, "That transferable stallion program slot was not found.", "slot_not_found");
  if (slot.swapsUsed >= slot.swapsAllowed) {
    throw new ChallengeApiError(409, "This slot already used its one stallion swap this season.", "swap_limit");
  }
  const stallionName = String(body.stallionName ?? "").trim();
  const equibaseSireId = String(body.equibaseSireId ?? "").trim();
  if (!stallionName || !equibaseSireId) {
    throw new ChallengeApiError(400, "Enter the replacement stallion name and Equibase sire id.", "invalid_swap");
  }
  slot.stallionName = stallionName;
  slot.equibaseSireId = equibaseSireId;
  slot.swapsUsed += 1;
  activity = [
    {
      id: `act-swap-${Date.now().toString(16)}`,
      kind: "stallion_swap",
      message: `Founding Slot #${slot.slotNumber} swapped to ${stallionName} for this season`,
      createdAt: new Date().toISOString(),
      poolDelta: 0,
    },
    ...activity,
  ];
  return { ...slot };
}

export function mockTransferSlot(slotId: string, body: SlotTransferRequest): MyStallionSlot {
  const index = mySlots.findIndex((row) => row.slotId === slotId);
  if (index < 0) throw new ChallengeApiError(404, "That transferable stallion program slot was not found.", "slot_not_found");
  const recipient = String(body.recipientAccount ?? "").trim();
  if (!recipient) {
    throw new ChallengeApiError(400, "Enter the recipient Stayblz account.", "invalid_transfer");
  }
  const [slot] = mySlots.splice(index, 1);
  activity = [
    {
      id: `act-transfer-${Date.now().toString(16)}`,
      kind: "slot_transfer",
      message: `Transferable stallion program slot #${slot.slotNumber} moved to ${recipient}`,
      createdAt: new Date().toISOString(),
      poolDelta: 0,
    },
    ...activity,
  ];
  return { ...slot, status: "transferred" };
}

export function mockPatchAdminConfig(patch: AdminFeeConfigPatch): WaveFeeConfig & typeof horseFees {
  const nextWave = { ...waveFees };
  const keys: Array<keyof WaveFeeConfig> = [
    "earlyFoundingFee",
    "foundingTier2Fee",
    "foundingTier3Fee",
    "growthWaveFee",
    "openWaveFee",
    "smallBookMultiplier",
    "midBookMultiplier",
    "commercialBookMultiplier",
  ];
  for (const key of keys) {
    const value = patch[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) nextWave[key] = value;
  }
  waveFees = nextWave;
  if (typeof patch.weanlingFee === "number" && patch.weanlingFee > 0) horseFees.weanlingFee = patch.weanlingFee;
  if (typeof patch.yearlingFee === "number" && patch.yearlingFee > 0) horseFees.yearlingFee = patch.yearlingFee;
  if (typeof patch.twoYoEntryFee === "number" && patch.twoYoEntryFee > 0) horseFees.twoYoEntryFee = patch.twoYoEntryFee;
  if (typeof patch.quarterlySustainingFee === "number" && patch.quarterlySustainingFee > 0) {
    horseFees.quarterlySustainingFee = patch.quarterlySustainingFee;
  }
  if (typeof patch.pursePoolSplit === "number" && patch.pursePoolSplit > 0) poolSplit.pursePoolSplit = patch.pursePoolSplit;
  if (typeof patch.adminReserveSplit === "number" && patch.adminReserveSplit > 0) poolSplit.adminReserveSplit = patch.adminReserveSplit;
  return { ...waveFees, ...horseFees, ...poolSplit };
}

export function mockEnrollmentPoolDelta(amount: number): number {
  return Math.round(amount * (poolSplit.pursePoolSplit / 100));
}

export function recordMockEnrollment(stallionName: string, amount: number): void {
  activity = [
    {
      id: `act-enroll-${Date.now().toString(16)}`,
      kind: "stallion_enrollment",
      message: `${stallionName} enrolled a transferable stallion program slot`,
      createdAt: new Date().toISOString(),
      poolDelta: mockEnrollmentPoolDelta(amount),
    },
    ...activity,
  ];
}
