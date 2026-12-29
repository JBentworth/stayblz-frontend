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

function draftKey(invoice: Invoice) {
  const who = invoice.clientId || invoice.billTo?.name || "";
  return `${who}|${dayOf(invoice.createdAt)}|${invoice.total}`;
}

/** Drafts that share a client, day, and total with another draft on this list. */
export function duplicateDraftIds(invoices: Invoice[]) {
  const groups = new Map<string, string[]>();
  for (const invoice of invoices) {
    if (invoice.status !== "draft") continue;
    const key = draftKey(invoice);
    const list = groups.get(key) ?? [];
    list.push(invoice.id);
    groups.set(key, list);
  }
  const ids = new Set<string>();
  for (const list of groups.values()) {
    if (list.length > 1) for (const id of list) ids.add(id);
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
