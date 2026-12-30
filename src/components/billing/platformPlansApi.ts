import { api } from "../../api";

export type PlanKey = "free" | "pro" | "barn" | "association";

export type UsageMeter = {
  kind: "texts" | "ai" | "video";
  used: number;
  included: number;
  cap: number;
  remaining: number;
  overage: number;
  overageCents: number;
  label: string;
  atCap: boolean;
  warn: boolean;
};

export type PlanCatalogItem = {
  key: PlanKey;
  name: string;
  summary: string;
  monthlyCents: number;
  yearlyCents: number;
  monthlyLabel: string;
  yearlyLabel: string | null;
  yearlyNote: string | null;
  allowances: { texts: number; ai: number; videoMinutes: number; groupSize: number };
  features: string[];
};

export type PlanStatus = {
  enabled: boolean;
  catalog: { plans: PlanCatalogItem[]; overage: { textCents: number; aiCents: number } };
  plan: PlanKey;
  interval: "month" | "year";
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  needsPlanConfirm: boolean;
  suggestedPlan: PlanKey | null;
  usage: { plan: PlanKey; periodLabel: string; texts: UsageMeter; ai: UsageMeter; video: UsageMeter };
};

export const platformPlansApi = {
  status: () => api.get<PlanStatus>("/api/plans/status"),
  checkout: (body: { plan: PlanKey; interval: "month" | "year"; confirm?: boolean }) =>
    api.post<{ free?: boolean; url?: string | null; changed?: boolean }>("/api/plans/checkout", body),
  portal: () => api.post<{ url: string }>("/api/plans/portal", {}),
  dismiss: () => api.post<{ ok: true }>("/api/plans/prompt/dismiss", {}),
};
