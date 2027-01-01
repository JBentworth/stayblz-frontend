import { invoiceStatusLabel, type Invoice } from "../billingApi";
import { dayOf } from "./financeMath";

export const INVOICE_FILTERS = [
  { id: "", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "open", label: "Due" },
  { id: "overdue", label: "Overdue" },
  { id: "paid", label: "Paid" },
  { id: "void", label: "Cancelled" },
] as const;

export type InvoiceFilterId = (typeof INVOICE_FILTERS)[number]["id"];

export const INVOICE_SORTS = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "due", label: "Due date" },
  { id: "amount", label: "Amount" },
  { id: "client", label: "Client name" },
] as const;

export type InvoiceSortId = (typeof INVOICE_SORTS)[number]["id"];

export function parseInvoiceFilter(value: string | null): InvoiceFilterId {
  return INVOICE_FILTERS.some((row) => row.id === value) ? (value as InvoiceFilterId) : "";
}

export function parseInvoiceSort(value: string | null, filter: InvoiceFilterId): InvoiceSortId {
  if (INVOICE_SORTS.some((row) => row.id === value)) return value as InvoiceSortId;
  return filter === "overdue" || filter === "open" ? "due" : "newest";
}

export function invoiceTitle(invoice: Invoice) {
  if (invoice.number) return invoice.number;
  const name = invoice.billTo?.name?.trim();
  return name ? `Draft · ${name}` : "Draft";
}

export function invoiceSearchText(invoice: Invoice) {
  return [invoice.number, invoice.billTo?.name, invoice.billTo?.email, invoiceTitle(invoice), invoiceStatusLabel(invoice).text]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function matchesInvoiceSearch(invoice: Invoice, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return invoiceSearchText(invoice).includes(needle);
}

export function sortInvoices(rows: Invoice[], sort: InvoiceSortId) {
  const copy = [...rows];
  copy.sort((a, b) => {
    if (sort === "oldest") return stamp(a).localeCompare(stamp(b));
    if (sort === "due") {
      const dueA = a.dueOn || "9999-99-99";
      const dueB = b.dueOn || "9999-99-99";
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      return stamp(a).localeCompare(stamp(b));
    }
    if (sort === "amount") return (b.due || b.total) - (a.due || a.total);
    if (sort === "client") return (a.billTo?.name || "").localeCompare(b.billTo?.name || "") || stamp(b).localeCompare(stamp(a));
    return stamp(b).localeCompare(stamp(a));
  });
  return copy;
}

function stamp(invoice: Invoice) {
  return invoice.issuedAt || invoice.createdAt || "";
}

function clientKey(invoice: Invoice) {
  return (invoice.clientId || invoice.billTo?.name || "").trim().toLowerCase();
}

function sourceNumber(invoice: Invoice) {
  return (invoice.number || "").trim();
}

function lineKey(invoice: Invoice) {
  if (!invoice.lines?.length) return "";
  return invoice.lines
    .map((line) => `${line.description.trim().toLowerCase()}|${line.quantity}|${line.unit}`)
    .sort()
    .join(";");
}

/** Service period when the invoice has one, otherwise the issue day or the line service days. */
function serviceKey(invoice: Invoice) {
  const start = dayOf(invoice.periodStart);
  const end = dayOf(invoice.periodEnd);
  if (start || end) return `${start}|${end}`;
  const issued = dayOf(invoice.issuedAt);
  if (issued) return issued;
  const days = [...new Set((invoice.lines ?? []).map((line) => dayOf(line.serviceOn)).filter(Boolean))].sort();
  return days.join(",");
}

function draftFingerprint(invoice: Invoice) {
  const who = clientKey(invoice);
  const lines = lineKey(invoice);
  const service = serviceKey(invoice);
  if (!who || !lines || !service) return "";
  return `${who}|${lines}|${service}`;
}

/**
 * Drafts that look like the same bill: same client, same line items, and the same service period or date.
 * Different QuickBooks invoice numbers are never treated as duplicates, even when the client and amount match.
 */
export function duplicateDraftIds(invoices: Invoice[]) {
  const drafts = invoices.filter((invoice) => invoice.status === "draft");
  const groups = new Map<string, Invoice[]>();
  for (const invoice of drafts) {
    const key = draftFingerprint(invoice);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(invoice);
    groups.set(key, list);
  }
  const ids = new Set<string>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    for (const invoice of list) {
      const number = sourceNumber(invoice);
      const twin = list.some((other) => {
        if (other.id === invoice.id) return false;
        const otherNumber = sourceNumber(other);
        return !(number && otherNumber && number !== otherNumber);
      });
      if (twin) ids.add(invoice.id);
    }
  }
  return ids;
}

export function invoiceDueText(invoice: Invoice, formatted: string) {
  if (invoice.status === "draft") return "Not sent";
  if (invoice.status === "open") return formatted || "No due date";
  if (invoice.status === "paid") return "Paid";
  if (invoice.status === "void") return "Cancelled";
  return formatted || "—";
}

export function invoiceBalanceText(invoice: Invoice, dueText: string, totalText: string) {
  if (invoice.status === "draft") return totalText;
  if (invoice.status === "open") return dueText;
  if (invoice.status === "paid") return "Paid";
  return "—";
}

export function emptyInvoiceCopy(filter: InvoiceFilterId, query: string) {
  if (query.trim()) {
    return {
      title: "No invoices match that search",
      detail: "Try a client name or invoice number, or clear the search.",
    };
  }
  if (filter === "draft") return { title: "No drafts waiting", detail: "Saved drafts that have not been sent will show here." };
  if (filter === "open") return { title: "Nothing due right now", detail: "Open invoices that are not paid yet will show here." };
  if (filter === "overdue") return { title: "Nothing overdue", detail: "Late invoices will show here, oldest first." };
  if (filter === "paid") return { title: "No paid invoices here", detail: "Paid invoices will show here after a payment is recorded." };
  if (filter === "void") return { title: "No cancelled invoices", detail: "Cancelled invoices stay here for the books." };
  return { title: "No invoices yet", detail: "Make a new invoice to bill a client." };
}
