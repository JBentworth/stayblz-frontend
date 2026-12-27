/**
 * SB-086: a brand-new invoice is kept as a browser draft only when the person actually entered something.
 * Opening /workspace/billing/invoices/new changes the form without any typing: once the barn's payment setup
 * loads, card/bank acceptance follows it (both switch off until payments are set up), and each line gets a
 * fresh internal row key. Those automatic differences used to be saved as a draft, so the next visit showed
 * "We kept what you typed" over an untouched form. Emptiness therefore looks only at what a person fills in.
 */

export type InvoiceDraftRow = {
  category?: string;
  description?: string;
  quantity?: string;
  price?: string;
  taxable?: boolean;
  horseId?: string;
  serviceOn?: string;
  shareBps?: number | null;
  chargeId?: string | null;
};

export type InvoiceDraftForm = {
  clientId?: string;
  dueOn?: string;
  memo?: string;
  taxRate?: string;
  rows?: InvoiceDraftRow[];
};

const text = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());

/** A line still as the form starts it: Training, qty 1, and nothing filled in. */
export function invoiceDraftRowIsBlank(row: InvoiceDraftRow | null | undefined) {
  if (!row || typeof row !== "object") return true;
  const quantity = text(row.quantity);
  return (
    (!row.category || row.category === "training") &&
    !text(row.description) &&
    (quantity === "" || quantity === "1") &&
    !text(row.price) &&
    !row.taxable &&
    !text(row.horseId) &&
    !text(row.serviceOn) &&
    row.shareBps == null &&
    !row.chargeId
  );
}

/**
 * True when a new-invoice draft holds nothing the person entered.
 * `startClientId` is the client the page opened with (`?clientId=`), which is not something they typed.
 * Card/bank acceptance is left out on purpose: the form sets it from the barn's payment setup.
 */
export function invoiceDraftIsEmpty(form: InvoiceDraftForm | null | undefined, startClientId = "") {
  if (!form || typeof form !== "object") return true;
  if (text(form.clientId) !== text(startClientId)) return false;
  if (text(form.dueOn) || text(form.memo) || text(form.taxRate)) return false;
  const rows = Array.isArray(form.rows) ? form.rows : [];
  // More than one line means "Add line" was used.
  if (rows.length > 1) return false;
  return rows.every(invoiceDraftRowIsBlank);
}
