import { ApiError } from "../api";
import { challengeUsesMock } from "./config";
import { isAbortError, readLive, writeLive } from "./api";
import {
  parseAdminAuditLog,
  parseAdminLockResult,
  parseAdminNominations,
  parseAdminOverview,
  parseAdminSlots,
  parseAdminSyncRun,
} from "./adminParse";
import type {
  AdminAuditLog,
  AdminLockResult,
  AdminNominationFilters,
  AdminNominationList,
  AdminOverview,
  AdminRead,
  AdminSlotList,
  AdminSyncRunResult,
} from "./adminTypes";
import {
  mockAdminAuditLog,
  mockAdminLock,
  mockAdminNominations,
  mockAdminOverview,
  mockAdminSlots,
  mockAdminSyncRun,
} from "./mockAdmin";
import type { ChallengeBreed } from "./types";

function adminPath(path: string, breed: ChallengeBreed, extra?: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams({ breed });
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value == null || value === "") continue;
      query.set(key, String(value));
    }
  }
  return `${path}?${query}`;
}

async function readAdmin<T>(path: string, parse: (body: unknown) => T, signal?: AbortSignal): Promise<AdminRead<T>> {
  try {
    return { available: true, data: parse(await readLive(path, signal, true)) };
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    if (error instanceof ApiError && (error.status === 404 || error.status === 501)) return { available: false };
    throw error;
  }
}

export async function fetchAdminOverview(breed: ChallengeBreed, signal?: AbortSignal): Promise<AdminRead<AdminOverview>> {
  if (challengeUsesMock()) return { available: true, data: mockAdminOverview(breed) };
  return readAdmin(adminPath("/api/challenge/admin/overview", breed), (body) => parseAdminOverview(body, breed), signal);
}

export async function fetchAdminSlots(breed: ChallengeBreed, signal?: AbortSignal): Promise<AdminRead<AdminSlotList>> {
  if (challengeUsesMock()) return { available: true, data: mockAdminSlots(breed) };
  return readAdmin(adminPath("/api/challenge/admin/slots", breed), (body) => parseAdminSlots(body, breed), signal);
}

export async function fetchAdminNominations(
  breed: ChallengeBreed,
  filters: AdminNominationFilters = {},
  signal?: AbortSignal,
): Promise<AdminRead<AdminNominationList>> {
  if (challengeUsesMock()) return { available: true, data: mockAdminNominations(breed, filters) };
  return readAdmin(
    adminPath("/api/challenge/admin/nominations", breed, {
      crop: filters.crop,
      stage: filters.stage,
      status: filters.status,
    }),
    (body) => parseAdminNominations(body, breed),
    signal,
  );
}

export async function fetchAdminAuditLog(
  breed: ChallengeBreed,
  page = 1,
  pageSize = 20,
  signal?: AbortSignal,
): Promise<AdminRead<AdminAuditLog>> {
  if (challengeUsesMock()) return { available: true, data: mockAdminAuditLog(breed, page, pageSize) };
  return readAdmin(
    adminPath("/api/challenge/admin/audit-log", breed, { page, pageSize }),
    (body) => parseAdminAuditLog(body, breed, page, pageSize),
    signal,
  );
}

export async function runAdminSync(breed: ChallengeBreed, signal?: AbortSignal): Promise<AdminRead<AdminSyncRunResult>> {
  if (challengeUsesMock()) return { available: true, data: mockAdminSyncRun(breed) };
  try {
    const body = await writeLive("/api/challenge/admin/sync/run", { breed }, signal);
    return { available: true, data: parseAdminSyncRun(body, breed) };
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    if (error instanceof ApiError && error.status === 404) {
      try {
        const fallback = await writeLive("/api/challenge/cron/equibase-sync", { breed }, signal);
        return { available: true, data: parseAdminSyncRun(fallback, breed) };
      } catch (fallbackError) {
        if (isAbortError(fallbackError, signal)) throw fallbackError;
        if (fallbackError instanceof ApiError && (fallbackError.status === 404 || fallbackError.status === 501)) {
          return { available: false };
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function lockAndDisburseQuarter(
  breed: ChallengeBreed,
  quarter: string,
  signal?: AbortSignal,
): Promise<AdminLockResult> {
  if (challengeUsesMock()) return mockAdminLock(breed, quarter);
  const body = await writeLive("/api/challenge/quarter/lock-and-disburse", { breed, quarter }, signal);
  return parseAdminLockResult(body, breed, quarter);
}
