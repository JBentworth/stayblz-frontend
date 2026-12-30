import { mockActiveQuarter, mockStallionsAreEmpty } from "./mockSeason";
import { mockFilledSlots } from "./mockWave";
import { mockPoolSummary } from "./mockData";
import { mockSlotScarcity } from "./mockStage3";
import { foundingSlotsClaimed } from "./wavePricing";
import type { ChallengeBreed } from "./types";
import type {
  AdminAuditLog,
  AdminLockResult,
  AdminNominationFilters,
  AdminNominationList,
  AdminOverview,
  AdminSlotList,
  AdminSyncRunResult,
} from "./adminTypes";

function breedScale(breed: ChallengeBreed): number {
  return breed === "TB" ? 0.6 : 1;
}

export function mockAdminOverview(breed: ChallengeBreed): AdminOverview {
  const filled = mockStallionsAreEmpty() ? 0 : Math.round(mockFilledSlots() * breedScale(breed));
  const pool = mockPoolSummary();
  const scarcity = mockSlotScarcity();
  const foundingRemaining = Math.max(0, 50 - foundingSlotsClaimed(filled));
  return {
    breed,
    quarter: mockActiveQuarter(),
    slotsFilled: filled,
    slotsCap: scarcity.max,
    foundingRemaining,
    waitlist: breed === "TB" ? 1 : 2,
    renewalsDue: breed === "TB" ? 3 : 5,
    foalsByStage: {
      weanling: breed === "TB" ? 4 : 8,
      yearling: breed === "TB" ? 3 : 6,
      twoYo: breed === "TB" ? 5 : 9,
      threeYo: breed === "TB" ? 2 : 4,
      older: breed === "TB" ? 1 : 2,
    },
    payments: {
      onTime: breed === "TB" ? 11 : 18,
      late: breed === "TB" ? 1 : 2,
      missing: breed === "TB" ? 1 : 3,
    },
    cashCollected: Math.round(pool.grossInflows * breedScale(breed)),
    adminReserve: Math.round(pool.adminReserve * breedScale(breed)),
    pool: Math.round(pool.bonusPool * breedScale(breed)),
    nextDeadlines: [
      { label: "Sustaining fee", at: pool.quarterEndsOn },
      { label: "Quarter close", at: pool.quarterEndsOn },
    ],
    syncHealth: "ok",
    syncSources: [
      { source: "Stayblz", status: "ok", lastRunAt: "2026-12-29T09:00:00.000Z", detail: "Nightly Stayblz results" },
      { source: "The Racing API", status: "ok", lastRunAt: "2026-12-29T09:02:00.000Z", detail: null },
      { source: "Equibase", status: "skipped", lastRunAt: null, detail: "Feed not configured" },
    ],
  };
}

export function mockAdminSlots(breed: ChallengeBreed): AdminSlotList {
  if (mockStallionsAreEmpty()) return { breed, slots: [], waitlist: [] };
  const slots = [
    {
      slotId: `${breed}-slot-12`,
      slotNumber: 12,
      stallionName: breed === "TB" ? "Into Mischief" : "First Moonflash",
      ownerName: "Lazy E Ranch",
      breed,
      wave: "founding_tier2",
      status: "active",
      maresBred: 40,
      waitlisted: false,
    },
    {
      slotId: `${breed}-slot-18`,
      slotNumber: 18,
      stallionName: breed === "TB" ? "Gun Runner" : "Apollitical Jess",
      ownerName: "Jess Sass Me Farm",
      breed,
      wave: "founding_tier2",
      status: "active",
      maresBred: 36,
      waitlisted: false,
    },
  ];
  const waitlist = [
    {
      slotId: `${breed}-wait-1`,
      slotNumber: 0,
      stallionName: breed === "TB" ? "Curlin" : "Favorite Cartel",
      ownerName: "Waitlist barn",
      breed,
      wave: "open",
      status: "waitlisted",
      maresBred: 12,
      waitlisted: true,
    },
  ];
  return { breed, slots, waitlist };
}

export function mockAdminNominations(breed: ChallengeBreed, filters: AdminNominationFilters = {}): AdminNominationList {
  const rows = [
    {
      nominationId: `${breed}-nom-1`,
      horseName: breed === "TB" ? "Mischief Maker" : "Moonflash Jewel",
      cropYear: 2025,
      stage: "yearling",
      status: "eligible",
      paymentStatus: "on_time",
      amountDue: 700,
      amountPaid: 700,
      ownerName: "Moonflash Racing LLC",
    },
    {
      nominationId: `${breed}-nom-2`,
      horseName: breed === "TB" ? "Runner Up" : "Flashin The Moon",
      cropYear: 2024,
      stage: "2yo",
      status: "eligible",
      paymentStatus: "late",
      amountDue: 1000,
      amountPaid: 1000,
      ownerName: "Ada Farms",
    },
    {
      nominationId: `${breed}-nom-3`,
      horseName: breed === "TB" ? "Pending Colt" : "Pending Filly",
      cropYear: 2026,
      stage: "weanling",
      status: "pending_reg",
      paymentStatus: "missing",
      amountDue: 700,
      amountPaid: 0,
      ownerName: "Holdings LLC",
    },
  ].filter((row) => {
    if (filters.crop && String(row.cropYear) !== filters.crop) return false;
    if (filters.stage && row.stage !== filters.stage) return false;
    if (filters.status && row.status !== filters.status && row.paymentStatus !== filters.status) return false;
    return true;
  });
  return { breed, nominations: rows };
}

export function mockAdminAuditLog(breed: ChallengeBreed, page = 1, pageSize = 20): AdminAuditLog {
  const events = [
    {
      id: `${breed}-aud-1`,
      at: "2026-12-29T18:12:00.000Z",
      actor: "Jason Berry",
      action: "config.updated",
      detail: `${breed} wave fees saved`,
    },
    {
      id: `${breed}-aud-2`,
      at: "2026-12-28T15:00:00.000Z",
      actor: "Jason Berry",
      action: "w9.verified",
      detail: "Lazy E Ranch W-9 approved",
    },
    {
      id: `${breed}-aud-3`,
      at: "2026-12-27T12:40:00.000Z",
      actor: "system",
      action: "sync.completed",
      detail: `${breed} Stayblz results sync`,
    },
  ];
  const start = Math.max(0, (page - 1) * pageSize);
  return {
    breed,
    page,
    pageSize,
    total: events.length,
    events: events.slice(start, start + pageSize),
  };
}

export function mockAdminSyncRun(breed: ChallengeBreed): AdminSyncRunResult {
  return {
    breed,
    startedAt: new Date().toISOString(),
    sources: mockAdminOverview(breed).syncSources.map((source) => ({
      ...source,
      status: source.status === "skipped" ? "skipped" : "ok",
      lastRunAt: new Date().toISOString(),
    })),
  };
}

export function mockAdminLock(breed: ChallengeBreed, quarter: string): AdminLockResult {
  return { breed, quarter, phase: "locked", transfers: 0 };
}
