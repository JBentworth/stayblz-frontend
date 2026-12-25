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
