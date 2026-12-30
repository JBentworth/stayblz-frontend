import type { ChallengeBreed } from "./types";
import type {
  AdminAuditEvent,
  AdminAuditLog,
  AdminDeadline,
  AdminFoalStageCounts,
  AdminLockResult,
  AdminNominationList,
  AdminNominationRow,
  AdminOverview,
  AdminPaymentCounts,
  AdminSlotList,
  AdminSlotRow,
  AdminSyncRunResult,
  AdminSyncSource,
} from "./adminTypes";
import { parseAdminBreed } from "./adminTypes";

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function parseFoals(src: Record<string, unknown>): AdminFoalStageCounts {
  const nested = rec(src.foalsByStage ?? src.foals_by_stage ?? src.foals);
  return {
    weanling: num(nested.weanling ?? src.weanlingCount),
    yearling: num(nested.yearling ?? src.yearlingCount),
    twoYo: num(nested.twoYo ?? nested["2yo"] ?? nested.two_yo ?? src.twoYoCount),
    threeYo: num(nested.threeYo ?? nested["3yo"] ?? nested.three_yo ?? src.threeYoCount),
    older: num(nested.older ?? nested.older3Plus ?? src.olderCount),
  };
}

function parsePayments(src: Record<string, unknown>): AdminPaymentCounts {
  const nested = rec(src.payments ?? src.paymentCounts);
  return {
    onTime: num(nested.onTime ?? nested.on_time ?? src.onTimePayments),
    late: num(nested.late ?? src.latePayments),
    missing: num(nested.missing ?? src.missingPayments),
  };
}

function parseDeadline(value: unknown): AdminDeadline | null {
  const row = rec(value);
  const label = str(row.label ?? row.name).trim();
  const at = str(row.at ?? row.date ?? row.deadline).trim();
  if (!label && !at) return null;
  return { label: label || "Deadline", at };
}

function parseSyncSource(value: unknown): AdminSyncSource | null {
  const row = rec(value);
  const source = str(row.source ?? row.name ?? row.id).trim();
  if (!source) return null;
  return {
    source,
    status: str(row.status ?? row.state, "unknown"),
    lastRunAt: str(row.lastRunAt ?? row.last_run_at ?? row.finishedAt).trim() || null,
    detail: str(row.detail ?? row.message ?? row.error).trim() || null,
  };
}

function parseSlot(value: unknown): AdminSlotRow | null {
  const row = rec(value);
  const slotId = str(row.slotId ?? row.id).trim();
  const stallionName = str(row.stallionName ?? row.stallion_name ?? row.name).trim();
  if (!slotId && !stallionName) return null;
  const status = str(row.status, "active");
  return {
    slotId: slotId || stallionName,
    slotNumber: num(row.slotNumber ?? row.slot_number),
    stallionName: stallionName || "Unnamed stallion",
    ownerName: str(row.ownerName ?? row.owner_name ?? row.accountName).trim() || "—",
    breed: str(row.breed).toUpperCase() === "TB" ? "TB" : str(row.breed).toUpperCase() === "QH" ? "QH" : "",
    wave: str(row.wave ?? row.waveLabel).trim() || "—",
    status,
    maresBred: num(row.maresBred ?? row.mares_bred),
    waitlisted: status === "waitlisted" || row.waitlisted === true,
  };
}

function parseNomination(value: unknown): AdminNominationRow | null {
  const row = rec(value);
  const nominationId = str(row.nominationId ?? row.id).trim();
  const horseName = str(row.horseName ?? row.horse_name ?? row.name).trim();
  if (!nominationId && !horseName) return null;
  const crop = row.cropYear ?? row.crop_year ?? row.foalYear ?? row.foal_year;
  return {
    nominationId: nominationId || horseName,
    horseName: horseName || "Unnamed horse",
    cropYear: crop == null || crop === "" ? null : num(crop) || null,
    stage: str(row.stage ?? row.ageCategory ?? row.age_category).trim() || "—",
    status: str(row.status).trim() || "—",
    paymentStatus: str(row.paymentStatus ?? row.payment_status ?? row.payStatus).trim() || "—",
    amountDue: num(row.amountDue ?? row.amount_due ?? row.fee),
    amountPaid: num(row.amountPaid ?? row.amount_paid),
    ownerName: str(row.ownerName ?? row.owner_name).trim() || "—",
  };
}

function parseAudit(value: unknown): AdminAuditEvent | null {
  const row = rec(value);
  const id = str(row.id).trim();
  const action = str(row.action ?? row.event ?? row.kind).trim();
  if (!id && !action) return null;
  return {
    id: id || `${action}-${str(row.at ?? row.createdAt)}`,
    at: str(row.at ?? row.createdAt ?? row.created_at),
    actor: str(row.actor ?? row.actorName ?? row.actorUserId ?? row.actor_user_id).trim() || "—",
    action: action || "event",
    detail: str(row.detail ?? row.notes ?? row.message).trim() || "—",
  };
}

export function parseAdminOverview(body: unknown, breed: ChallengeBreed): AdminOverview {
  const src = rec(body);
  const nested = rec(src.overview ?? src.data);
  const row = Object.keys(nested).length ? { ...src, ...nested } : src;
  return {
    breed: parseAdminBreed(str(row.breed) || breed),
    quarter: str(row.quarter ?? row.activeQuarter),
    slotsFilled: num(row.slotsFilled ?? row.filled ?? row.activeStallionSlots),
    slotsCap: num(row.slotsCap ?? row.cap ?? row.maxStallionSlots ?? row.foundingStallionSlots, 50),
    foundingRemaining: num(row.foundingRemaining ?? row.founding_remaining),
    waitlist: num(row.waitlist ?? row.waitlistCount),
    renewalsDue: num(row.renewalsDue ?? row.renewals_due),
    foalsByStage: parseFoals(row),
    payments: parsePayments(row),
    cashCollected: num(row.cashCollected ?? row.cash_collected ?? row.grossInflows),
    adminReserve: num(row.adminReserve ?? row.admin_reserve),
    pool: num(row.pool ?? row.bonusPool ?? row.bonus_pool),
    nextDeadlines: list(row.nextDeadlines ?? row.deadlines).map(parseDeadline).filter((item): item is AdminDeadline => !!item),
    syncHealth: str(row.syncHealth ?? row.sync_health ?? rec(row.sync).status, "unknown"),
    syncSources: list(row.syncSources ?? rec(row.sync).sources ?? row.sources)
      .map(parseSyncSource)
      .filter((item): item is AdminSyncSource => !!item),
  };
}

export function parseAdminSlots(body: unknown, breed: ChallengeBreed): AdminSlotList {
  const src = rec(body);
  const slots = list(src.slots ?? src.rows ?? src.items).map(parseSlot).filter((item): item is AdminSlotRow => !!item);
  const waitlist = list(src.waitlist ?? src.waitlistRows)
    .map(parseSlot)
    .filter((item): item is AdminSlotRow => !!item);
  return {
    breed: parseAdminBreed(str(src.breed) || breed),
    slots: slots.filter((row) => !row.waitlisted),
    waitlist: waitlist.length ? waitlist : slots.filter((row) => row.waitlisted),
  };
}

export function parseAdminNominations(body: unknown, breed: ChallengeBreed): AdminNominationList {
  const src = rec(body);
  return {
    breed: parseAdminBreed(str(src.breed) || breed),
    nominations: list(src.nominations ?? src.rows ?? src.items)
      .map(parseNomination)
      .filter((item): item is AdminNominationRow => !!item),
  };
}

export function parseAdminAuditLog(body: unknown, breed: ChallengeBreed, page: number, pageSize: number): AdminAuditLog {
  const src = rec(body);
  const events = list(src.events ?? src.rows ?? src.items ?? src.log)
    .map(parseAudit)
    .filter((item): item is AdminAuditEvent => !!item);
  return {
    breed: parseAdminBreed(str(src.breed) || breed),
    page: num(src.page, page) || page,
    pageSize: num(src.pageSize ?? src.page_size, pageSize) || pageSize,
    total: num(src.total ?? src.count, events.length),
    events,
  };
}

export function parseAdminSyncRun(body: unknown, breed: ChallengeBreed): AdminSyncRunResult {
  const src = rec(body);
  return {
    breed: parseAdminBreed(str(src.breed) || breed),
    startedAt: str(src.startedAt ?? src.started_at ?? src.at, new Date().toISOString()),
    sources: list(src.sources ?? src.syncSources ?? src.results)
      .map(parseSyncSource)
      .filter((item): item is AdminSyncSource => !!item),
  };
}

export function parseAdminLockResult(body: unknown, breed: ChallengeBreed, quarter: string): AdminLockResult {
  const src = rec(body);
  const transfers = list(src.transfers);
  return {
    quarter: str(src.quarter, quarter),
    breed: parseAdminBreed(str(src.breed) || breed),
    phase: str(src.phase ?? src.status, "locked"),
    transfers: transfers.length || num(src.transferCount),
  };
}
