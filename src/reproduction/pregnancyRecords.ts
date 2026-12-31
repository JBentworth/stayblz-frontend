import { ApiError } from "../api";
import type { Pregnancy } from "./types";

/** Keep the first card for each pregnancy id. Later copies of the same id are dropped. */
export function uniquePregnancies(items: Pregnancy[] | null | undefined): Pregnancy[] {
  const seen = new Set<string>();
  const next: Pregnancy[] = [];
  for (const item of items ?? []) {
    const id = String(item?.id ?? "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    next.push(item);
  }
  return next;
}

export function newPregnancyIdempotencyKey() {
  try {
    return crypto.randomUUID();
  } catch {
    return `preg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

export function duplicatePregnancyId(error: unknown): string {
  if (!(error instanceof ApiError) || error.status !== 409) return "";
  const code = error.code || (typeof error.details.code === "string" ? error.details.code : "");
  if (code && code !== "duplicate_pregnancy") return "";
  const existing = error.details.existingId ?? error.details.existing_id ?? error.details.id;
  return typeof existing === "string" ? existing.trim() : "";
}

export function isDuplicatePregnancy(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 409) return false;
  const code = error.code || (typeof error.details.code === "string" ? error.details.code : "");
  return !code || code === "duplicate_pregnancy";
}

/** Owners, co-owners, and barn admins (managers) can delete a pregnancy record. */
export function canDeletePregnancy(role: string | null | undefined, horseRole?: string | null) {
  const barn = String(role ?? "").trim().toLowerCase();
  if (barn === "owner" || barn === "manager" || barn === "admin" || barn === "coowner" || barn === "co-owner") {
    return true;
  }
  const horse = String(horseRole ?? "").trim().toLowerCase();
  return horse === "owner" || horse === "coowner" || horse === "co-owner" || horse === "lead";
}
