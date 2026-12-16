import { api, ApiError } from "../../api";
import type { FormTemplate, PayBundle, PayField } from "./contract";

const BLOCKED = /ssn|social security|card number|credit card|\bcvv\b|\bcvc\b|\bpan\b/i;

export function safeFields(fields: PayField[]): PayField[] {
  return fields.filter((field) => !BLOCKED.test(`${field.key} ${field.label}`));
}

function routeMissing(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 501 || error.status === 503) return true;
  return error.status === 404 && (error.code === "route_not_found" || !error.code);
}

function field(raw: Record<string, unknown>, index: number): PayField | null {
  const id = String(raw.id ?? raw.key ?? index);
  const label = String(raw.label ?? raw.key ?? "Field");
  if (BLOCKED.test(`${raw.key ?? ""} ${label}`)) return null;
  return {
    id,
    key: String(raw.key ?? id),
    label,
    value: raw.value == null ? "" : String(raw.value),
    page: Number(raw.page ?? 1) || 1,
    x: Number(raw.x ?? 0.1),
    y: Number(raw.y ?? 0.1 + index * 0.08),
    w: Number(raw.w ?? 0.4),
    h: Number(raw.h ?? 0.04),
  };
}

function parseBundle(deadlineId: string, body: unknown): PayBundle {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const deadline = (raw.deadline ?? {}) as Record<string, unknown>;
  const race = (raw.race ?? {}) as Record<string, unknown>;
  const payee = (raw.payee ?? {}) as Record<string, unknown>;
  const form = (raw.form ?? {}) as Record<string, unknown>;
  const horses = Array.isArray(raw.horses) ? raw.horses : [];
  const fields = Array.isArray(form.fields) ? form.fields : Array.isArray(raw.fields) ? raw.fields : [];
  const address = Array.isArray(payee.address) ? payee.address.map(String) : [payee.addressLine1, payee.city, payee.state, payee.zip].filter(Boolean).map(String);
  return {
    deadlineId: String(deadline.id ?? raw.deadlineId ?? deadlineId),
    deadlineLabel: String(deadline.label ?? "Payment"),
    dueOn: deadline.dueOn ? String(deadline.dueOn) : null,
    amountCents: typeof deadline.amountCents === "number" ? deadline.amountCents : null,
    certifiedMail: raw.certifiedMail === true || deadline.certifiedMail === true,
    raceId: String(race.id ?? ""),
    raceName: String(race.name ?? "Race"),
    payeeName: String(payee.name ?? ""),
    payableTo: String(payee.payableTo ?? payee.name ?? ""),
    address,
    horses: horses
      .map((item) => {
        const row = item as Record<string, unknown>;
        return { id: String(row.id ?? ""), name: String(row.name ?? "Horse") };
      })
      .filter((item) => item.id),
    prefill: raw.prefill !== false,
    formTitle: String(form.title ?? "Official form"),
    formUrl: String(form.sourceUrl ?? form.url ?? ""),
    pageCount: Number(form.pageCount ?? 1) || 1,
    fields: safeFields(fields.map((item, index) => field(item as Record<string, unknown>, index)).filter((item): item is PayField => !!item)),
  };
}

/** Preview data used only when the pay route is not deployed. Example names only. */
export function previewBundle(deadlineId: string, mode: "one" | "many" | "fallback" = "one"): PayBundle {
  const horses =
    mode === "many"
      ? [
          { id: "horse-colt", name: "Preview Yearling" },
          { id: "horse-mare", name: "Example Mare" },
        ]
      : [{ id: "horse-colt", name: "Preview Yearling" }];
  return {
    deadlineId,
    deadlineLabel: "Sustaining payment",
    dueOn: "2026-12-17",
    amountCents: 25000,
    certifiedMail: true,
    raceId: "race-preview",
    raceName: "Preview Cup",
    payeeName: "Example Association",
    payableTo: "Preview Cup Sustaining",
    address: ["100 Example Ave", "Cypress, CA 90630"],
    horses,
    prefill: mode !== "fallback",
    formTitle: "Preview Cup nomination form",
    formUrl: "https://example.com/forms/preview-cup",
    pageCount: 1,
    fields: [
      { id: "horse", key: "horseName", label: "Horse", value: mode === "fallback" ? "" : "Preview Yearling", page: 1, x: 0.12, y: 0.22, w: 0.5, h: 0.045 },
      { id: "owner", key: "ownerName", label: "Owner", value: mode === "fallback" ? "" : "Example Owner", page: 1, x: 0.12, y: 0.32, w: 0.5, h: 0.045 },
      { id: "amount", key: "amount", label: "Amount", value: mode === "fallback" ? "" : "$250.00", page: 1, x: 0.12, y: 0.42, w: 0.28, h: 0.045 },
    ],
  };
}

export async function loadPayBundle(deadlineId: string): Promise<PayBundle> {
  try {
    return parseBundle(deadlineId, await api.get<unknown>(`/api/nominations/pay/${deadlineId}`));
  } catch (error) {
    if (routeMissing(error)) return previewBundle(deadlineId);
    throw error;
  }
}

export async function saveKit(deadlineId: string, input: { horseId: string; fields: { id: string; value: string }[]; signaturePng: string }): Promise<void> {
  try {
    await api.post(`/api/nominations/pay/${deadlineId}/kit`, input);
  } catch (error) {
    if (!routeMissing(error)) throw error;
  }
}

export async function loadTemplate(raceId: string): Promise<FormTemplate> {
  try {
    const body = await api.get<unknown>(`/api/admin/nominations/races/${raceId}/form-template`);
    const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const fields = Array.isArray(raw.fields) ? raw.fields : [];
    return {
      raceId,
      kind: raw.kind === "fillable" ? "fillable" : "flat",
      fields: safeFields(fields.map((item, index) => field(item as Record<string, unknown>, index)).filter((item): item is PayField => !!item)),
    };
  } catch (error) {
    if (!routeMissing(error)) throw error;
    const sample = previewBundle("preview");
    return { raceId, kind: "flat", fields: sample.fields };
  }
}

export async function saveTemplate(template: FormTemplate): Promise<void> {
  try {
    await api.put(`/api/admin/nominations/races/${template.raceId}/form-template`, template);
  } catch (error) {
    if (!routeMissing(error)) throw error;
  }
}

export async function verifyPayee(id: string): Promise<void> {
  try {
    await api.post(`/api/admin/nominations/payees/${id}/verify`, { verified: true });
  } catch (error) {
    if (!routeMissing(error)) throw error;
  }
}
