/**
 * Registry memberships. Stayblz stores the id and the date. Renewal is a link
 * to the registry. Nothing here takes a payment.
 */
import { api } from "../api";

export type MembershipRegistry = "AQHA" | "JC";
export type MembershipStanding = "current" | "expiring" | "lapsed";

export type MembershipTerm = "12-month" | "36-month" | "life" | "other";

export type MembershipRenewal = { cost?: string; href: string };

export type RegistryMembership = {
  id?: string;
  registry: MembershipRegistry;
  memberId: string;
  expiresOn: string | null;
  term: MembershipTerm;
  status?: MembershipStanding;
  renewal?: MembershipRenewal;
};

export const AQHA_RENEW = "https://www.aqha.com/aqha-fees";
export const JC_RENEW = "https://registry.jockeyclub.com";
/** AQHA's one-year membership, the gap between member and non-member work. */
export const AQHA_MEMBERSHIP_USD = 70;
export const AQHA_RUSH_USD = 100;

export const AQHA_SHIPPING = [
  { id: "none", label: "No rush shipping", usd: 0 },
  { id: "two-day", label: "2-day, US", usd: 20 },
  { id: "overnight-us", label: "Overnight, US", usd: 35 },
  { id: "overnight-intl", label: "Overnight, international", usd: 75 },
] as const;

export const MEMBERSHIP_TERMS: { value: MembershipTerm; label: string }[] = [
  { value: "12-month", label: "12-month" },
  { value: "36-month", label: "36-month" },
  { value: "life", label: "Life" },
  { value: "other", label: "Other" },
];

export function membershipStatus(expiresOn: string | null, now = new Date()): MembershipStanding {
  if (!expiresOn) return "lapsed";
  const end = Date.parse(`${expiresOn}T23:59:59`);
  if (Number.isNaN(end) || end < now.getTime()) return "lapsed";
  const days = (end - now.getTime()) / 86_400_000;
  return days <= 30 ? "expiring" : "current";
}

export const STANDING_LABEL: Record<MembershipStanding, string> = {
  current: "Current",
  expiring: "Expiring soon",
  lapsed: "Lapsed",
};

export function renewHref(registry: MembershipRegistry): string {
  return registry === "AQHA" ? AQHA_RENEW : JC_RENEW;
}

export function renewLabel(registry: MembershipRegistry): string {
  return registry === "AQHA" ? "Renew on AQHA" : "Renew with The Jockey Club";
}

/** Member and non-member dollars for an AQHA filing, when the schedule states them. */
export function aqhaPrices(documentId: string, months: number | null): { member: number; guest: number } | null {
  if (documentId === "aqha-transfer-report" || documentId === "aqha-multiple-transfer") return { member: 40, guest: 110 };
  if (documentId !== "aqha-registration-application" || months === null) return null;
  if (months < 7) return { member: 50, guest: 120 };
  if (months < 12) return { member: 75, guest: 145 };
  if (months < 24) return { member: 170, guest: 240 };
  if (months < 36) return { member: 300, guest: 370 };
  if (months < 48) return { member: 400, guest: 470 };
  return { member: 500, guest: 570 };
}

export const memberships = {
  list: () => api.get<{ memberships: RegistryMembership[] }>("/api/registry-memberships"),
  save: (body: RegistryMembership) =>
    body.id
      ? api.patch<{ membership: RegistryMembership }>(`/api/registry-memberships/${body.id}`, body)
      : api.post<{ membership: RegistryMembership }>("/api/registry-memberships", body),
};
