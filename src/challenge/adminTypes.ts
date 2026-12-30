import type { ChallengeBreed } from "./types";

export const ADMIN_SECTIONS = [
  "overview",
  "settings",
  "slots",
  "nominations",
  "verification",
  "results",
  "payouts",
  "tracker",
  "activity",
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number];

export const ADMIN_SECTION_LABELS: Record<AdminSection, string> = {
  overview: "Overview",
  settings: "Program settings",
  slots: "Slots & waitlist",
  nominations: "Nominations & payments",
  verification: "Verification",
  results: "Results",
  payouts: "Payouts",
  tracker: "Master Tracker",
  activity: "Activity log",
};

export type AdminRead<T> = { available: true; data: T } | { available: false };

export type AdminFoalStageCounts = {
  weanling: number;
  yearling: number;
  twoYo: number;
  threeYo: number;
  older: number;
};

export type AdminPaymentCounts = {
  onTime: number;
  late: number;
  missing: number;
};

export type AdminDeadline = {
  label: string;
  at: string;
};

export type AdminSyncSource = {
  source: string;
  status: string;
  lastRunAt: string | null;
  detail: string | null;
};

export type AdminOverview = {
  breed: ChallengeBreed;
  quarter: string;
  slotsFilled: number;
  slotsCap: number;
  foundingRemaining: number;
  waitlist: number;
  renewalsDue: number;
  foalsByStage: AdminFoalStageCounts;
  payments: AdminPaymentCounts;
  cashCollected: number;
  adminReserve: number;
  pool: number;
  nextDeadlines: AdminDeadline[];
  syncHealth: string;
  syncSources: AdminSyncSource[];
};

export type AdminSlotRow = {
  slotId: string;
  slotNumber: number;
  stallionName: string;
  ownerName: string;
  breed: ChallengeBreed | "";
  wave: string;
  status: string;
  maresBred: number;
  waitlisted: boolean;
};

export type AdminSlotList = {
  breed: ChallengeBreed;
  slots: AdminSlotRow[];
  waitlist: AdminSlotRow[];
};

export type AdminNominationRow = {
  nominationId: string;
  horseName: string;
  cropYear: number | null;
  stage: string;
  status: string;
  paymentStatus: string;
  amountDue: number;
  amountPaid: number;
  ownerName: string;
};

export type AdminNominationList = {
  breed: ChallengeBreed;
  nominations: AdminNominationRow[];
};

export type AdminAuditEvent = {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail: string;
};

export type AdminAuditLog = {
  breed: ChallengeBreed;
  page: number;
  pageSize: number;
  total: number;
  events: AdminAuditEvent[];
};

export type AdminSyncRunResult = {
  breed: ChallengeBreed;
  startedAt: string;
  sources: AdminSyncSource[];
};

export type AdminLockResult = {
  quarter: string;
  breed: ChallengeBreed;
  phase: string;
  transfers: number;
};

export type AdminNominationFilters = {
  crop?: string;
  stage?: string;
  status?: string;
};

export function isAdminSection(value: string | null | undefined): value is AdminSection {
  return !!value && (ADMIN_SECTIONS as readonly string[]).includes(value);
}

export function parseAdminBreed(value: string | null | undefined): ChallengeBreed {
  return String(value ?? "").trim().toUpperCase() === "TB" ? "TB" : "QH";
}

export function lockConfirmPhrase(breed: ChallengeBreed, quarter: string): string {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarter.trim());
  const label = match ? `Q${match[2]} ${match[1]}` : quarter.trim() || "quarter";
  return `LOCK ${breed} ${label}`;
}
