import { invoiceIsOverdue, type Invoice } from "../billingApi";
import type { Client, StableOverviewData } from "./stableBillingApi";
import { daysLate } from "./financeMath";

export type FollowUpRow = {
  id: string;
  name: string;
  overdue: number;
  open: number;
  oldestDue: string | null;
  days: number;
  invoices: number;
};

/** Brand-new barn: no clients and no invoices on the books yet. */
export function isBrandNewBarn(data: StableOverviewData, invoices?: Invoice[] | null, clients?: Client[] | null) {
  const books = data.invoices;
  const overviewEmpty =
    (data.clients ?? 0) === 0 &&
    (books?.drafts ?? 0) === 0 &&
    (books?.open ?? 0) === 0 &&
    (books?.paid30 ?? 0) === 0;
  if (!overviewEmpty) return false;
  if (invoices && invoices.length > 0) return false;
  if (clients && clients.length > 0) return false;
  return true;
}

/** Clients or charges exist, but nothing has been invoiced yet. */
export function needsFirstInvoice(data: StableOverviewData, invoices?: Invoice[] | null) {
  const books = data.invoices;
  const noneSent =
    (books?.drafts ?? 0) === 0 && (books?.open ?? 0) === 0 && (books?.paid30 ?? 0) === 0;
  if (!noneSent) return false;
  if (invoices && invoices.length > 0) return false;
  return (data.clients ?? 0) > 0 || (data.charges?.unbilled ?? 0) > 0;
}

const clientName = (invoice: Invoice, clients: Client[]) =>
  invoice.billTo?.name || clients.find((row) => row.id === invoice.clientId)?.name || "Client";

/** People with money still open, oldest overdue first. */
export function followUpRows(invoices: Invoice[], clients: Client[], today: string): FollowUpRow[] {
  const byId = new Map<string, FollowUpRow>();
  for (const invoice of invoices) {
    if (invoice.status !== "open" || invoice.due <= 0) continue;
    const id = invoice.clientId || `name:${clientName(invoice, clients)}`;
    const row = byId.get(id) ?? {
      id,
      name: clientName(invoice, clients),
      overdue: 0,
      open: 0,
      oldestDue: null,
      days: 0,
      invoices: 0,
    };
    row.open += invoice.due;
    row.invoices += 1;
    if (invoice.dueOn && invoiceIsOverdue(invoice, today)) {
      row.overdue += invoice.due;
      if (!row.oldestDue || invoice.dueOn < row.oldestDue) row.oldestDue = invoice.dueOn;
      row.days = Math.max(row.days, daysLate(invoice.dueOn, today));
    }
    byId.set(id, row);
  }
  return [...byId.values()].sort((a, b) => {
    if (a.days !== b.days) return b.days - a.days;
    if (a.oldestDue && b.oldestDue && a.oldestDue !== b.oldestDue) return a.oldestDue < b.oldestDue ? -1 : 1;
    if (a.overdue !== b.overdue) return b.overdue - a.overdue;
    return b.open - a.open;
  });
}

export function followUpHref(row: FollowUpRow) {
  return row.id.startsWith("name:") ? "/workspace/billing/invoices?status=overdue" : `/workspace/billing/clients/${row.id}`;
}
