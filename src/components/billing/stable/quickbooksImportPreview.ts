/** Preview helpers for Barn Office QuickBooks, Google Sheets, and Excel invoice migration. */

export const QB_IMPORT_PATH = "/workspace/billing/import";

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
  invoiceNumber?: string;
  clientName?: string;
  horseName?: string | null;
  issuedOn?: string | null;
  issueDate?: string | null;
  dueOn?: string | null;
  dueDate?: string | null;
  totalCents?: number;
  balanceCents?: number;
  openBalanceCents?: number;
  status?: string;
};

export type QbListedInvoice = {
  clientName: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  openBalanceCents: number;
  status: string;
};

export type QbSkippedRow = {
  row: string;
  reason: string;
};

export type QbReconciliation = {
  fileTotalCents: number | null;
  importTotalCents: number;
  skippedTotalCents: number;
  matches: boolean | null;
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
  reconciliation?: unknown;
  previewInvoices?: unknown;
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
  invoices: QbListedInvoice[];
  reconciliation: QbReconciliation;
};

export const QB_SETUP_ERROR = /quickbooks isn't set up on this server yet/i;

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

function asCents(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value === "string" && value.trim()) {
    const n = Number(value.replace(/[$,]/g, ""));
    if (Number.isFinite(n)) return Math.round(n);
  }
  return null;
}

function asDay(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function invoiceIsPaid(invoice: QbInvoicePreview) {
  if (invoice.status === "paid") return true;
  if (invoice.status === "open") return false;
  const balance = invoice.balanceCents ?? invoice.openBalanceCents ?? 0;
  return balance === 0 && (invoice.totalCents ?? 0) > 0;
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
    const balance = invoice.balanceCents ?? invoice.openBalanceCents;
    openBalanceCents += Number.isFinite(balance) ? Number(balance) : 0;
  }
  return { openCount, paidCount, openBalanceCents, invoiceCount: rows.length };
}

function listedFromPreviewInvoice(invoice: QbInvoicePreview): QbListedInvoice | null {
  const invoiceNumber = (invoice.invoiceNumber || invoice.number || "").trim();
  const clientName = (invoice.clientName || "").trim();
  if (!invoiceNumber && !clientName) return null;
  const openBalanceCents = asCents(invoice.openBalanceCents ?? invoice.balanceCents) ?? 0;
  const status = (invoice.status || (invoiceIsPaid(invoice) ? "paid" : "open")).trim() || "open";
  return {
    clientName: clientName || "Owner not named",
    invoiceNumber: invoiceNumber || "No number",
    issueDate: asDay(invoice.issueDate ?? invoice.issuedOn),
    dueDate: asDay(invoice.dueDate ?? invoice.dueOn),
    openBalanceCents,
    status,
  };
}

function listedFromUnknown(entry: unknown): QbListedInvoice | null {
  if (!entry || typeof entry !== "object") return null;
  return listedFromPreviewInvoice(entry as QbInvoicePreview);
}

/** Prefer the new previewInvoices list; fall back to the invoices already on the current preview. */
export function listedInvoices(response: QbPreviewResponse | null | undefined): QbListedInvoice[] {
  const incoming = Array.isArray(response?.previewInvoices) ? response.previewInvoices : null;
  if (incoming?.length) return incoming.flatMap((entry) => listedFromUnknown(entry) ?? []);
  const invoices = Array.isArray(response?.preview?.invoices) ? response.preview.invoices : [];
  return invoices.flatMap((invoice) => listedFromPreviewInvoice(invoice) ?? []);
}

function readReconciliationObject(value: unknown): Partial<QbReconciliation> | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const fileTotalCents = row.fileTotalCents === null ? null : asCents(row.fileTotalCents);
  const importTotalCents = asCents(row.importTotalCents);
  const skippedTotalCents = asCents(row.skippedTotalCents);
  const matches = row.matches === true ? true : row.matches === false ? false : row.matches === null ? null : undefined;
  if (fileTotalCents === undefined && importTotalCents == null && skippedTotalCents == null && matches === undefined) return null;
  return {
    ...(fileTotalCents !== undefined ? { fileTotalCents } : {}),
    ...(importTotalCents != null ? { importTotalCents } : {}),
    ...(skippedTotalCents != null ? { skippedTotalCents } : {}),
    ...(matches !== undefined ? { matches } : {}),
  };
}

function splitSheetLine(line: string, delimiter: "," | "\t") {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else quoted = !quoted;
      continue;
    }
    if (!quoted && ch === delimiter) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function foldHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function parseMoneyToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$,]/g, "").trim();
  if (!cleaned || !/[0-9]/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

function moneyHeaderIndex(headers: string[]) {
  const folded = headers.map(foldHeader);
  const open = folded.findIndex((header) => ["openbalance", "balance", "amountdue", "outstanding"].includes(header));
  if (open >= 0) return open;
  return folded.findIndex((header) => ["amount", "total", "invoiceamount", "originalamount"].includes(header));
}

function looksLikeHeader(cells: string[]) {
  return cells.some((cell) => {
    const folded = foldHeader(cell);
    return ["invoicenumber", "invoiceno", "num", "invoice", "openbalance", "customer", "owner", "client", "name", "amount"].includes(folded);
  });
}

/** Sum open-balance (or amount) cells from a CSV or pasted sheet when the backend has not sent a file total. */
export function fileOpenTotalFromText(text: string | null | undefined): number | null {
  if (!text || !text.trim()) return null;
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return null;
  const delimiter: "," | "\t" = lines.slice(0, 8).some((line) => line.includes("\t")) ? "\t" : ",";
  const rows = lines.map((line) => splitSheetLine(line, delimiter));
  const headerAt = rows.findIndex(looksLikeHeader);
  if (headerAt < 0) return null;
  const moneyAt = moneyHeaderIndex(rows[headerAt]);
  if (moneyAt < 0) return null;
  let total = 0;
  let found = false;
  for (const row of rows.slice(headerAt + 1)) {
    const raw = row[moneyAt] ?? "";
    if (!raw || /^total\b/i.test(row[0] ?? "") || /^total\b/i.test(raw)) continue;
    const value = parseMoneyToCents(raw);
    if (value == null) continue;
    total += value;
    found = true;
  }
  return found ? total : null;
}

export function buildReconciliation(
  response: QbPreviewResponse | null | undefined,
  importTotalCents: number,
  fileText?: string | null,
): QbReconciliation {
  const fromApi = readReconciliationObject(response?.reconciliation) ?? readReconciliationObject((response?.preview as { reconciliation?: unknown } | undefined)?.reconciliation);
  const fileFromText = fileOpenTotalFromText(fileText);
  const fileTotalCents = fromApi?.fileTotalCents !== undefined ? fromApi.fileTotalCents : fileFromText;
  const importTotal = fromApi?.importTotalCents ?? importTotalCents;
  const skippedTotalCents =
    fromApi?.skippedTotalCents ?? (fileTotalCents != null ? Math.max(0, fileTotalCents - importTotal) : 0);
  let matches: boolean | null = fromApi?.matches ?? null;
  if (matches == null && fileTotalCents != null) matches = fileTotalCents === importTotal;
  return { fileTotalCents, importTotalCents: importTotal, skippedTotalCents, matches };
}

export function moneyWouldBeLeftOut(preview: QbCutoverPreview | null) {
  if (!preview) return false;
  if (preview.reconciliation.matches === false) return true;
  if (preview.reconciliation.skippedTotalCents > 0) return true;
  if (preview.invoiceCount === 0 && preview.skipped.length > 0) return true;
  if (preview.openCount === 0 && preview.skipped.length > 0 && preview.reconciliation.fileTotalCents) return true;
  return false;
}

export function canConfirmImport(preview: QbCutoverPreview | null) {
  if (!preview?.batchId) return false;
  return preview.invoiceCount > 0 || preview.clientCount > 0 || preview.horseCount > 0;
}

export function missingMoneyWarning(preview: QbCutoverPreview | null) {
  if (!preview || !moneyWouldBeLeftOut(preview)) return "";
  const fileTotal = preview.reconciliation.fileTotalCents;
  const importTotal = preview.reconciliation.importTotalCents;
  if (fileTotal != null && fileTotal !== importTotal) {
    return `This file shows ${moneyFromCents(fileTotal)} still owed, but Stayblz can import ${moneyFromCents(importTotal)}. ${moneyFromCents(Math.max(0, fileTotal - importTotal))} would be left out. Check the skipped rows and the invoice list before you continue.`;
  }
  if (preview.invoiceCount === 0) {
    return "Stayblz found no invoices to import from this file. Money in the file would be left out. Check the skipped rows, then fix the file or the column mapping and preview again.";
  }
  return "Some money in this file would be left out. Check the skipped rows and the invoice list before you confirm.";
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

export function requestFileText(request: QbPreviewRequest | null | undefined) {
  if (!request) return "";
  if (typeof request.text === "string" && request.text) return request.text;
  if (typeof request.body === "string" && request.body) return request.body;
  return "";
}

export function readQuickbooksPreview(response: QbPreviewResponse | null | undefined, fileText?: string | null): QbCutoverPreview | null {
  const batchId = typeof response?.batchId === "string" ? response.batchId : "";
  if (!batchId) return null;
  const preview = response?.preview ?? {};
  const invoices = Array.isArray(preview.invoices) ? preview.invoices : [];
  const listed = listedInvoices(response);
  const counts = invoiceCounts(invoices.length ? invoices : listed.map((row) => ({
    number: row.invoiceNumber,
    clientName: row.clientName,
    balanceCents: row.openBalanceCents,
    status: row.status,
  })));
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
    invoiceCount: counts.invoiceCount || listed.length,
    invoices: listed,
    reconciliation: buildReconciliation(response, counts.openBalanceCents, fileText),
  };
}

export function confirmImportLabel(preview: QbCutoverPreview | null) {
  const count = preview?.invoiceCount || preview?.openCount || 0;
  if (count === 1) return "Confirm & import 1 invoice — no emails or texts will be sent";
  if (count > 1) return `Confirm & import ${count} invoices — no emails or texts will be sent`;
  if ((preview?.clientCount ?? 0) > 0) return "Confirm & import clients — no emails or texts will be sent";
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
