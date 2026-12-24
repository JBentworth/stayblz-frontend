import { mockPoolSummary } from "./mockData";
import { currentQuarterId } from "./quarter";
import type {
  ChallengeFees,
  NominateRequest,
  NominateResponse,
  NominationCatalog,
  PayoutLedger,
  WaitlistRequest,
  WaitlistResponse,
} from "./types";

export const MOCK_FEES: ChallengeFees = {
  stallionAnnualFee: 5000,
  weanlingFee: 700,
  yearlingFee: 700,
  twoYoEntryFee: 1000,
  quarterlySustainingFee: 500,
  ownerPayoutPct: 80,
  breederPayoutPct: 10,
  stallionPayoutPct: 10,
  trainerPayoutPct: 0,
  jockeyPayoutPct: 0,
};

export function nominationFee(ageCategory: string, fees = MOCK_FEES): number {
  if (ageCategory === "weanling") return fees.weanlingFee;
  if (ageCategory === "yearling") return fees.yearlingFee;
  return fees.twoYoEntryFee;
}

export function mockNominationCatalog(): NominationCatalog {
  const pool = mockPoolSummary();
  return {
    fees: MOCK_FEES,
    activeStallionSlots: pool.activeStallionSlots,
    maxStallionSlots: pool.maxStallionSlots,
    slots: [
      { sireSlotId: "slot-first-moonflash", stallionName: "First Moonflash", equibaseSireId: "EQ-SF-1001", slotNumber: 1, status: "active" },
      { sireSlotId: "slot-apollitical-jess", stallionName: "Apollitical Jess", equibaseSireId: "EQ-SF-1002", slotNumber: 2, status: "active" },
      { sireSlotId: "slot-kiss-my-hocks", stallionName: "Kiss My Hocks", equibaseSireId: "EQ-SF-1003", slotNumber: 3, status: "active" },
      { sireSlotId: "slot-tempting-dash", stallionName: "Tempting Dash", equibaseSireId: "EQ-SF-1004", slotNumber: 4, status: "grace_period" },
    ],
    horses: [
      { horseId: "barn-weanling-1", horseName: "Moonflash Jewel", damName: "Jess Sass Me", foalYear: 2026, ageCategory: "weanling" },
      { horseId: "barn-yearling-1", horseName: "Jess A Cartel", damName: "Dash Ta Fame", foalYear: 2025, ageCategory: "yearling" },
      { horseId: "sq-2cg-11", horseName: "Foose Cartel", damName: "Corona Cartel Queen", foalYear: 2024, ageCategory: "2yo" },
    ],
  };
}

export function mockNominate(body: NominateRequest): NominateResponse {
  const stubId = `stub-${Date.now().toString(16)}`;
  const paymentIntentId = `pi_stub_${stubId.replace(/-/g, "").slice(0, 16)}`;
  const eSignUrl = `https://stayblz-app.com/challenge/esign/stub/${stubId}`;
  const checkoutUrl = `/challenge/nominate?checkout=${encodeURIComponent(stubId)}`;
  if (body.kind === "stallion_slot") {
    return {
      stub: true,
      kind: "stallion_slot",
      applicationId: stubId,
      paymentIntentId,
      eSignUrl,
      checkoutUrl,
      amount: MOCK_FEES.stallionAnnualFee,
      maxStallionSlots: 60,
      status: "pending_payment",
    };
  }
  const pendingRegistration = !body.registrationNumber;
  return {
    stub: true,
    kind: "offspring",
    nominationId: stubId,
    paymentIntentId,
    eSignUrl,
    checkoutUrl,
    amount: nominationFee(body.ageCategory) + (body.autoPaySustaining ? MOCK_FEES.quarterlySustainingFee : 0),
    sustainingFee: MOCK_FEES.quarterlySustainingFee,
    pendingRegistration,
    status: pendingRegistration ? "pending_reg" : "pending_payment",
  };
}

export function mockWaitlist(body: WaitlistRequest): WaitlistResponse {
  void body;
  return { waitlistId: `wait-${Date.now().toString(16)}`, status: "waitlisted", position: 3 };
}

export function mockPayoutLedger(quarter = currentQuarterId()): PayoutLedger {
  const ownerProjected = 68420;
  const breederProjected = 8552.5;
  const stallionProjected = 8552.5;
  return {
    quarter,
    payoutStatus: "provisional",
    stakeholders: [
      {
        role: "owner",
        label: "Owner",
        payoutPct: 80,
        optional: false,
        projectedAmount: ownerProjected,
        disbursedAmount: 0,
        w9Status: "complete",
        stripeConnectStatus: "pending",
      },
      {
        role: "breeder",
        label: "Breeder",
        payoutPct: 10,
        optional: false,
        projectedAmount: breederProjected,
        disbursedAmount: 0,
        w9Status: "pending",
        stripeConnectStatus: "not_started",
      },
      {
        role: "stallion",
        label: "Stallion Owner",
        payoutPct: 10,
        optional: false,
        projectedAmount: stallionProjected,
        disbursedAmount: 0,
        w9Status: "complete",
        stripeConnectStatus: "complete",
      },
      {
        role: "trainer",
        label: "Trainer",
        payoutPct: 0,
        optional: true,
        projectedAmount: 0,
        disbursedAmount: 0,
        w9Status: "not_started",
        stripeConnectStatus: "not_started",
      },
      {
        role: "jockey",
        label: "Jockey",
        payoutPct: 0,
        optional: true,
        projectedAmount: 0,
        disbursedAmount: 0,
        w9Status: "not_started",
        stripeConnectStatus: "not_started",
      },
    ],
    horses: [
      {
        horseId: "sq-2cg-01",
        horseName: "Flashin The Moon",
        division: "2YO_CG",
        rank: 1,
        totalAward: 85627.5,
        ownerShare: 68502,
        breederShare: 8562.75,
        stallionShare: 8562.75,
        trainerShare: 0,
        jockeyShare: 0,
        payoutStatus: "provisional",
      },
      {
        horseId: "sq-2cg-11",
        horseName: "Foose Cartel",
        division: "2YO_CG",
        rank: 12,
        totalAward: 0,
        ownerShare: 0,
        breederShare: 0,
        stallionShare: 0,
        trainerShare: 0,
        jockeyShare: 0,
        payoutStatus: "provisional",
      },
    ],
  };
}
