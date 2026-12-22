import { api, ApiError } from "../../api";
import { displayHorseName } from "../horseName";
import type { CheckPayment, FormTemplate, KitStrategy, MappedField, PayCover, PayKit } from "./contract";

const BLOCKED = /card|cvv|cvc|ssn|social|taxid|tax id|signature/i;

function routeMissing(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 501) return true;
  return error.status === 404 && error.code === "route_not_found";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function coverOf(raw: Record<string, unknown> | null): PayCover {
  const cover = raw ?? {};
  const lines = Array.isArray(cover.addressLines) ? cover.addressLines.map(String) : [];
  return {
    payableTo: cover.payableTo == null ? null : String(cover.payableTo),
    addressLines: lines,
    payeeVerified: cover.payeeVerified === true,
    deadlineLabel: cover.deadlineLabel == null ? null : String(cover.deadlineLabel),
    dueOn: cover.dueOn == null ? null : String(cover.dueOn),
    amountCents: num(cover.amountCents),
    certifiedMail: cover.certifiedMail === true,
    email: cover.email == null ? null : String(cover.email),
    fax: cover.fax == null ? null : String(cover.fax),
  };
}

function factsOf(raw: unknown): Record<string, string> {
  const facts = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(facts)) {
    if (BLOCKED.test(key)) continue;
    next[key] = value == null ? "" : String(value);
  }
  return next;
}

export function parseKit(raceId: string, horseId: string, documentId: string, deadlineId: string, body: unknown): PayKit {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const document = (raw.document ?? {}) as Record<string, unknown>;
  const strategy = raw.strategy === "acroform" || raw.strategy === "overlay" || raw.strategy === "sheet" ? raw.strategy : "sheet";
  return {
    raceId,
    horseId,
    documentId: String(document.id ?? documentId),
    deadlineId,
    documentTitle: String(document.title ?? "Official form"),
    strategy,
    facts: factsOf(raw.facts),
    cover: coverOf((raw.cover ?? null) as Record<string, unknown> | null),
  };
}

export function previewKit(raceId: string, horseId: string, documentId: string, deadlineId: string, mode: "ready" | "sheet" = "ready"): PayKit {
  return parseKit(raceId, horseId, documentId || "doc-preview", deadlineId, {
    strategy: mode === "sheet" ? "sheet" : "overlay",
    facts: {
      horseName: mode === "sheet" ? "" : "Preview Yearling",
      sire: mode === "sheet" ? "" : "Example Sire",
      dam: mode === "sheet" ? "" : "Example Mare",
      ownerName: mode === "sheet" ? "" : "Example Owner",
      ownerAddress: mode === "sheet" ? "" : "Cypress, CA",
    },
    cover: {
      payableTo: "Preview Cup Sustaining",
      addressLines: ["100 Example Ave", "Cypress, CA 90630"],
      payeeVerified: true,
      deadlineLabel: "Sustaining payment",
      dueOn: "2026-12-17",
      amountCents: 25000,
      certifiedMail: true,
      email: null,
      fax: null,
    },
    document: { id: documentId || "doc-preview", title: "Preview Cup nomination form" },
  });
}

export type PayHorse = { id: string; name: string };

function remember(seen: Map<string, string>, id: unknown, name: unknown, extras: { dam?: unknown; sire?: unknown; foalYear?: unknown; damName?: unknown } = {}) {
  const key = id == null ? "" : String(id).trim();
  if (!key || seen.has(key)) return;
  const year = typeof extras.foalYear === "number" ? extras.foalYear : typeof extras.foalYear === "string" && extras.foalYear.trim() ? Number(extras.foalYear) : null;
  const label = displayHorseName(name == null ? "" : String(name), {
    dam: extras.dam == null ? "" : String(extras.dam),
    sire: extras.sire == null ? "" : String(extras.sire),
    damName: extras.damName == null ? "" : String(extras.damName),
    foalYear: year && Number.isFinite(year) ? year : null,
  });
  seen.set(key, label || "Horse");
}

/** Horses named on a schedule row, including the grouped eligibleHorses shape. */
export function horsesFromSchedule(body: unknown): PayHorse[] {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const list = Array.isArray(body) ? body : Array.isArray(raw.schedule) ? raw.schedule : Array.isArray(raw.items) ? raw.items : [];
  const seen = new Map<string, string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    remember(seen, row.horseId ?? row.horse_id, row.horseName ?? row.horse_name, { dam: row.dam, sire: row.sire, foalYear: row.foalYear ?? row.foal_year, damName: row.damName ?? row.dam_name });
    const nested = Array.isArray(row.eligibleHorses)
      ? row.eligibleHorses
      : Array.isArray(row.eligible_horses)
        ? row.eligible_horses
        : [];
    for (const horse of nested) {
      if (!horse || typeof horse !== "object") continue;
      const mark = horse as Record<string, unknown>;
      remember(seen, mark.id ?? mark.horseId ?? mark.horse_id, mark.name ?? mark.horseName ?? mark.horse_name, { dam: mark.dam, sire: mark.sire, foalYear: mark.foalYear ?? mark.foal_year, damName: mark.damName ?? mark.dam_name });
    }
  }
  return [...seen.entries()].map(([id, name]) => ({ id, name }));
}

/**
 * The signed-in owner's horses, plus any horse the schedule already names.
 * A race or deadline filter used to drop every row, because grouped schedule
 * rows have no top-level horseId. The race only preselects; it does not hide horses.
 */
export async function horsesForPay(_raceId: string, _deadlineId: string): Promise<PayHorse[]> {
  const seen = new Map<string, string>();
  let ownerReached = false;
  let scheduleReached = false;
  let failure: unknown = null;

  try {
    const mine = await api.get<unknown>("/api/community/me");
    const person = mine && typeof mine === "object" ? (mine as { person?: { id?: string } | null }).person : null;
    ownerReached = true;
    if (person?.id) {
      const listed = await api.get<unknown>(`/api/community/people/${encodeURIComponent(person.id)}/horses`);
      const horses =
        listed && typeof listed === "object" && Array.isArray((listed as { horses?: unknown }).horses)
          ? (listed as { horses: Record<string, unknown>[] }).horses
          : [];
      for (const horse of horses) remember(seen, horse?.id, horse?.name, { dam: horse?.dam, sire: horse?.sire, foalYear: horse?.foaledYear ?? horse?.foaled_year ?? horse?.foalYear });
    }
  } catch (error) {
    if (routeMissing(error)) ownerReached = false;
    else failure = error;
  }

  try {
    const body = await api.get<unknown>("/api/nominations/my-schedule");
    scheduleReached = true;
    for (const horse of horsesFromSchedule(body)) remember(seen, horse.id, horse.name);
  } catch (error) {
    if (!routeMissing(error)) failure = failure ?? error;
  }

  if (!ownerReached && !scheduleReached) {
    if (failure) throw failure;
    return [
      { id: "horse-preview", name: "Preview Yearling" },
      { id: "horse-other", name: "Example Mare" },
    ];
  }
  if (seen.size === 0 && failure && !ownerReached) throw failure;
  return [...seen.entries()].map(([id, name]) => ({ id, name }));
}

/** The verified official form for this race, or the preview id when that route is not deployed. */
export async function officialDocumentId(raceId: string): Promise<string | null> {
  try {
    const body = await api.get<unknown>(`/api/nominations/races/${raceId}/documents`);
    const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const list = Array.isArray(body) ? body : Array.isArray(raw.documents) ? raw.documents : Array.isArray(raw.items) ? raw.items : [];
    const forms = list.filter((item): item is Record<string, unknown> => !!item && typeof item === "object");
    const form = forms.find((item) => item.kind === "nomination_form" || item.kind === "official_form") ?? forms[0];
    const id = form?.id == null ? "" : String(form.id);
    return id || null;
  } catch (error) {
    if (routeMissing(error)) return "doc-preview";
    throw error;
  }
}

export async function loadKit(raceId: string, horseId: string, documentId: string, deadlineId: string): Promise<PayKit> {
  const query = new URLSearchParams({ horseId, documentId, deadlineId });
  try {
    const body = await api.get<unknown>(`/api/nominations/races/${raceId}/kit?${query}`);
    return parseKit(raceId, horseId, documentId, deadlineId, body);
  } catch (error) {
    if (routeMissing(error)) return previewKit(raceId, horseId, documentId, deadlineId);
    throw error;
  }
}

export async function postKit(raceId: string, input: { horseId: string; documentId: string; deadlineId: string; signaturePng: string; facts: Record<string, string> }): Promise<{ pdfBase64: string | null; filledFormId: string | null; cover: PayCover | null }> {
  try {
    const body = await api.post<unknown>(`/api/nominations/races/${raceId}/kit`, input);
    const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const filled = (raw.filledForm ?? {}) as Record<string, unknown>;
    return {
      pdfBase64: typeof raw.pdfBase64 === "string" ? raw.pdfBase64 : null,
      filledFormId: filled.id == null ? null : String(filled.id),
      cover: coverOf((raw.cover ?? null) as Record<string, unknown> | null),
    };
  } catch (error) {
    if (routeMissing(error)) return { pdfBase64: null, filledFormId: null, cover: null };
    throw error;
  }
}

function paymentOf(body: unknown): CheckPayment {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const payment = (raw.payment ?? raw) as Record<string, unknown>;
  return {
    id: String(payment.id ?? ""),
    status: String(payment.status ?? "unstarted"),
    provider: payment.provider == null ? null : String(payment.provider),
    amountCents: num(payment.amountCents),
    providerCostCents: num(payment.providerCostCents),
    stayblzFeeCents: num(payment.stayblzFeeCents),
    currency: String(payment.currency ?? "usd"),
  };
}

export async function createCheckPayment(filledFormId: string): Promise<CheckPayment | null> {
  try {
    return paymentOf(await api.post<unknown>(`/api/nominations/filled-forms/${filledFormId}/payments`, {}));
  } catch (error) {
    if (routeMissing(error)) return null;
    throw error;
  }
}

export async function readCheckPayment(id: string): Promise<CheckPayment | null> {
  try {
    return paymentOf(await api.get<unknown>(`/api/nominations/payments/${id}`));
  } catch (error) {
    if (routeMissing(error)) return null;
    throw error;
  }
}

/** Price text only from the payment record. No fallback amount. */
export function digitalPrice(payment: CheckPayment | null, format: (cents: number) => string): string | null {
  if (!payment) return null;
  const parts: string[] = [];
  if (payment.stayblzFeeCents != null) parts.push(`Stayblz fee ${format(payment.stayblzFeeCents)}`);
  if (payment.providerCostCents != null) parts.push(`Provider ${format(payment.providerCostCents)}`);
  return parts.length ? parts.join(" · ") : null;
}

function mapped(raw: Record<string, unknown>): MappedField | null {
  const key = String(raw.key ?? "");
  if (!key || BLOCKED.test(key)) return null;
  return {
    key,
    acroName: String(raw.acroName ?? ""),
    page: Number(raw.page ?? 1) || 1,
    x: Number(raw.x ?? 0.1),
    y: Number(raw.y ?? 0.2),
    size: Number(raw.size ?? 12) || 12,
  };
}

function templateOf(raw: Record<string, unknown>): FormTemplate {
  const map = (raw.fieldMap ?? {}) as Record<string, unknown>;
  const fields = Array.isArray(map.fields) ? map.fields : [];
  const strategy: KitStrategy = raw.strategy === "acroform" || raw.strategy === "overlay" || raw.strategy === "sheet" ? raw.strategy : "sheet";
  return {
    id: String(raw.id ?? ""),
    documentId: String(raw.documentId ?? ""),
    raceId: String(raw.raceId ?? ""),
    strategy,
    fieldMap: { fields: fields.map((item) => mapped(item as Record<string, unknown>)).filter((item): item is MappedField => !!item) },
    mailMethod: String(raw.mailMethod ?? ""),
    contactEmail: String(raw.contactEmail ?? ""),
    contactFax: String(raw.contactFax ?? ""),
  };
}

export function previewTemplate(raceId: string): FormTemplate {
  return templateOf({
    id: "template-preview",
    documentId: "doc-preview",
    raceId,
    strategy: "overlay",
    mailMethod: "certified",
    contactEmail: "",
    contactFax: "",
    fieldMap: {
      fields: [
        { key: "horseName", acroName: "HorseName", page: 1, x: 0.12, y: 0.22, size: 12 },
        { key: "ownerName", acroName: "OwnerName", page: 1, x: 0.12, y: 0.34, size: 12 },
      ],
    },
  });
}

export async function loadTemplates(raceId: string): Promise<FormTemplate[]> {
  try {
    const body = await api.get<unknown>(`/api/admin/nominations/races/${raceId}/templates`);
    const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const rows = Array.isArray(raw.templates) ? raw.templates : [];
    return rows.map((item) => templateOf(item as Record<string, unknown>));
  } catch (error) {
    if (routeMissing(error)) return [previewTemplate(raceId)];
    throw error;
  }
}

export async function saveTemplate(template: FormTemplate): Promise<void> {
  const body = {
    documentId: template.documentId,
    strategy: template.strategy,
    fieldMap: template.fieldMap,
    mailMethod: template.mailMethod,
    contactEmail: template.contactEmail,
    contactFax: template.contactFax,
  };
  try {
    if (template.id && template.id !== "template-preview") await api.patch(`/api/admin/nominations/templates/${template.id}`, body);
    else await api.post("/api/admin/nominations/templates", body);
  } catch (error) {
    if (!routeMissing(error)) throw error;
  }
}

export async function templateFieldNames(templateId: string): Promise<string[]> {
  try {
    const body = await api.get<unknown>(`/api/admin/nominations/templates/${templateId}/fields`);
    const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    return Array.isArray(raw.fields) ? raw.fields.map(String) : [];
  } catch (error) {
    if (routeMissing(error)) return ["HorseName", "OwnerName"];
    throw error;
  }
}

/** Verified only with the official link and day it was checked. The server refuses it without them. */
export async function verifyPayee(id: string, proof: { officialUrl: string; lastVerifiedOn: string }): Promise<void> {
  await api.patch(`/api/admin/nominations/payees/${id}`, { status: "verified", officialUrl: proof.officialUrl, lastVerifiedOn: proof.lastVerifiedOn });
}
