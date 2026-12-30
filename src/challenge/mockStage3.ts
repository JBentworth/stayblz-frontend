import { ChallengeApiError } from "./errors";
import { MOCK_PAYOUT_HORSE_ID, MOCK_PAYOUT_HORSE_ID_2, applyMockOwnershipToLedger } from "./mockVerification";
import { applyMockW9ToLedger } from "./mockW9";
import { MAX_STALLION_SLOTS } from "./stallionCap";
import { mockActiveQuarter, mockStallionsAreEmpty } from "./mockSeason";
import { mockHorseNominationFees, mockPoolSplit, mockPricingQuote, mockWaveFees, recordMockEnrollment } from "./mockWave";
import { DEFAULT_MARES_BRED, foundingSlotsClaimed, quoteStallionFee, waveForFilledCount } from "./wavePricing";
import { isExcludedState, normalizeParticipantState, stateExcludedMessage } from "./states";
import type {
  ChallengeBreed,
  ChallengeConfig,
  ChallengeFees,
  NominateCheckout,
  NominateRequest,
  NominateResponse,
  NominationCatalog,
  PayoutLedger,
  SlotScarcity,
} from "./types";

/** Spec fee defaults used until GET /api/challenge/config lands. */
export const MOCK_FEES: ChallengeFees = {
  stallionAnnualFee: 2500,
  weanlingFee: 700,
  yearlingFee: 700,
  twoYoEntryFee: 1000,
  quarterlySustainingFee: 500,
};

export function nominationFee(ageCategory: string, fees: ChallengeFees = MOCK_FEES): number {
  if (ageCategory === "weanling") return fees.weanlingFee;
  if (ageCategory === "yearling") return fees.yearlingFee;
  return fees.twoYoEntryFee;
}

export function mockChallengeConfig(quarter = mockActiveQuarter(), breed: ChallengeBreed = "QH"): ChallengeConfig {
  const wave = mockWaveFees();
  const horse = mockHorseNominationFees();
  const filled = mockStallionsAreEmpty() ? 0 : breed === "TB" ? 8 : 42;
  const quote = quoteStallionFee(filled, DEFAULT_MARES_BRED, wave);
  return {
    breed,
    maxStallionSlots: MAX_STALLION_SLOTS,
    foundingStallionSlots: MAX_STALLION_SLOTS,
    uncappedStallions: true,
    stallionAnnualFee: quote.amount,
    earlyFoundingFee: wave.earlyFoundingFee,
    foundingTier2Fee: wave.foundingTier2Fee,
    foundingTier3Fee: wave.foundingTier3Fee,
    growthWaveFee: wave.growthWaveFee,
    openWaveFee: wave.openWaveFee,
    smallBookMultiplier: wave.smallBookMultiplier,
    midBookMultiplier: wave.midBookMultiplier,
    commercialBookMultiplier: wave.commercialBookMultiplier,
    weanlingFee: horse.weanlingFee,
    yearlingFee: horse.yearlingFee,
    twoYoEntryFee: horse.twoYoEntryFee,
    quarterlySustainingFee: horse.quarterlySustainingFee,
    pursePoolSplit: mockPoolSplit().pursePoolSplit,
    adminReserveSplit: mockPoolSplit().adminReserveSplit,
    ownerPayoutPct: 80,
    breederPayoutPct: 10,
    stallionPayoutPct: 10,
    trainerPayoutPct: 0,
    jockeyPayoutPct: 0,
    activeQuarter: quarter,
    excludedStates: ["NV", "WA"],
    activeRulesVersion: "2026-v1",
  };
}

export function mockSlotScarcity(breed: ChallengeBreed = "QH"): SlotScarcity {
  const filled = mockStallionsAreEmpty() ? 0 : breed === "TB" ? 8 : 42;
  const foundingFilled = foundingSlotsClaimed(filled);
  return {
    breed,
    filled,
    max: MAX_STALLION_SLOTS,
    open: Math.max(0, MAX_STALLION_SLOTS - foundingFilled),
    waitlistCount: 0,
    uncapped: true,
    wave: waveForFilledCount(filled),
    foundingFilled,
    foundingMax: MAX_STALLION_SLOTS,
  };
}

const MOCK_CATALOG_SLOTS: NominationCatalog["slots"] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    sireSlotId: "11111111-1111-4111-8111-111111111111",
    stallionName: "First Moonflash",
    equibaseSireId: "QH-SIRE-001",
    sireId: "QH-SIRE-001",
    status: "active",
    breed: "QH",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    sireSlotId: "22222222-2222-4222-8222-222222222222",
    stallionName: "Apollitical Jess",
    equibaseSireId: "QH-SIRE-002",
    sireId: "QH-SIRE-002",
    status: "active",
    breed: "QH",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    sireSlotId: "33333333-3333-4333-8333-333333333333",
    stallionName: "Kiss My Hocks",
    equibaseSireId: "QH-SIRE-003",
    sireId: "QH-SIRE-003",
    status: "grace_period",
    breed: "QH",
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    sireSlotId: "44444444-4444-4444-8444-444444444444",
    stallionName: "Into Mischief",
    equibaseSireId: "TB-SIRE-001",
    sireId: "TB-SIRE-001",
    status: "active",
    breed: "TB",
  },
];

const MOCK_CATALOG_HORSES: NominationCatalog["horses"] = [
  {
    horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    horseName: "Moonflash Jewel",
    foalYear: 2026,
    sex: "filly",
    breed: "QH",
    registrationNumber: null,
    damName: "Jess Sass Me",
    sireName: "First Moonflash",
    ageCategory: "weanling",
    alreadyNominated: false,
    eligibleToNominate: true,
  },
  {
    horseId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    horseName: "Jess A Cartel",
    foalYear: 2025,
    sex: "colt",
    breed: "QH",
    registrationNumber: "Q-5588123",
    damName: "Dash Ta Fame",
    sireName: "Apollitical Jess",
    ageCategory: "yearling",
    alreadyNominated: false,
    eligibleToNominate: true,
  },
  {
    horseId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    horseName: "Foose Cartel",
    foalYear: 2024,
    sex: "gelding",
    breed: "QH",
    registrationNumber: "Q-4412098",
    damName: "Corona Cartel Queen",
    sireName: "Foose",
    ageCategory: "2yo",
    alreadyNominated: true,
    eligibleToNominate: false,
  },
  {
    horseId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    horseName: "Pretty Mischief",
    foalYear: 2024,
    sex: "filly",
    breed: "TB",
    registrationNumber: "TB-2201984",
    damName: "Tapit Rose",
    sireName: "Into Mischief",
    ageCategory: "2yo",
    alreadyNominated: false,
    eligibleToNominate: true,
  },
];

export function mockNominationCatalog(quarter = mockActiveQuarter()): NominationCatalog {
  return {
    quarter,
    slots: mockStallionsAreEmpty() ? [] : MOCK_CATALOG_SLOTS,
    horses: MOCK_CATALOG_HORSES,
  };
}

function checkoutStub(kind: NominateCheckout["kind"], amount: number, extra: Partial<NominateCheckout> = {}): NominateCheckout {
  const stubId = `stub-${Date.now().toString(16)}`;
  return {
    stub: true,
    kind,
    paymentId: stubId,
    paymentIntentId: `pi_stub_${stubId.replace(/-/g, "").slice(0, 16)}`,
    checkoutUrl: null,
    eSignUrl: `https://stayblz-app.com/challenge/esign/stub/${stubId}`,
    envelopeId: stubId,
    amount,
    status: "pending_payment",
    ...extra,
  };
}

function assertMockCompliance(body: NominateRequest): void {
  const state = normalizeParticipantState(body.participantState);
  if (body.participantState && !state) {
    throw new ChallengeApiError(400, "participantState must be a two-letter US state code.", "invalid_state");
  }
  const excluded = mockChallengeConfig().excludedStates;
  if (state && isExcludedState(state, excluded)) {
    throw new ChallengeApiError(403, stateExcludedMessage(state), "state_excluded");
  }
  const version = String(body.rulesVersion ?? "").trim();
  const active = mockChallengeConfig().activeRulesVersion;
  if (version && version !== active) {
    throw new ChallengeApiError(422, `rulesVersion must match the active Stayblz Racing Challenge rules (${active}).`, "rules_version_mismatch");
  }
}

export function mockNominate(body: NominateRequest, scarcity = mockSlotScarcity()): NominateResponse {
  assertMockCompliance(body);
  if (body.kind === "stallion_slot") {
    const quote = mockPricingQuote("stallion", body.maresBred ?? DEFAULT_MARES_BRED, scarcity.filled);
    recordMockEnrollment(body.stallionName, quote.amount);
    return checkoutStub("stallion_slot", quote.amount, {
      slotId: `slot-${Date.now().toString(16)}`,
      applicationId: `slot-${Date.now().toString(16)}`,
      maxStallionSlots: scarcity.max,
    });
  }
  const horseFees = mockHorseNominationFees();
  if (body.kind === "sustaining") {
    return checkoutStub("sustaining", horseFees.quarterlySustainingFee, {
      nominationId: body.nominationId,
      subscription: true,
    });
  }
  const pendingRegistration = !body.registrationNumber;
  const nomination = checkoutStub("offspring", nominationFee(body.ageCategory, { ...MOCK_FEES, ...horseFees }), {
    nominationId: `nom-${Date.now().toString(16)}`,
    sustainingFee: horseFees.quarterlySustainingFee,
    pendingRegistration,
    status: pendingRegistration ? "pending_reg" : "pending_payment",
  });
  if (body.autoPaySustaining) {
    nomination.sustaining = checkoutStub("sustaining", horseFees.quarterlySustainingFee, {
      nominationId: nomination.nominationId,
      subscription: true,
    });
  }
  return nomination;
}

export function mockPayoutLedger(quarter = mockActiveQuarter(), breed: ChallengeBreed = "QH"): PayoutLedger {
  const stakeholder = (
    role: PayoutLedger["horses"][number]["stakeholders"][number]["role"],
    amount: number,
    connectStatus: string,
    w9Status: string,
    ownershipStatus: PayoutLedger["horses"][number]["stakeholders"][number]["ownershipStatus"],
    disbursedAmount = 0,
  ) => ({
    role,
    amount,
    projectedAmount: amount,
    disbursedAmount,
    userId: role === "trainer" || role === "jockey" ? null : `user-${role}`,
    connectStatus,
    w9Status,
    stripeAccountId: connectStatus === "ready" ? `acct_${role}` : null,
    ownershipStatus,
    payoutHold: ownershipStatus === "verified" ? (w9Status === "verified" && connectStatus === "ready" ? null : "awaiting_w9_or_connect") : "pending_verification",
  });
  if (breed === "TB") {
    return applyMockW9ToLedger(applyMockOwnershipToLedger({
      breed,
      quarter,
      horses: [
        {
          payoutId: "payout-flightline",
          quarter,
          division: "2YO_CG",
          horseId: "tb-2cg-01",
          horseName: "Flightline Kid",
          rank: 1,
          totalAward: 21400,
          projectedAmount: 21400,
          disbursedAmount: 0,
          payoutStatus: "provisional",
          stakeholders: [
            stakeholder("owner", 17120, "ready", "verified", "verified"),
            stakeholder("breeder", 2140, "not_configured", "pending_review", "pending_verification"),
            stakeholder("stallion", 2140, "ready", "verified", "verified"),
            stakeholder("trainer", 0, "not_configured", "not_started", "unverified"),
            stakeholder("jockey", 0, "not_configured", "not_started", "unverified"),
          ],
        },
      ],
    }));
  }
  return applyMockW9ToLedger(applyMockOwnershipToLedger({
    breed,
    quarter,
    horses: [
      {
        payoutId: "payout-flashin",
        quarter,
        division: "2YO_CG",
        horseId: MOCK_PAYOUT_HORSE_ID,
        horseName: "Flashin The Moon",
        rank: 1,
        totalAward: 85627.5,
        projectedAmount: 85627.5,
        disbursedAmount: 0,
        payoutStatus: "pending_verification",
        stakeholders: [
          stakeholder("owner", 68502, "not_configured", "not_started", "pending_verification"),
          stakeholder("breeder", 8562.75, "not_configured", "pending_review", "rejected"),
          stakeholder("stallion", 8562.75, "ready", "verified", "verified"),
          stakeholder("trainer", 0, "not_configured", "not_started", "pending_verification"),
          stakeholder("jockey", 0, "not_configured", "not_started", "unverified"),
        ],
      },
      {
        payoutId: "payout-jess",
        quarter,
        division: "2YO_F",
        horseId: MOCK_PAYOUT_HORSE_ID_2,
        horseName: "Moonflash Delight",
        rank: 2,
        totalAward: 21400,
        projectedAmount: 21400,
        disbursedAmount: 0,
        payoutStatus: "provisional",
        stakeholders: [
          stakeholder("owner", 17120, "ready", "not_started", "verified"),
          stakeholder("breeder", 2140, "not_configured", "pending_review", "pending_verification"),
          stakeholder("stallion", 2140, "ready", "verified", "verified"),
          stakeholder("trainer", 0, "not_configured", "not_started", "unverified"),
          stakeholder("jockey", 0, "not_configured", "not_started", "unverified"),
        ],
      },
    ],
  }));
}
