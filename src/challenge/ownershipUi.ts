import type { OwnershipStatus, StakeholderRole } from "./types";

export const STAKEHOLDER_ROLE_LABEL: Record<StakeholderRole, string> = {
  owner: "Owner",
  breeder: "Breeder",
  stallion: "Stallion Owner",
  trainer: "Trainer",
  jockey: "Jockey",
};

export function ownershipPill(status: OwnershipStatus): { text: string; tone: "ok" | "warn" | "bad" } {
  if (status === "verified") return { text: "Verified", tone: "ok" };
  if (status === "rejected") return { text: "Rejected", tone: "bad" };
  return { text: "Held · verification", tone: "warn" };
}

export function payoutStatusLabel(status: string): string {
  if (status === "pending_verification") return "Held · verification";
  if (status === "awaiting_w9_or_connect") return "Held · W-9 required";
  return status.replace(/_/g, " ");
}

export function statusWords(value: string): string {
  return value.replace(/_/g, " ");
}

/** Challenge Connect labels stay honest: Stripe for Challenge payouts is still test-mode onboarding. */
export function connectStatusLabel(status: string): string {
  const raw = status.trim().toLowerCase().replace(/\s+/g, "_");
  if (raw === "ready") return "Connect ready";
  if (raw === "pending" || raw === "pending_verification" || raw === "restricted") {
    return "Challenge Connect setup pending";
  }
  return "Challenge Connect onboarding pending";
}
