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
  paymentCreditCents: number;
  paymentCreditCount: number;
};

export type QbPreviewMessage = {
  tone: "ok" | "warn" | "hint";
  text: string;
};

export const QB_SETUP_ERROR = /quickbooks isn't set up on this server yet/i;

export function isQuickbooksSetupMessage(message: string | null | undefined) {
  return !!message && QB_SETUP_ERROR.test(message);
}

export function moneyFromCents(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Show invoice dates as Dec 1, 2026. Leave unknown values as they arrived. */
export function readableImportDate(value: string | null | undefined) {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (iso) {
    const month = MONTHS[Number(iso[2]) - 1];
    if (month) return `${month} ${Number(iso[3])}, ${iso[1]}`;
  }
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (us) {
    const month = MONTHS[Number(us[1]) - 1];
    if (month) return `${month} ${Number(us[2])}, ${us[3]}`;
  }
  return raw;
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
    return ["invoicenumber", "invoiceno", "num", "invoice", "openbalance", "customer", "owner", "client", "name", "amount", "transactiontype"].includes(folded);
  });
}

function rowLooksLikeTotal(row: string[]) {
  return row.some((cell) => /^total\b/i.test(cell.trim()));
}

function transactionTypeIndex(headers: string[]) {
  return headers.map(foldHeader).findIndex((header) => header === "transactiontype" || header === "type");
}

function isPaymentOrCreditType(value: string) {
  return /^(payment|credit|credit memo|creditmemo)$/i.test(value.trim());
}

function isInvoiceType(value: string) {
  const type = value.trim().toLowerCase();
  return !type || type === "invoice";
}

export function skippedLooksLikePaymentOrCredit(reason: string) {
  return /\b(payment|credit memo|credit)\b/i.test(reason);
}

export function looksLikeInvoiceReport(headers: string[]) {
  const folded = headers.map(foldHeader);
  return folded.some((header) =>
    ["transactiontype", "openbalance", "duedate", "invoicenumber", "invoiceno", "num", "invoice"].includes(header),
  );
}

export function looksLikeContactList(headers: string[]) {
  if (looksLikeInvoiceReport(headers)) return false;
  const folded = headers.map(foldHeader);
  return folded.some((header) => ["email", "emails", "phone", "phones", "customer", "contact", "client", "owner", "name"].includes(header));
}

type FileMoney = {
  invoiceTotalCents: number | null;
  paymentCreditCents: number;
  paymentCreditCount: number;
};

function emptyFileMoney(): FileMoney {
  return { invoiceTotalCents: null, paymentCreditCents: 0, paymentCreditCount: 0 };
}

/** Read invoice open balances, and any payment or credit amounts, from a CSV or pasted sheet. */
export function fileMoneyFromText(text: string | null | undefined): FileMoney {
  if (!text || !text.trim()) return emptyFileMoney();
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return emptyFileMoney();
  const delimiter: "," | "\t" = lines.slice(0, 8).some((line) => line.includes("\t")) ? "\t" : ",";
  const rows = lines.map((line) => splitSheetLine(line, delimiter));
  const headerAt = rows.findIndex(looksLikeHeader);
  if (headerAt < 0) return emptyFileMoney();
  const headers = rows[headerAt];
  const moneyAt = moneyHeaderIndex(headers);
  if (moneyAt < 0) return emptyFileMoney();
  const typeAt = transactionTypeIndex(headers);
  let invoiceTotal = 0;
  let invoiceFound = false;
  let paymentCreditCents = 0;
  let paymentCreditCount = 0;
  for (const row of rows.slice(headerAt + 1)) {
    if (rowLooksLikeTotal(row)) continue;
    const raw = row[moneyAt] ?? "";
    if (!raw) continue;
    const value = parseMoneyToCents(raw);
    if (value == null) continue;
    const type = typeAt >= 0 ? (row[typeAt] ?? "") : "";
    if (typeAt >= 0 && isPaymentOrCreditType(type)) {
      paymentCreditCents += value;
      paymentCreditCount += 1;
      continue;
    }
    if (typeAt >= 0 && !isInvoiceType(type)) continue;
    invoiceTotal += value;
    invoiceFound = true;
  }
  return {
    invoiceTotalCents: invoiceFound ? invoiceTotal : typeAt >= 0 ? 0 : null,
    paymentCreditCents,
    paymentCreditCount,
  };
}

/** Sum open-balance (or amount) cells from a CSV or pasted sheet when the backend has not sent a file total. */
export function fileOpenTotalFromText(text: string | null | undefined): number | null {
  return fileMoneyFromText(text).invoiceTotalCents;
}

export function buildReconciliation(
  response: QbPreviewResponse | null | undefined,
  importTotalCents: number,
  fileText?: string | null,
): QbReconciliation {
  const fromApi = readReconciliationObject(response?.reconciliation) ?? readReconciliationObject((response?.preview as { reconciliation?: unknown } | undefined)?.reconciliation);
  const fileMoney = fileMoneyFromText(fileText);
  const fileFromText = fileMoney.invoiceTotalCents;
  const fileTotalCents = fromApi?.fileTotalCents !== undefined ? fromApi.fileTotalCents : fileFromText;
  const importTotal = fromApi?.importTotalCents ?? importTotalCents;
  const skippedFromTotals = fileTotalCents != null ? Math.max(0, fileTotalCents - importTotal) : 0;
  const skippedTotalCents = fromApi?.skippedTotalCents ?? Math.max(skippedFromTotals, fileMoney.paymentCreditCents);
  const totalsDiffer = fileTotalCents != null && fileTotalCents !== importTotal;
  const moneyLeftOut = skippedTotalCents > 0 || fileMoney.paymentCreditCents > 0;
  let matches: boolean | null = fileTotalCents == null ? (fromApi?.matches ?? null) : fileTotalCents === importTotal && !moneyLeftOut;
  if (matches === true && (totalsDiffer || moneyLeftOut)) matches = false;
  if (totalsDiffer || moneyLeftOut) matches = false;
  return { fileTotalCents, importTotalCents: importTotal, skippedTotalCents, matches };
}

export function paymentCreditsLeftOut(preview: QbCutoverPreview | null) {
  if (!preview) return false;
  if (preview.paymentCreditCount > 0 || preview.paymentCreditCents > 0) return true;
  return preview.skipped.length > 0 && preview.skipped.every((row) => skippedLooksLikePaymentOrCredit(row.reason));
}

export function invoiceReportWithNoInvoices(preview: QbCutoverPreview | null) {
  if (!preview) return false;
  if (preview.invoiceCount > 0 || preview.openCount > 0) return false;
  if (looksLikeContactList(preview.headers) && preview.clientCount > 0) return false;
  if (looksLikeInvoiceReport(preview.headers)) return true;
  if (paymentCreditsLeftOut(preview)) return true;
  return preview.skipped.length > 0 && preview.clientCount > 0 && !looksLikeContactList(preview.headers);
}

export function moneyWouldBeLeftOut(preview: QbCutoverPreview | null) {
  if (!preview) return false;
  if (preview.reconciliation.matches === false) return true;
  if (preview.reconciliation.skippedTotalCents > 0) return true;
  if (paymentCreditsLeftOut(preview)) return true;
  if (preview.invoiceCount === 0 && preview.skipped.length > 0) return true;
  if (preview.openCount === 0 && preview.skipped.length > 0 && preview.reconciliation.fileTotalCents) return true;
  return false;
}

export function canConfirmImport(preview: QbCutoverPreview | null) {
  if (!preview?.batchId) return false;
  if (invoiceReportWithNoInvoices(preview)) return false;
  return preview.invoiceCount > 0 || preview.clientCount > 0 || preview.horseCount > 0;
}

export function previewNeedsAttention(preview: QbCutoverPreview | null) {
  if (!preview) return false;
  if (invoiceReportWithNoInvoices(preview)) return false;
  if (preview.skipped.length > 0) return true;
  if (moneyWouldBeLeftOut(preview)) return true;
  return false;
}

export function previewBalanceMessage(preview: QbCutoverPreview | null): QbPreviewMessage | null {
  if (!preview) return null;
  const recon = preview.reconciliation;
  const totalsDiffer = recon.fileTotalCents != null && recon.fileTotalCents !== recon.importTotalCents;
  const leftOut = moneyWouldBeLeftOut(preview) || totalsDiffer;
  if (leftOut) {
    if (paymentCreditsLeftOut(preview)) {
      const amount = preview.paymentCreditCents || recon.skippedTotalCents || recon.fileTotalCents || 0;
      if (preview.invoiceCount === 0) {
        return {
          tone: "warn",
          text: `This file has ${moneyFromCents(amount)} in payments or credits. Stayblz left those rows out. No open invoices were found.`,
        };
      }
      return {
        tone: "warn",
        text: `${moneyFromCents(amount)} in payments or credits was left out of the invoice import. Check the skipped rows before you confirm.`,
      };
    }
    if (recon.fileTotalCents != null && recon.fileTotalCents !== recon.importTotalCents) {
      const left = Math.max(recon.skippedTotalCents, recon.fileTotalCents - recon.importTotalCents, 0);
      return {
        tone: "warn",
        text:
          preview.invoiceCount === 0
            ? `Stayblz can import ${moneyFromCents(recon.importTotalCents)} from this file. ${moneyFromCents(left)} would be left out. No open invoices were found.`
            : `Stayblz can import ${moneyFromCents(recon.importTotalCents)} from this file. ${moneyFromCents(left)} would be left out. Check the skipped rows and the invoice list before you continue.`,
      };
    }
    if (preview.invoiceCount === 0) {
      return {
        tone: "warn",
        text: "No open invoices were found in this file.",
      };
    }
    return {
      tone: "warn",
      text: "Some rows in this file would be left out. Check the skipped rows and the invoice list before you confirm.",
    };
  }
  if (recon.matches === true && recon.fileTotalCents === recon.importTotalCents && recon.skippedTotalCents === 0) {
    return { tone: "ok", text: "The open balance Stayblz found matches the file." };
  }
  if (recon.matches == null || recon.fileTotalCents == null) {
    return {
      tone: "hint",
      text: "Stayblz could not read a file total from this upload. Check the invoice list against your QuickBooks or spreadsheet total.",
    };
  }
  return null;
}

export function missingMoneyWarning(preview: QbCutoverPreview | null) {
  const message = previewBalanceMessage(preview);
  return message?.tone === "warn" ? message.text : "";
}

export function previewSummaryLine(preview: QbCutoverPreview | null) {
  if (!preview) return "";
  if (invoiceReportWithNoInvoices(preview)) return "";
  const parts: string[] = [];
  if (preview.openCount > 0) {
    parts.push(`${countLabel(preview.openCount, "open invoice", "open invoices")} · ${moneyFromCents(preview.openBalanceCents)}`);
  }
  if (preview.paidCount > 0) parts.push(countLabel(preview.paidCount, "paid invoice", "paid invoices"));
  if (preview.clientCount > 0) parts.push(countLabel(preview.clientCount, "client", "clients"));
  if (preview.horseCount > 0) parts.push(countLabel(preview.horseCount, "horse", "horses"));
  if (preview.duplicates.length > 0) {
    parts.push(countLabel(preview.duplicates.length, "duplicate invoice number skipped", "duplicate invoice numbers skipped"));
  }
  if (preview.skipped.length > 0) {
    parts.push(countLabel(preview.skipped.length, "row needs attention", "rows need attention"));
  }
  if (!parts.length) return "Stayblz found nothing to import from this file.";
  return parts.join(" · ");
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
  const skipped = parseSkippedRows(preview.skipped);
  const fileMoney = fileMoneyFromText(fileText);
  const skippedPayments = skipped.filter((row) => skippedLooksLikePaymentOrCredit(row.reason));
  return {
    batchId,
    summary: typeof response?.summary === "string" ? response.summary : "",
    openCount: counts.openCount,
    openBalanceCents: counts.openBalanceCents,
    paidCount: counts.paidCount,
    clientCount: Array.isArray(preview.clients) ? preview.clients.length : 0,
    horseCount: Array.isArray(preview.horses) ? preview.horses.length : 0,
    duplicates: asStringList(preview.duplicates),
    skipped,
    headers,
    mapping: headerMappingFromPreview(headers, preview.mapping),
    invoiceCount: counts.invoiceCount || listed.length,
    invoices: listed,
    reconciliation: buildReconciliation(response, counts.openBalanceCents, fileText),
    paymentCreditCents: fileMoney.paymentCreditCents,
    paymentCreditCount: fileMoney.paymentCreditCount || skippedPayments.length,
  };
}

export function confirmImportLabel(preview: QbCutoverPreview | null) {
  const count = preview?.invoiceCount || preview?.openCount || 0;
  if (count === 1) return "Confirm & import 1 invoice — no emails or texts will be sent";
  if (count > 1) return `Confirm & import ${count} invoices — no emails or texts will be sent`;
  if (invoiceReportWithNoInvoices(preview)) return "Choose another file";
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
