/** Preview helpers for Barn Office QuickBooks, Google Sheets, and Excel invoice migration. */

export const QB_CANONICAL_FIELDS = [
  "invoiceNumber",
  "clientName",
  "horseName",
  "issuedOn",
  "dueOn",
  "periodStart",
  "periodEnd",
  "amount",
  "openBalance",
  "status",
  "memo",
  "email",
  "phone",
] as const;

export type QbCanonicalField = (typeof QB_CANONICAL_FIELDS)[number];

export const QB_FIELD_LABELS: Record<QbCanonicalField, string> = {
  invoiceNumber: "Invoice number",
  clientName: "Owner / client",
  horseName: "Horse",
  issuedOn: "Invoice date",
  dueOn: "Due date",
  periodStart: "Service period start",
  periodEnd: "Service period end",
  amount: "Amount",
  openBalance: "Open balance",
  status: "Status",
  memo: "Memo",
  email: "Email",
  phone: "Phone",
};

export type QbInvoicePreview = {
  number?: string;
  clientName?: string;
  horseName?: string | null;
  totalCents?: number;
  balanceCents?: number;
  status?: string;
};

export type QbSkippedRow = {
  row: string;
  reason: string;
};

export type QbPreviewPayload = {
  clients?: unknown[];
  horses?: unknown[];
  invoices?: QbInvoicePreview[];
  duplicates?: unknown[];
  skipped?: unknown[];
  headers?: unknown[];
  mapping?: Record<string, unknown>;
};

export type QbPreviewResponse = {
  batchId?: string;
  summary?: string;
  preview?: QbPreviewPayload;
};

export type QbPreviewRequest = {
  source: "qbo" | "desktop";
  filename?: string;
  body?: string;
  bodyBase64?: string;
  text?: string;
  mapping?: Record<string, string>;
};

export type QbCutoverPreview = {
  batchId: string;
  summary: string;
  openCount: number;
  openBalanceCents: number;
  paidCount: number;
  clientCount: number;
  horseCount: number;
  duplicates: string[];
  skipped: QbSkippedRow[];
  headers: string[];
  mapping: Record<string, string>;
  invoiceCount: number;
};

export const QB_ONLINE_NOTE =
  "File upload and Google Sheets paste work right now. Direct QuickBooks Online sync can be connected later.";

export const QB_SETUP_ERROR = /quickbooks isn't set up on this server yet/i;

/** Connect stays hidden unless the server says Intuit OAuth is configured. */
export function showQuickbooksOnlineConnect(status: { onlineConfigured?: unknown } | null | undefined) {
  return status?.onlineConfigured === true;
}

export function isQuickbooksSetupMessage(message: string | null | undefined) {
  return !!message && QB_SETUP_ERROR.test(message);
}

export function moneyFromCents(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function parseSkippedRows(skipped: unknown[] | undefined): QbSkippedRow[] {
  if (!Array.isArray(skipped)) return [];
  return skipped.flatMap((entry) => {
    if (typeof entry === "string") {
      const match = entry.match(/^Row\s+(\d+)\s*:\s*(.*)$/i);
      if (match) return [{ row: match[1], reason: match[2].trim() || entry }];
      return [{ row: "", reason: entry }];
    }
    if (entry && typeof entry === "object") {
      const row = entry as { row?: unknown; line?: unknown; rowNumber?: unknown; reason?: unknown; message?: unknown };
      const number = row.row ?? row.line ?? row.rowNumber;
      const reason = typeof row.reason === "string" ? row.reason : typeof row.message === "string" ? row.message : "";
      if (!reason && number == null) return [];
      return [{ row: number == null ? "" : String(number), reason: reason || "This row needs a fix before import." }];
    }
    return [];
  });
}

function asStringList(value: unknown[] | undefined) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => (typeof entry === "string" && entry.trim() ? [entry.trim()] : []));
}

function asHeaders(value: unknown[] | undefined) {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => String(entry ?? "").trim()).filter(Boolean);
}

function invoiceIsPaid(invoice: QbInvoicePreview) {
  if (invoice.status === "paid") return true;
  if (invoice.status === "open") return false;
  return (invoice.balanceCents ?? 0) === 0 && (invoice.totalCents ?? 0) > 0;
}

export function invoiceCounts(invoices: QbInvoicePreview[] | undefined) {
  const rows = Array.isArray(invoices) ? invoices : [];
  let openCount = 0;
  let paidCount = 0;
  let openBalanceCents = 0;
  for (const invoice of rows) {
    if (invoiceIsPaid(invoice)) {
      paidCount += 1;
      continue;
    }
    openCount += 1;
    openBalanceCents += Number.isFinite(invoice.balanceCents) ? Number(invoice.balanceCents) : 0;
  }
  return { openCount, paidCount, openBalanceCents, invoiceCount: rows.length };
}

/** Invert backend field→header mapping into header→field for the remap selects. */
export function headerMappingFromPreview(headers: string[], mapping: Record<string, unknown> | undefined) {
  const next: Record<string, string> = {};
  if (!mapping) return next;
  for (const [key, raw] of Object.entries(mapping)) {
    if (typeof raw !== "string" || !raw) continue;
    if (headers.includes(key) && QB_CANONICAL_FIELDS.includes(raw as QbCanonicalField)) {
      next[key] = raw;
      continue;
    }
    if (headers.includes(raw) && QB_CANONICAL_FIELDS.includes(key as QbCanonicalField)) {
      next[raw] = key;
    }
  }
  return next;
}

export function mappingForPreview(headerToField: Record<string, string>) {
  const mapping: Record<string, string> = {};
  for (const [header, field] of Object.entries(headerToField)) {
    if (header && field) mapping[header] = field;
  }
  return mapping;
}

export function pastePreviewBody(text: string, mapping?: Record<string, string>): QbPreviewRequest {
  return {
    source: "desktop",
    filename: "paste.tsv",
    text,
    ...(mapping && Object.keys(mapping).length ? { mapping } : {}),
  };
}

export function readQuickbooksPreview(response: QbPreviewResponse | null | undefined): QbCutoverPreview | null {
  const batchId = typeof response?.batchId === "string" ? response.batchId : "";
  if (!batchId) return null;
  const preview = response?.preview ?? {};
  const invoices = Array.isArray(preview.invoices) ? preview.invoices : [];
  const counts = invoiceCounts(invoices);
  const headers = asHeaders(preview.headers);
  return {
    batchId,
    summary: typeof response?.summary === "string" ? response.summary : "",
    openCount: counts.openCount,
    openBalanceCents: counts.openBalanceCents,
    paidCount: counts.paidCount,
    clientCount: Array.isArray(preview.clients) ? preview.clients.length : 0,
    horseCount: Array.isArray(preview.horses) ? preview.horses.length : 0,
    duplicates: asStringList(preview.duplicates),
    skipped: parseSkippedRows(preview.skipped),
    headers,
    mapping: headerMappingFromPreview(headers, preview.mapping),
    invoiceCount: counts.invoiceCount,
  };
}

export function confirmImportLabel(preview: QbCutoverPreview | null) {
  const count = preview?.invoiceCount || preview?.openCount || 0;
  if (count === 1) return "Confirm & import 1 invoice — no emails or texts will be sent";
  if (count > 1) return `Confirm & import ${count} invoices — no emails or texts will be sent`;
  return "Confirm & import — no emails or texts will be sent";
}

export function importClashMessages(result: { skipped?: unknown; conflicts?: unknown } | null | undefined) {
  const skipped = parseSkippedRows(Array.isArray(result?.skipped) ? result.skipped : []);
  const conflicts = asStringList(Array.isArray(result?.conflicts) ? result.conflicts : []);
  return [
    ...conflicts,
    ...skipped.map((row) => (row.row ? `Row ${row.row}: ${row.reason}` : row.reason)),
  ];
}
