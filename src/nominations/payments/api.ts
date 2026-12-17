import { api } from "../../api";

export type InstallmentStatus = "due" | "paid_stayblz" | "paid_manual" | "missed" | "not_eligible";

export type PaymentRecord = {
  id: string;
  amountCents: number;
  paidOn: string;
  method: string;
  reference: string;
  note: string;
  receiptUrl: string;
};

export type Installment = {
  id: string;
  key: string;
  kind: string;
  label: string;
  dueOn: string | null;
  amountCents: number | null;
  status: InstallmentStatus;
  paymentId: string | null;
  record: PaymentRecord | null;
};

export type StakeTimeline = {
  raceId: string;
  raceName: string;
  trackName: string;
  installments: Installment[];
};

export type PaymentView = {
  horseId: string;
  horseName: string;
  raceId: string;
  raceName: string;
  trackName: string;
  deadlineId: string;
  installmentKey: string;
  label: string;
  kind: string;
  dueOn: string | null;
  amountCents: number | null;
  status: InstallmentStatus;
  paymentId: string | null;
  daysLeft: number | null;
};

export type ManualInput = {
  deadlineId: string;
  installmentKey: string;
  amountCents: number;
  paidOn: string;
  method: string;
  reference?: string;
  note?: string;
  receiptUrl?: string;
};

function installment(value: unknown): Installment | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = String(row.id ?? "");
  if (!id) return null;
  const record = row.record && typeof row.record === "object" ? (row.record as Record<string, unknown>) : null;
  return {
    id,
    key: String(row.key ?? ""),
    kind: String(row.kind ?? ""),
    label: String(row.label ?? ""),
    dueOn: row.dueOn == null ? null : String(row.dueOn),
    amountCents: typeof row.amountCents === "number" ? row.amountCents : null,
    status: String(row.status ?? "due") as InstallmentStatus,
    paymentId: row.paymentId == null ? null : String(row.paymentId),
    record: record
      ? {
          id: String(record.id ?? ""),
          amountCents: Number(record.amountCents ?? 0),
          paidOn: String(record.paidOn ?? ""),
          method: String(record.method ?? ""),
          reference: String(record.reference ?? ""),
          note: String(record.note ?? ""),
          receiptUrl: String(record.receiptUrl ?? ""),
        }
      : null,
  };
}

export function statusLabel(status: InstallmentStatus) {
  if (status === "paid_stayblz") return "Paid via Stayblz";
  if (status === "paid_manual") return "Paid by you";
  if (status === "missed") return "Missed";
  if (status === "not_eligible") return "Not eligible";
  return "Due";
}

export const paymentApi = {
  timeline: async (horseId: string) => {
    const body = await api.get<{ stakes?: unknown; next?: PaymentView | null }>(`/api/nominations/horses/${horseId}/payment-timeline`);
    const stakes = Array.isArray(body.stakes)
      ? body.stakes.map((item) => {
          const row = item as Record<string, unknown>;
          return {
            raceId: String(row.raceId ?? ""),
            raceName: String(row.raceName ?? ""),
            trackName: String(row.trackName ?? ""),
            installments: Array.isArray(row.installments) ? row.installments.map(installment).filter((row): row is Installment => !!row) : [],
          };
        })
      : [];
    return { stakes, next: body.next ?? null };
  },
  upcoming: async () => {
    const body = await api.get<{ payments?: PaymentView[]; totalCents?: number; hiddenAmounts?: number }>(`/api/nominations/upcoming-payments`);
    return {
      payments: Array.isArray(body.payments) ? body.payments : [],
      totalCents: typeof body.totalCents === "number" ? body.totalCents : 0,
      hiddenAmounts: typeof body.hiddenAmounts === "number" ? body.hiddenAmounts : 0,
    };
  },
  create: (horseId: string, input: ManualInput) =>
    api.post(`/api/nominations/horses/${horseId}/manual-payments`, input),
  update: (id: string, input: ManualInput) => api.patch(`/api/nominations/manual-payments/${id}`, input),
  remove: (id: string) => api.delete(`/api/nominations/manual-payments/${id}`),
};
