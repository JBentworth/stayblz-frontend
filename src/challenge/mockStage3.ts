import { currentQuarterId } from "./quarter";
import type {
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
  stallionAnnualFee: 5000,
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

export function mockChallengeConfig(quarter = currentQuarterId()): ChallengeConfig {
  return {
    maxStallionSlots: 60,
    stallionAnnualFee: MOCK_FEES.stallionAnnualFee,
    weanlingFee: MOCK_FEES.weanlingFee,
    yearlingFee: MOCK_FEES.yearlingFee,
    twoYoEntryFee: MOCK_FEES.twoYoEntryFee,
    quarterlySustainingFee: MOCK_FEES.quarterlySustainingFee,
    pursePoolSplit: 70,
    adminReserveSplit: 30,
    ownerPayoutPct: 80,
    breederPayoutPct: 10,
    stallionPayoutPct: 10,
    trainerPayoutPct: 0,
    jockeyPayoutPct: 0,
    activeQuarter: quarter,
  };
}

export function mockSlotScarcity(): SlotScarcity {
  return { filled: 42, max: 60, open: 18, waitlistCount: 0 };
}

export function mockNominationCatalog(quarter = currentQuarterId()): NominationCatalog {
  return {
    quarter,
    slots: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        sireSlotId: "11111111-1111-4111-8111-111111111111",
        stallionName: "First Moonflash",
        equibaseSireId: "QH-SIRE-001",
        sireId: "QH-SIRE-001",
        status: "active",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        sireSlotId: "22222222-2222-4222-8222-222222222222",
        stallionName: "Apollitical Jess",
        equibaseSireId: "QH-SIRE-002",
        sireId: "QH-SIRE-002",
        status: "active",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        sireSlotId: "33333333-3333-4333-8333-333333333333",
        stallionName: "Kiss My Hocks",
        equibaseSireId: "QH-SIRE-003",
        sireId: "QH-SIRE-003",
        status: "grace_period",
      },
    ],
    horses: [
      {
        horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        horseName: "Moonflash Jewel",
        foalYear: 2026,
        sex: "filly",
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
        registrationNumber: "Q-4412098",
        damName: "Corona Cartel Queen",
        sireName: "Foose",
        ageCategory: "2yo",
        alreadyNominated: true,
        eligibleToNominate: false,
      },
    ],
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

export function mockNominate(body: NominateRequest, scarcity = mockSlotScarcity()): NominateResponse {
  if (body.kind === "stallion_slot") {
    if (scarcity.filled >= scarcity.max) {
      return {
        waitlisted: true,
        kind: "stallion_slot",
        waitlistId: `wait-${Date.now().toString(16)}`,
        filled: scarcity.filled,
        max: scarcity.max,
        waitlistCount: scarcity.waitlistCount + 1,
        status: "waitlisted",
      };
    }
    return checkoutStub("stallion_slot", MOCK_FEES.stallionAnnualFee, {
      slotId: `slot-${Date.now().toString(16)}`,
      applicationId: `slot-${Date.now().toString(16)}`,
      maxStallionSlots: scarcity.max,
    });
  }
  if (body.kind === "sustaining") {
    return checkoutStub("sustaining", MOCK_FEES.quarterlySustainingFee, {
      nominationId: body.nominationId,
      subscription: true,
    });
  }
  const pendingRegistration = !body.registrationNumber;
  const nomination = checkoutStub("offspring", nominationFee(body.ageCategory), {
    nominationId: `nom-${Date.now().toString(16)}`,
    sustainingFee: MOCK_FEES.quarterlySustainingFee,
    pendingRegistration,
    status: pendingRegistration ? "pending_reg" : "pending_payment",
  });
  if (body.autoPaySustaining) {
    nomination.sustaining = checkoutStub("sustaining", MOCK_FEES.quarterlySustainingFee, {
      nominationId: nomination.nominationId,
      subscription: true,
    });
  }
  return nomination;
}

export function mockPayoutLedger(quarter = currentQuarterId()): PayoutLedger {
  const stakeholder = (
    role: PayoutLedger["horses"][number]["stakeholders"][number]["role"],
    amount: number,
    connectStatus: string,
    w9Status: string,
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
  });
  return {
    quarter,
    horses: [
      {
        payoutId: "payout-flashin",
        quarter,
        division: "2YO_CG",
        horseId: "sq-2cg-01",
        horseName: "Flashin The Moon",
        rank: 1,
        totalAward: 85627.5,
        projectedAmount: 85627.5,
        disbursedAmount: 0,
        payoutStatus: "provisional",
        stakeholders: [
          stakeholder("owner", 68502, "not_configured", "complete"),
          stakeholder("breeder", 8562.75, "not_configured", "not_started"),
          stakeholder("stallion", 8562.75, "ready", "complete"),
          stakeholder("trainer", 0, "not_configured", "not_started"),
          stakeholder("jockey", 0, "not_configured", "not_started"),
        ],
      },
    ],
  };
}
