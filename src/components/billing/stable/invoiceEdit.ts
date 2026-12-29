import { ApiError } from "../../../api";
import { money, type Invoice } from "../billingApi";

/** True when GET included `canEdit`, so this backend knows about sent-invoice editing. */
export function invoiceEditKnown(invoice: Pick<Invoice, "canEdit"> | null | undefined) {
  return typeof invoice?.canEdit === "boolean";
}

/** Open invoices show Edit only when the backend says the invoice can be edited. */
export function canEditSentInvoice(invoice: Pick<Invoice, "status" | "canEdit">) {
  return invoice.status === "open" && invoice.canEdit === true;
}

/**
 * Quiet reason on an open invoice that cannot be edited.
 * Older backends omit `canEdit`. Paid and other closed invoices stay uncluttered.
 * Internal "database update" wording is not shown.
 */
export function quietEditBlockedReason(invoice: Pick<Invoice, "status" | "canEdit" | "editBlockedReason">) {
  if (invoice.status !== "open" || invoice.canEdit !== false) return "";
  const reason = (invoice.editBlockedReason ?? "").trim();
  if (!reason || /database update/i.test(reason)) return "";
  return reason;
}

const editedLater = " You can edit it later while it is unpaid.";

/** Last sentence of a draft send confirmation. Editing a sent unpaid invoice is live. */
export function draftSendEditSentence(_canEdit?: boolean) {
  return editedLater;
}

/** Draft send confirmation. Sent unpaid invoices can be edited later. */
export function draftSendConfirmMessage(opts: { onlineReady?: boolean | null; email?: string; canEdit?: boolean }) {
  const stayblz = opts.email ? ` If ${opts.email} uses Stayblz, it also appears in their Billing page.` : "";
  const edit = draftSendEditSentence(opts.canEdit);
  if (opts.onlineReady === false) {
    return `It gets its invoice number. Clients can't pay online until payments are set up; they can still pay cash or cheque.${stayblz}${edit}`;
  }
  const share = opts.email ? stayblz : " Share the pay link with them yourself.";
  return `It gets its invoice number and a pay link.${share}${edit}`;
}

export function sentInvoiceSaveConfirm(opts: { number: string | null; oldTotal: number; newTotal: number }) {
  const total =
    opts.oldTotal === opts.newTotal
      ? `The total stays ${money(opts.oldTotal)}.`
      : `The total changes from ${money(opts.oldTotal)} to ${money(opts.newTotal)}.`;
  return {
    title: `Save changes to ${opts.number ?? "this invoice"}?`,
    message: `${total} The client isn't notified. The same pay link shows the update.`,
    confirmLabel: "Save changes",
  };
}

/** Unit cents that keep a line's original amount after the quantity changes, plus the amount that price actually makes. */
export function unitCentsForKeptTotal(originalAmount: number, quantity: number, shareBps: number | null, credit: boolean, lineAmount: (quantity: number, unitCents: number, shareBps: number | null) => number) {
  const target = Math.abs(originalAmount);
  const share = shareBps ?? 10000;
  const guess = Math.max(0, Math.round((target * 10000) / (Math.max(quantity, 0.01) * share)));
  let best = guess;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (let unit = Math.max(0, guess - 5); unit <= guess + 5; unit++) {
    const amount = Math.abs(lineAmount(quantity, credit ? -unit : unit, shareBps));
    const diff = Math.abs(amount - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = unit;
    }
  }
  const unitCents = credit ? -best : best;
  return { unitCents, resulting: lineAmount(quantity, unitCents, shareBps) };
}

const EDIT_ERRORS: Record<string, string> = {
  confirm_required: "Confirm that you want to change this sent invoice.",
  updated_at_required: "Reload the invoice and try again so this edit does not overwrite someone else's change.",
  invalid_lines: "Check the lines: each needs a description of 1 to 200 characters, a quantity above 0 and at most 10,000, and a price.",
  client_locked: "The client on a sent invoice can't be changed.",
  billing_staff_only: "Only the barn owner or a manager can edit this invoice.",
  invoice_not_found: "That invoice wasn't found.",
  not_found: "That invoice wasn't found.",
  horse_not_found: "That horse wasn't found in this barn.",
  invoice_changed: "This invoice changed. Reload it and try again.",
  invoice_paid: "This invoice is paid, so it can't be edited.",
  invoice_cancelled: "This invoice was cancelled, so it can't be edited.",
  invoice_uncollectible: "This invoice was written off, so it can't be edited.",
  invoice_disputed: "This invoice is disputed, so it can't be edited.",
  invoice_not_editable: "This invoice can't be edited.",
  invoice_has_payment: "This invoice has a payment, so it can't be edited.",
  payment_in_progress: "A payment for this invoice is in progress, so it can't be edited.",
  negative_total: "The total can't be below zero.",
  amount_too_small: "The total is too small to keep a pay link. Raise it to at least $0.50.",
  schema_pending: "This invoice can't be edited right now.",
};

export function invoiceEditErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code && EDIT_ERRORS[error.code]) return EDIT_ERRORS[error.code];
    if (error.message && !/database update/i.test(error.message)) return error.message;
  }
  if (error instanceof Error && error.message && !/database update/i.test(error.message)) return error.message;
  return "The invoice couldn't be saved.";
}

export function isInvoiceChanged(error: unknown) {
  return error instanceof ApiError && error.code === "invoice_changed";
}

export const INVOICE_CHANGED_PAY = "This invoice changed. The new total is shown. Check it and pay again.";
